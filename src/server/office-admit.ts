import "server-only";
/** Transaction bodies for office admissions. Plain functions so tests can call them without a request. */
import { and, eq, sql } from "drizzle-orm";
import type { DbTx } from "@/db/client";
import { admission, attendanceRecord, auditLog, batchAssignment, classGroup, classMembership, department, examForm, leaveNotice, mark, parentContact, student } from "@/db/schema";
import { DOC_LABEL, canChangeRoute, isLateral, joiningSemester, neededDocuments, type Category, type DocKey, type EntryRoute } from "@/lib/domain/admission";
import { todayIn } from "@/lib/domain/dates";
import { parseRegNo } from "@/lib/domain/regNo";
import { UserError } from "./action";
import { audit } from "./audit";

type Me = { id: number };
type Given = Partial<Record<DocKey, boolean>>;
type Details = { entryRoute: EntryRoute; category: Category; given: Given; feePaid: boolean };

export type AdmitInput = Details & {
  termId: number | null;
  regNo: string;
  name: string;
  gender: "MALE" | "FEMALE" | "OTHER" | null;
  dateOfBirth: string;
  batch: "B1" | "B2";
  contact: { relation: "FATHER" | "MOTHER" | "GUARDIAN" | "OTHER"; phone: string; name: string | null; consent: boolean; consentMethod: string | null } | null;
};

/** Documents the route/category does not need are stored as null; needed ones are Given or Pending. */
function docColumns({ entryRoute, category, given }: Details) {
  const needed = neededDocuments(entryRoute, category);
  const status = (k: DocKey) => (needed.includes(k) ? (given[k] ? ("GIVEN" as const) : ("PENDING" as const)) : null);
  return { sslcCard: status("sslcCard")!, tc: status("tc")!, medical: status("medical")!, casteCert: status("casteCert"), qualifyingCard: status("qualifyingCard") };
}

export async function admitInTx(tx: DbTx, input: AdmitInput, me: Me) {
  const reg = parseRegNo(input.regNo);
  if (!reg.ok) throw new UserError(reg.error, { regNo: [reg.error] });
  const regNo = input.regNo.replace(/\s+/g, "").toUpperCase();
  const [dept] = await tx.select().from(department).where(eq(department.code, reg.value.departmentCode));
  if (!dept) throw new UserError(`Unknown department code ${reg.value.departmentCode}`, { regNo: ["Unknown department code"] });
  if (input.termId === null) throw new UserError("There is no current term yet. Ask the admin to set one up.");
  const semester = joiningSemester(input.entryRoute);
  const [cls] = await tx
    .select({ id: classGroup.id })
    .from(classGroup)
    .where(and(eq(classGroup.departmentId, dept.id), eq(classGroup.termId, input.termId), eq(classGroup.semester, semester)));
  if (!cls) throw new UserError(`${dept.code} has no Sem ${semester} class this term. Ask the admin to add it.`);
  const [taken] = await tx.select({ id: student.id }).from(student).where(eq(student.regNo, regNo));
  if (taken) throw new UserError("A student with this register number already exists.", { regNo: ["Already used"] });
  if (input.contact?.consent && !input.contact.consentMethod) throw new UserError("Say how consent was given (e.g. “Signed admission form”).", { consentMethod: ["Required when consent is ticked"] });

  const [s] = await tx
    .insert(student)
    .values({ regNo, name: input.name, gender: input.gender, dateOfBirth: input.dateOfBirth, departmentId: dept.id, admissionYear: reg.value.admissionYear, lateralEntry: isLateral(input.entryRoute) })
    .returning();
  await audit(tx, { actorStaffId: me.id, action: "ADMIT", entity: "student", entityId: s.id, after: input });

  const [adm] = await tx.insert(admission).values({ studentId: s.id, entryRoute: input.entryRoute, category: input.category, feePaid: input.feePaid, createdBy: me.id, ...docColumns(input) }).returning();
  await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "admission", entityId: s.id, after: adm });

  const [m] = await tx.insert(classMembership).values({ studentId: s.id, classGroupId: cls.id, termId: input.termId, joinedOn: todayIn() }).returning();
  await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "class_membership", entityId: m.id, after: m });
  const [b] = await tx.insert(batchAssignment).values({ membershipId: m.id, batch: input.batch, effectiveFrom: m.joinedOn }).returning();
  await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "batch_assignment", entityId: b.id, after: b });

  if (input.contact) {
    const { consent, consentMethod, ...rest } = input.contact;
    const [c] = await tx
      .insert(parentContact)
      .values({ studentId: s.id, ...rest, consentAt: consent ? new Date() : null, consentMethod: consent ? consentMethod : null })
      .returning();
    await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "parent_contact", entityId: c.id, after: c });
  }
  return { studentId: s.id, message: `Admitted ${regNo} ${input.name} to ${dept.code} Sem ${semester}.` };
}

