/**
 * "End the day early" for a department (decided 2026-11-21): a teacher or the HOD stops the rest of
 * today's classes for some or all of the department's classes. Pure rules only, each one tested.
 *
 * - Only today, chosen "from HH:MM" (a start time of today's classes): a class that already started
 *   keeps running and counts.
 * - Sessions starting at or after that time that are not taken yet are cancelled; a class whose
 *   attendance is already saved is kept (it happened).
 * - Undo the same day brings the cancelled classes back exactly as they were.
 */
import type { IsoDate } from "./dates";

export interface ClassTime {
  /** "HH:MM" in college time. */
  startsAt: string;
  endsAt: string;
}

/** Distinct start times that can still be stopped at `now` ("HH:MM"): their classes have not all finished. */
export function endableTimes(times: readonly ClassTime[], now: string): string[] {
  return [...new Set(times.filter((t) => t.endsAt > now).map((t) => t.startsAt))].sort();
}

/** The time to preselect: the next start that is not yet reached; else the earliest running one; null when the day is over. */
export function defaultEndTime(times: readonly ClassTime[], now: string): string | null {
  const open = endableTimes(times, now);
  return open.find((t) => t >= now) ?? open[0] ?? null;
}

/** Does an early end from `fromTime` stop a class that starts at `startsAt`? */
export function stopsSession(fromTime: string | null | undefined, startsAt: string): boolean {
  return fromTime != null && startsAt >= fromTime;
}

/** status_reason prefix on cancelled sessions, so undo restores exactly these. */
export const dayEndReasonPrefix = (dayEndId: number) => `Day ended early #${dayEndId}:`;

/** Lookup for session planning: class id + date → the early end. */
export function dayEndIndex<R extends { classGroupId: number; date: IsoDate }>(rows: readonly R[]) {
  const map = new Map(rows.map((r) => [`${r.classGroupId}|${r.date}`, r]));
  return (classGroupId: number, date: IsoDate) => map.get(`${classGroupId}|${date}`);
}
