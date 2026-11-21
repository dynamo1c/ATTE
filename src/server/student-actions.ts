"use server";

/**
 * Student portal sign-in (decided 2026-11-21): register number + password. Every student starts on the
 * college's default password (Settings) and must set their own at the first sign-in; after that the
 * default no longer works for them. Staff can put a student back on the default (student page).
 * A forgotten password goes through the class teacher until the parent-code reset (WhatsApp) exists.
 */
import { and, count, eq, gt, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db/client";
import { collegeSettings, loginAttempt, parentSession, student } from "@/db/schema";
import type { ActionState } from "@/lib/action-state";
import { getDummyHash, hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { formDataToObject } from "@/lib/forms";
import { toActionError, UserError } from "./action";
import { audit } from "./audit";
import { createStudentSession, requireParent, VISIBLE_STATUSES } from "./parent-session";
import { requestMeta } from "./session";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_STUDENT = 5;
const MAX_FAILS_PER_IP = 30;
const WRONG = "Register number or password is wrong.";

async function defaultHash(): Promise<string | null> {
  const [row] = await getDb().select({ hash: collegeSettings.studentDefaultPasswordHash }).from(collegeSettings).where(eq(collegeSettings.id, 1));
  return row?.hash ?? null;
}

export async function studentLoginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const raw = formDataToObject(fd);
  const regNo = (typeof raw.regNo === "string" ? raw.regNo : "").trim().toUpperCase().replace(/\s+/g, "");
  const password = typeof raw.password === "string" ? raw.password : "";
  if (!/^[0-9]{3}[A-Z]{2}[0-9]{5}$/.test(regNo)) return { ok: false, fieldErrors: { regNo: ["Enter your register number, e.g. 204CS25012"] } };
  if (!password) return { ok: false, fieldErrors: { password: ["Enter your password"] } };

  const db = getDb();
  const { ip } = await requestMeta();
  const key = `student:${regNo}`;
  const since = new Date(Date.now() - WINDOW_MS);
  const [byStudent] = await db.select({ n: count() }).from(loginAttempt).where(and(eq(loginAttempt.phone, key), eq(loginAttempt.success, false), gt(loginAttempt.at, since)));
  const [byIp] = ip ? await db.select({ n: count() }).from(loginAttempt).where(and(eq(loginAttempt.ip, ip), eq(loginAttempt.success, false), gt(loginAttempt.at, since))) : [{ n: 0 }];
  if (byStudent.n >= MAX_FAILS_PER_STUDENT || byIp.n >= MAX_FAILS_PER_IP) {
    return { ok: false, error: "Too many wrong attempts. Wait 15 minutes and try again, or ask your class teacher to reset your password." };
  }

  const [s] = await db
    .select({ id: student.id, passwordHash: student.passwordHash })
    .from(student)
    .where(and(eq(student.regNo, regNo), inArray(student.status, [...VISIBLE_STATUSES])))
    .limit(1);
  // Own password once set; the default only until then. Always one hash check, so timing reveals nothing.
  const hash = s ? (s.passwordHash ?? (await defaultHash())) : null;
  const valid = await verifyPassword(password, hash ?? (await getDummyHash()));
  const success = Boolean(s && hash) && valid;
  await db.insert(loginAttempt).values({ phone: key, ip, success });
  if (!success || !s) return { ok: false, error: WRONG };

  await createStudentSession(s.id);
  await audit(db, { actorStaffId: null, action: "STUDENT_LOGIN", entity: "student", entityId: s.id, after: { ip } });
  redirect(s.passwordHash === null ? "/parent/change-password" : "/parent");
}

const changeSchema = z
  .object({ current: z.string().min(1, "Enter your current password"), next: z.string(), confirm: z.string() })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.next);
    if (problem) ctx.addIssue({ code: "custom", path: ["next"], message: problem });
    if (v.next !== v.confirm) ctx.addIssue({ code: "custom", path: ["confirm"], message: "Passwords don't match" });
    if (v.next === v.current) ctx.addIssue({ code: "custom", path: ["next"], message: "Choose a different password from the current one" });
  });

export async function studentChangePasswordAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireParent({ allowPasswordChange: true });
  if (me.kind !== "STUDENT" || !me.children[0]) return { ok: false, error: "Only a signed-in student can change a student password." };
  const studentId = me.children[0].id;
  const parsed = changeSchema.safeParse(formDataToObject(fd));
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return { ok: false, error: flat.formErrors[0] ?? "Please fix the highlighted fields.", fieldErrors: flat.fieldErrors as Record<string, string[]> };
  }
  const input = parsed.data;
  try {
    const db = getDb();
    const [row] = await db.select({ hash: student.passwordHash }).from(student).where(eq(student.id, studentId));
    const fallback = await defaultHash();
    const currentHash = row?.hash ?? fallback;
    if (!currentHash || !(await verifyPassword(input.current, currentHash))) throw new UserError("Current password is wrong.", { current: ["Current password is wrong"] });
    // The shared default must never become someone's own password (everyone knows it).
    if (fallback && (await verifyPassword(input.next, fallback))) throw new UserError("That is the college's default password. Choose your own.", { next: ["Choose your own password"] });
    const hash = await hashPassword(input.next);
    await db.transaction(async (tx) => {
      await tx.update(student).set({ passwordHash: hash }).where(eq(student.id, studentId));
      // Signed out everywhere else (e.g. someone who knew the default and signed in first).
      await tx.delete(parentSession).where(eq(parentSession.studentId, studentId));
      await audit(tx, { actorStaffId: null, action: "STUDENT_PASSWORD_CHANGED", entity: "student", entityId: studentId });
    });
    await createStudentSession(studentId);
  } catch (e) {
    return toActionError(e);
  }
  redirect("/parent");
}
