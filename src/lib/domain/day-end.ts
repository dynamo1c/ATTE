/**
 * "End the day early" for a department (decided 2026-11-21): a teacher or the HOD stops the rest of
 * today's classes for some or all of the department's classes. Pure rules only, each one tested.
 *
 * - Only today, chosen "from period N": a period that has already started keeps running and counts.
 * - Sessions starting at or after period N that are not taken yet are cancelled; a class whose
 *   attendance is already saved is kept (it happened).
 * - Undo the same day brings the cancelled classes back exactly as they were.
 */
import type { IsoDate } from "./dates";

export interface PeriodTime {
  ordinal: number;
  /** "HH:MM" in college time. */
  startsAt: string;
  endsAt: string;
}

/** Periods that can still be stopped at `now` ("HH:MM"): not finished yet. */
export function endablePeriods(periods: readonly PeriodTime[], now: string): PeriodTime[] {
  return periods.filter((p) => p.endsAt > now).sort((a, b) => a.ordinal - b.ordinal);
}

/** The period to preselect: the next one that has not started; else the one running; null when the day is over. */
export function defaultEndPeriod(periods: readonly PeriodTime[], now: string): number | null {
  const open = endablePeriods(periods, now);
  return (open.find((p) => p.startsAt >= now) ?? open[0])?.ordinal ?? null;
}

/** Does an early end stop a class that starts in `startPeriod`? */
export function stopsSession(fromPeriod: number | null | undefined, startPeriod: number): boolean {
  return fromPeriod != null && startPeriod >= fromPeriod;
}

/** status_reason prefix on cancelled sessions, so undo restores exactly these. */
export const dayEndReasonPrefix = (dayEndId: number) => `Day ended early #${dayEndId}:`;

/** Lookup for session planning: class id + date → from period. */
export function dayEndIndex(rows: readonly { id: number; classGroupId: number; date: IsoDate; fromPeriod: number; note: string | null }[]) {
  const map = new Map(rows.map((r) => [`${r.classGroupId}|${r.date}`, r]));
  return (classGroupId: number, date: IsoDate) => map.get(`${classGroupId}|${date}`);
}
