import "server-only";
/**
 * Timetable for the student / parent portal: the week of the timetable in force today, only the periods
 * for the student's own batch, and today's classes with what actually happens (holiday, ended early,
 * cancelled, not held).
 */
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { resolveDay } from "@/lib/domain/calendar";
import { activeVersion } from "@/lib/domain/timetable";
import type { IsoDate } from "@/lib/domain/dates";
import { listPeriods, listSlots, listVersions, type SlotRow } from "./class-data";

export interface PortalTimetable {
  batch: "B1" | "B2" | null;
  effectiveFrom: IsoDate | null;
  /** A newer timetable that starts later, if one is ready. */
  nextFrom: IsoDate | null;
  periods: { ordinal: number; startsAt: string; endsAt: string }[];
  /** Mon (1) … Sat (6): this student's periods. */
  week: Record<number, SlotRow[]>;
  today: {
    classesRun: boolean;
    note: string | null;
    weekday: number | null;
    endedEarly: { fromPeriod: number; note: string | null } | null;
    /** slot id → status of today's class, when it isn't simply on. */
    status: Record<number, { status: "CANCELLED" | "NOT_HELD"; reason: string | null }>;
  };
}

/** Only the student's batch: whole-class periods and their own lab batch (unknown batch → everything). */
export const forBatch = (scope: "ALL" | "B1" | "B2", batch: "B1" | "B2" | null) => scope === "ALL" || batch === null || scope === batch;

export async function portalTimetable(child: { id: number; classId: number; departmentId: number }, today: IsoDate): Promise<PortalTimetable> {
  const db = getDb();
  const [versions, periods, batchRows, calendar, ends, sessions] = await Promise.all([
    listVersions(child.classId),
    listPeriods(),
    db.execute<{ batch: "B1" | "B2" }>(sql`
      SELECT b.batch FROM batch_assignment b JOIN class_membership m ON m.id = b.membership_id
      WHERE m.student_id = ${child.id} AND m.class_group_id = ${child.classId} AND b.effective_from <= ${today}::date
      ORDER BY b.effective_from DESC LIMIT 1`),
    db.execute<{ date: string; type: "WORKING" | "HOLIDAY" | "EXAM" | "EVENT"; followsWeekday: number | null; departmentId: number | null; classGroupId: number | null; note: string | null }>(sql`
      SELECT to_char(date, 'YYYY-MM-DD') AS date, type, follows_weekday AS "followsWeekday", department_id AS "departmentId", class_group_id AS "classGroupId", note
      FROM calendar_day WHERE date = ${today}::date`),
    db.execute<{ fromPeriod: number; note: string | null }>(sql`SELECT from_period AS "fromPeriod", note FROM day_end WHERE class_group_id = ${child.classId} AND date = ${today}::date`),
    db.execute<{ slotId: number; status: "CANCELLED" | "NOT_HELD"; reason: string | null }>(sql`
      SELECT cs.slot_id AS "slotId", cs.status::text AS status, cs.status_reason AS reason
      FROM class_session cs JOIN course_offering o ON o.id = cs.offering_id
      WHERE o.class_group_id = ${child.classId} AND cs.date = ${today}::date AND cs.slot_id IS NOT NULL AND cs.status IN ('CANCELLED', 'NOT_HELD')`),
  ]);
  const batch = batchRows.rows[0]?.batch ?? null;
  const current = activeVersion(versions, today);
  const next = versions.find((v) => v.effectiveFrom > today) ?? null;
  const slots = current ? (await listSlots(current.id)).filter((s) => forBatch(s.batchScope, batch)) : [];
  const week: Record<number, SlotRow[]> = {};
  for (let d = 1; d <= 6; d++) week[d] = slots.filter((s) => s.weekday === d);
  const day = resolveDay(today, calendar.rows, { departmentId: child.departmentId, classGroupId: child.classId });
  return {
    batch,
    effectiveFrom: current?.effectiveFrom ?? null,
    nextFrom: next?.effectiveFrom ?? null,
    periods: periods.map((p) => ({ ordinal: p.ordinal, startsAt: p.startsAt.slice(0, 5), endsAt: p.endsAt.slice(0, 5) })),
    week,
    today: {
      classesRun: day.classesRun,
      note: day.note,
      weekday: day.timetableWeekday,
      endedEarly: ends.rows[0] ?? null,
      status: Object.fromEntries(sessions.rows.map((r) => [r.slotId, { status: r.status, reason: r.reason }])),
    },
  };
}
