"use server";

import { and, eq, gte, inArray, like, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { calendarDay, classGroup, classSession, courseOffering, dayEnd } from "@/db/schema";
import { canEndDay, canUndoDayEnd } from "@/lib/auth/permissions";
import { resolveDay } from "@/lib/domain/calendar";
import { timeIn, todayIn } from "@/lib/domain/dates";
import { dayEndReasonPrefix, endableTimes } from "@/lib/domain/day-end";
import { int, optionalText } from "@/lib/forms";
import { formAction, UserError } from "@/server/action";
import { audit } from "@/server/audit";
import { ensure } from "@/server/current";
import { forgetGeneratedSessions, generateSessions } from "@/server/generate-sessions";
import { getCurrentTerm } from "@/server/queries";

const ids = z.preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(z.coerce.number().int().positive()).max(12));

/** Stop the rest of today's classes, from one start time on, for the ticked classes of one department. */
export const endDayEarly = formAction(
  z.object({ departmentId: int("Department"), classId: ids, fromTime: z.string().regex(/^\d{2}:\d{2}$/, "Choose a time"), note: optionalText(120) }),
  async ({ departmentId, classId: classIds, fromTime, note }, { me }) => {
    ensure(canEndDay(me.actor, departmentId), "Only this department's teachers, its HOD or the admin can end its day early.");
    if (classIds.length === 0) throw new UserError("Tick at least one class.", { classId: ["Tick at least one class"] });
    const db = getDb();
    const today = todayIn();
    const now = timeIn();

    // Every ticked class must be this department's, in the current term (a forged form can't reach other departments).
    const term = await getCurrentTerm();
    const classes = term
      ? await db
          .select({ id: classGroup.id, semester: classGroup.semester })
          .from(classGroup)
          .where(and(inArray(classGroup.id, classIds), eq(classGroup.departmentId, departmentId), eq(classGroup.termId, term.id)))
      : [];
    if (classes.length !== new Set(classIds).size) throw new UserError("One of the ticked classes is not in this department this term. Refresh the page.");

    // Make sure today's classes exist first, so every one of them gets cancelled (planning skips them afterwards too).
    await generateSessions(db, { classIds, until: today });
    // Only a start time of today's classes that hasn't finished yet.
    const { rows: times } = await db.execute<{ startsAt: string; endsAt: string }>(sql`
      SELECT to_char(cs.starts_at, 'HH24:MI') AS "startsAt", to_char(cs.ends_at, 'HH24:MI') AS "endsAt"
      FROM class_session cs JOIN course_offering o ON o.id = cs.offering_id
      WHERE cs.date = ${today}::date AND o.class_group_id IN (${sql.join(classIds.map((id) => sql`${id}`), sql`, `)})`);
    const open = endableTimes(times, now);
    if (open.length === 0) throw new UserError("Today's classes are already over.");
    if (!open.includes(fromTime)) throw new UserError(`Classes from ${fromTime} are already over. Pick ${open[0]} or later.`, { fromTime: ["Already over"] });

    const result = await db.transaction(async (tx) => {
      let stopped = 0;
      let kept = 0;
      for (const c of classes) {
        const [row] = await tx.insert(dayEnd).values({ classGroupId: c.id, date: today, fromTime, note, declaredBy: me.id }).returning();
        const inClassToday = and(
          eq(classSession.date, today),
          gte(classSession.startsAt, fromTime),
          inArray(classSession.offeringId, tx.select({ id: courseOffering.id }).from(courseOffering).where(eq(courseOffering.classGroupId, c.id))),
        );
        // Only classes not taken yet: a class whose attendance is saved did happen, so it stays.
        const cancelled = await tx
          .update(classSession)
          .set({ status: "CANCELLED", statusReason: `${dayEndReasonPrefix(row.id)} ${note ?? "no more classes today"}`, version: sql`${classSession.version} + 1` })
          .where(and(inClassToday, eq(classSession.status, "SCHEDULED")))
          .returning({ id: classSession.id });
        const taken = await tx.select({ id: classSession.id }).from(classSession).where(and(inClassToday, eq(classSession.status, "HELD")));
        stopped += cancelled.length;
        kept += taken.length;
        await audit(tx, {
          actorStaffId: me.id,
          action: "END_DAY_EARLY",
          entity: "day_end",
          entityId: row.id,
          after: { ...row, cancelledSessions: cancelled.map((s) => s.id), keptTaken: taken.map((s) => s.id) },
        });
      }
      return { stopped, kept };
    });
    forgetGeneratedSessions(classIds);
    revalidatePath("/attendance");
    revalidatePath("/");
    const sems = classes
      .map((c) => c.semester)
      .sort((a, b) => a - b)
      .map((s) => `Sem ${s}`)
      .join(", ");
    return {
      ok: true,
      message: `No more classes today from ${fromTime} for ${sems}. ${result.stopped} class${result.stopped === 1 ? "" : "es"} stopped${result.kept ? `; ${result.kept} already taken kept` : ""}.`,
    };
  },
);

/** Undo the same day: the stopped classes come back exactly as they were. */
export const undoDayEnd = formAction(z.object({ id: int("Entry") }), async ({ id }, { me }) => {
  const db = getDb();
  const [row] = await db
    .select({ id: dayEnd.id, date: dayEnd.date, classGroupId: dayEnd.classGroupId, declaredBy: dayEnd.declaredBy, departmentId: classGroup.departmentId })
    .from(dayEnd)
    .innerJoin(classGroup, eq(classGroup.id, dayEnd.classGroupId))
    .where(eq(dayEnd.id, id));
  if (!row) throw new UserError("Already undone.");
  ensure(canUndoDayEnd(me.actor, row.departmentId, row.declaredBy), "Only the HOD, the admin or the person who ended the day can undo it.");
  if (row.date !== todayIn()) throw new UserError("Only today's early end can be undone.");

  // A holiday or exam set for today after the early end must not be overridden by bringing classes back.
  const calendar = await db.select().from(calendarDay).where(eq(calendarDay.date, row.date));
  if (!resolveDay(row.date, calendar, { departmentId: row.departmentId, classGroupId: row.classGroupId }).classesRun) {
    throw new UserError("Today is now a holiday or exam day in the calendar, so classes can't come back. Remove that calendar entry first.");
  }

  const restored = await db.transaction(async (tx) => {
    await tx.delete(dayEnd).where(eq(dayEnd.id, id));
    const back = await tx
      .update(classSession)
      .set({
        status: sql`CASE WHEN ${classSession.markedBy} IS NOT NULL THEN 'HELD'::session_status ELSE 'SCHEDULED'::session_status END`,
        statusReason: null,
        version: sql`${classSession.version} + 1`,
      })
      .where(and(eq(classSession.status, "CANCELLED"), like(classSession.statusReason, `${dayEndReasonPrefix(id)}%`)))
      .returning({ id: classSession.id });
    await audit(tx, { actorStaffId: me.id, action: "UNDO_DAY_END", entity: "day_end", entityId: id, before: row, after: { restoredSessions: back.map((s) => s.id) } });
    return back.length;
  });
  forgetGeneratedSessions([row.classGroupId]);
  revalidatePath("/attendance");
  revalidatePath("/");
  return { ok: true, message: `Undone. ${restored} class${restored === 1 ? "" : "es"} back on today's timetable.` };
});
