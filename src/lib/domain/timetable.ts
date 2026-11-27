import type { ResolvedDay } from "./calendar";
import type { IsoDate } from "./dates";

export type Component = "THEORY" | "PRACTICAL";
export type BatchScope = "ALL" | "B1" | "B2";

export interface SlotDef {
  id: number;
  weekday: number;
  /** "HH:MM", college time. */
  startsAt: string;
  endsAt: string;
  kind: "CLASS" | "ACTIVITY";
  offeringId: number | null;
  component: Component | null;
  batchScope: BatchScope;
}

export interface VersionDef {
  id: number;
  effectiveFrom: IsoDate;
  slots: readonly SlotDef[];
}

export interface PlannedSession {
  slotId: number;
  offeringId: number;
  component: Component;
  batchScope: BatchScope;
  date: IsoDate;
  startsAt: string;
  endsAt: string;
}

/** The timetable version in force on `date`: latest effective_from on or before it. */
export function activeVersion<V extends { effectiveFrom: IsoDate }>(versions: readonly V[], date: IsoDate): V | null {
  let best: V | null = null;
  for (const v of versions) {
    if (v.effectiveFrom <= date && (!best || v.effectiveFrom > best.effectiveFrom)) best = v;
  }
  return best;
}

/**
 * Sessions a class should have on one day. Pure: same inputs, same output — so nightly
 * generation can run any number of times (DB also enforces UNIQUE(slot_id, date)).
 * Activity periods never produce sessions (no subject to attach attendance to).
 */
export function planSessionsForDay(day: ResolvedDay, versions: readonly VersionDef[]): PlannedSession[] {
  if (!day.classesRun || day.timetableWeekday === null) return [];
  const version = activeVersion(versions, day.date);
  if (!version) return [];
  return version.slots
    .filter((s) => s.weekday === day.timetableWeekday && s.kind === "CLASS")
    .map((s) => ({
      slotId: s.id,
      offeringId: s.offeringId!,
      component: s.component!,
      batchScope: s.batchScope,
      date: day.date,
      startsAt: s.startsAt,
      endsAt: s.endsAt,
    }));
}

export type CourseKind = "INTEGRATED" | "THEORY_ONLY" | "PRACTICAL_ONLY" | "SPECIALIZATION";

/** Which parts (theory / lab) a subject of this kind can have in the timetable and teaching assignments. */
export function allowedComponents(kind: CourseKind): Component[] {
  switch (kind) {
    case "THEORY_ONLY":
      return ["THEORY"];
    case "PRACTICAL_ONLY":
      return ["PRACTICAL"];
    default:
      return ["THEORY", "PRACTICAL"];
  }
}

/**
 * A timetable version may be edited only while no class has been recorded against it.
 * Once attendance exists, changes must go into a new version so history stays exact.
 */
export function isVersionEditable(v: { effectiveFrom: IsoDate }, today: IsoDate, sessionsRecorded: number): boolean {
  return v.effectiveFrom > today || sessionsRecorded === 0;
}

export interface SlotConflict {
  a: SlotDef;
  b: SlotDef;
  reason: string;
}

/** Two classes overlap when one starts before the other ends ("10:00–11:00" and "11:00–12:00" do not). */
export function timesOverlap(a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

function scopesClash(a: BatchScope, b: BatchScope): boolean {
  return a === "ALL" || b === "ALL" || a === b;
}

/** Same group of students cannot be in two places at once. Run on every timetable save. */
export function findSlotConflicts(slots: readonly SlotDef[]): SlotConflict[] {
  const conflicts: SlotConflict[] = [];
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i];
      const b = slots[j];
      if (a.weekday !== b.weekday) continue;
      if (timesOverlap(a, b) && scopesClash(a.batchScope, b.batchScope)) {
        conflicts.push({ a, b, reason: `Weekday ${a.weekday}: ${a.startsAt}–${a.endsAt} and ${b.startsAt}–${b.endsAt} overlap for ${a.batchScope}/${b.batchScope}` });
      }
    }
  }
  return conflicts;
}

/**
 * Who can still be given a class at this time (grid editor): nothing if the whole class is busy,
 * the other lab batch if one batch is busy, anyone if the time is free.
 */
export function freeScopes(slots: readonly Pick<SlotDef, "weekday" | "startsAt" | "endsAt" | "batchScope">[], weekday: number, time: { startsAt: string; endsAt: string }): BatchScope[] {
  const here = slots.filter((s) => s.weekday === weekday && timesOverlap(s, time));
  if (here.some((s) => s.batchScope === "ALL")) return [];
  const taken = new Set(here.map((s) => s.batchScope));
  if (taken.size === 0) return ["ALL", "B1", "B2"];
  return (["B1", "B2"] as const).filter((b) => !taken.has(b));
}
