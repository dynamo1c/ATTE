import { describe, expect, it } from "vitest";
import { dayEndIndex, defaultEndPeriod, endablePeriods, stopsSession, type PeriodTime } from "./day-end";

const periods: PeriodTime[] = [
  { ordinal: 1, startsAt: "09:00", endsAt: "10:00" },
  { ordinal: 2, startsAt: "10:00", endsAt: "11:00" },
  { ordinal: 3, startsAt: "11:00", endsAt: "12:00" },
  { ordinal: 4, startsAt: "12:00", endsAt: "13:00" },
  { ordinal: 5, startsAt: "13:30", endsAt: "14:30" },
  { ordinal: 6, startsAt: "14:30", endsAt: "15:30" },
  { ordinal: 7, startsAt: "15:30", endsAt: "16:30" },
];

describe("end the day early", () => {
  it("preselects the next period that has not started", () => {
    expect(defaultEndPeriod(periods, "08:30")).toBe(1);
    expect(defaultEndPeriod(periods, "14:05")).toBe(6); // P5 running
    expect(defaultEndPeriod(periods, "13:10")).toBe(5); // lunch
    expect(defaultEndPeriod(periods, "14:30")).toBe(6); // P6 starts exactly now
  });

  it("falls back to the running period at the end of the day, and to nothing once the day is over", () => {
    expect(defaultEndPeriod(periods, "16:00")).toBe(7);
    expect(defaultEndPeriod(periods, "16:30")).toBeNull();
    expect(endablePeriods(periods, "16:45")).toEqual([]);
  });

  it("offers every period not finished yet, running one included", () => {
    expect(endablePeriods(periods, "14:05").map((p) => p.ordinal)).toEqual([5, 6, 7]);
  });

  it("stops classes starting at or after the chosen period; a block that already started carries on", () => {
    expect(stopsSession(6, 6)).toBe(true);
    expect(stopsSession(6, 7)).toBe(true);
    expect(stopsSession(6, 5)).toBe(false); // lab P5-P7 started before P6
    expect(stopsSession(null, 7)).toBe(false);
  });

  it("looks up a class's early end by class and date only", () => {
    const find = dayEndIndex([{ id: 9, classGroupId: 2, date: "2026-11-21", fromPeriod: 6, note: null }]);
    expect(find(2, "2026-11-21")?.fromPeriod).toBe(6);
    expect(find(2, "2026-11-22")).toBeUndefined();
    expect(find(3, "2026-11-21")).toBeUndefined();
  });
});
