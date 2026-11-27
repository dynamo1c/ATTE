/**
 * Lays one day's classes out like the printed timetable: one row per class, one column per start time.
 * Sessions that overlap (B1 and B2 in parallel, a 2-hour lab next to a 1-hour class) share one cell,
 * which spans from the earliest start to the latest end among them. Times are "HH:MM".
 */

export interface GridSession {
  startsAt: string;
  endsAt: string;
}

export interface GridBlock<S extends GridSession> {
  /** Start of the first session and end of the last one in the cell. */
  from: string;
  to: string;
  /** Sessions in the cell, by start time (then as given). */
  sessions: S[];
}

/** Group a class's sessions for one day into cells. Input in any order; output by time. */
export function dayBlocks<S extends GridSession>(sessions: readonly S[]): GridBlock<S>[] {
  const sorted = [...sessions].sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt));
  const blocks: GridBlock<S>[] = [];
  for (const s of sorted) {
    const last = blocks.at(-1);
    if (last && s.startsAt < last.to) {
      last.sessions.push(s);
      if (s.endsAt > last.to) last.to = s.endsAt;
    } else {
      blocks.push({ from: s.startsAt, to: s.endsAt, sessions: [s] });
    }
  }
  return blocks;
}

/** Grid columns for a set of sessions: every distinct start time, in order. */
export function gridColumns(sessions: readonly GridSession[]): string[] {
  return [...new Set(sessions.map((s) => s.startsAt))].sort();
}

/**
 * What goes in each column of a row: the block starting there, "covered" by a block that started
 * earlier, or "empty". `columns` are start times in order (gridColumns of all rows).
 */
export type Slot<S extends GridSession> = { kind: "block"; block: GridBlock<S>; span: number } | { kind: "covered" } | { kind: "empty" };

export function rowSlots<S extends GridSession>(columns: readonly string[], blocks: readonly GridBlock<S>[]): Slot<S>[] {
  const byStart = new Map(blocks.map((b) => [b.from, b]));
  const slots: Slot<S>[] = [];
  let coveredUntil = "";
  for (const c of columns) {
    const b = byStart.get(c);
    if (b) {
      slots.push({ kind: "block", block: b, span: columns.filter((q) => q >= b.from && q < b.to).length });
      coveredUntil = b.to;
    } else if (c < coveredUntil) {
      slots.push({ kind: "covered" });
    } else {
      slots.push({ kind: "empty" });
    }
  }
  return slots;
}