export async function fillAdmissionInTx(tx: DbTx, input: Details & { studentId: number }, me: Me) {
  const [s] = await tx.select().from(student).where(eq(student.id, input.studentId));
  if (!s) throw new UserError("Student not found.");
  const [existing] = await tx.select({ id: admission.studentId }).from(admission).where(eq(admission.studentId, s.id));
  if (existing) throw new UserError("This student's admission details are already saved.");
  // Only first-year routes for a regular student, only lateral routes for a lateral one.
  if (isLateral(input.entryRoute) !== s.lateralEntry) throw new UserError(s.lateralEntry ? "This is a lateral entry student: choose Lateral – 12th / PUC or Lateral – ITI." : "This is a first-year student: choose SSLC, CBSE or ICSE.", { entryRoute: ["Not allowed for this student"] });
  const [row] = await tx.insert(admission).values({ studentId: s.id, entryRoute: input.entryRoute, category: input.category, feePaid: input.feePaid, createdBy: me.id, ...docColumns(input) }).returning();
  await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "admission", entityId: s.id, after: row });
  return { message: "Admission details saved." };
}

export async function updateAdmissionInTx(tx: DbTx, input: Details & { studentId: number }, me: Me) {
  const [before] = await tx.select().from(admission).where(eq(admission.studentId, input.studentId));
  if (!before) throw new UserError("No admission details yet. Fill them in first.");
  if (!canChangeRoute(before.entryRoute, input.entryRoute)) throw new UserError("A student cannot move between first-year and lateral entry.", { entryRoute: ["Not allowed"] });
  const [after] = await tx
    .update(admission)
    .set({ entryRoute: input.entryRoute, category: input.category, feePaid: input.feePaid, updatedAt: sql`now()`, ...docColumns(input) })
    .where(eq(admission.studentId, input.studentId))
    .returning();
  await audit(tx, { actorStaffId: me.id, action: "UPDATE", entity: "admission", entityId: input.studentId, before, after });
  return { message: "Saved." };
}

/** True when the office created this student through the admit screen (an ADMIT audit row exists), not by import. */
export async function wasAdmittedHere(tx: DbTx, studentId: number): Promise<boolean> {
  const [row] = await tx.select({ id: auditLog.id }).from(auditLog).where(and(eq(auditLog.action, "ADMIT"), eq(auditLog.entity, "student"), eq(auditLog.entityId, String(studentId)))).limit(1);
  return Boolean(row);
}

/** Flips one document or the fee, leaving everything else as it is (two quick taps never undo each other). */
export async function setAdmissionItemInTx(tx: DbTx, input: { studentId: number; field: DocKey | "feePaid"; given: boolean }, me: Me) {
  const [before] = await tx.select().from(admission).where(eq(admission.studentId, input.studentId)).for("update");
  if (!before) throw new UserError("No admission details yet. Fill them in first.");
  if (input.field !== "feePaid" && !neededDocuments(before.entryRoute, before.category).includes(input.field)) throw new UserError(`${DOC_LABEL[input.field]} is not needed for this student.`);
  const value = input.field === "feePaid" ? input.given : input.given ? ("GIVEN" as const) : ("PENDING" as const);
  const [after] = await tx.update(admission).set({ [input.field]: value, updatedAt: sql`now()` }).where(eq(admission.studentId, input.studentId)).returning();
  await audit(tx, { actorStaffId: me.id, action: "UPDATE", entity: "admission", entityId: input.studentId, before, after });
  return { message: "Saved." };
}

/**
 * Takes back an admission. A student the office admitted is removed completely (only while nothing else refers to them).
 * A student who came from the import keeps their record: only the admission details are removed.
 */
export async function undoAdmissionInTx(tx: DbTx, input: { studentId: number }, me: Me) {
  const id = input.studentId;
  const [s] = await tx.select().from(student).where(eq(student.id, id));
  if (!s) throw new UserError("Already removed.");
  const [hasAdmission] = await tx.select({ id: admission.studentId }).from(admission).where(eq(admission.studentId, id));
  if (!hasAdmission) throw new UserError("This student was not admitted through the office screen, so there is nothing to undo.");
  if (!(await wasAdmittedHere(tx, id))) {
    const [adm] = await tx.delete(admission).where(eq(admission.studentId, id)).returning();
    await audit(tx, { actorStaffId: me.id, action: "REMOVE_ADMISSION_DETAILS", entity: "admission", entityId: id, before: adm });
    return { message: "Admission details removed." };
  }
  for (const t of [attendanceRecord, mark, leaveNotice, examForm]) {
    const [used] = await tx.select({ id: t.studentId }).from(t).where(eq(t.studentId, id)).limit(1);
    if (used) throw new UserError("This student already has records; correct the details instead.");
  }
  const members = await tx.select().from(classMembership).where(eq(classMembership.studentId, id));
  const batches = [];
  for (const m of members) batches.push(...(await tx.delete(batchAssignment).where(eq(batchAssignment.membershipId, m.id)).returning()));
  await tx.delete(classMembership).where(eq(classMembership.studentId, id));
  const contacts = await tx.delete(parentContact).where(eq(parentContact.studentId, id)).returning();
  const [adm] = await tx.delete(admission).where(eq(admission.studentId, id)).returning();
  // adm is always set here: the check above refused students without an admission row.
  await tx.delete(student).where(eq(student.id, id));
  await audit(tx, { actorStaffId: me.id, action: "UNDO_ADMISSION", entity: "student", entityId: id, before: { student: s, admission: adm ?? null, memberships: members, batches, contacts } });
  return { message: `Removed ${s.regNo} ${s.name}.` };
}
