import { describe, expect, it } from "vitest";
import { dayEndIndex, defaultEndTime, endableTimes, stopsSession, type ClassTime } from "./day-end";

// Today's classes in a department (B1 and B2 labs share a start; a lab runs 13:30–15:30).
const times: ClassTime[] = [
  { startsAt: "09:00", endsAt: "10:00" },
  { startsAt: "10:00", endsAt: "11:00" },
  { startsAt: "10:00", endsAt: "12:00" },
  { startsAt: "13:30", endsAt: "15:30" },
  { startsAt: "14:30", endsAt: "15:30" },
  { startsAt: "15:30", endsAt: "16:30" },
];

describe("end the day early", () => {
  it("preselects the next start time not reached yet", () => {
    expect(defaultEndTime(times, "08:30")).toBe("09:00");
    expect(defaultEndTime(times, "14:05")).toBe("14:30"); // 13:30 lab running
    expect(defaultEndTime(times, "13:10")).toBe("13:30"); // lunch
    expect(defaultEndTime(times, "14:30")).toBe("14:30"); // starts exactly now
  });

  it("falls back to the running class at the end of the day, and to nothing once the day is over", () => {
    expect(defaultEndTime(times, "16:00")).toBe("15:30");
    expect(defaultEndTime(times, "16:30")).toBeNull();
    expect(endableTimes(times, "16:45")).toEqual([]);
  });

  it("offers every start time whose classes have not all finished, once each", () => {
    expect(endableTimes(times, "14:05")).toEqual(["13:30", "14:30", "15:30"]);
    expect(endableTimes(times, "10:30")).toEqual(["10:00", "13:30", "14:30", "15:30"]);
  });

  it("stops classes starting at or after the chosen time; a class that already started carries on", () => {
    expect(stopsSession("14:30", "14:30")).toBe(true);
    expect(stopsSession("14:30", "15:30")).toBe(true);
    expect(stopsSession("14:30", "13:30")).toBe(false);
    expect(stopsSession(null, "15:30")).toBe(false);
  });

  it("looks up a class's early end by class and date only", () => {
    const find = dayEndIndex([{ id: 9, classGroupId: 2, date: "2026-11-21", fromTime: "14:30", note: null }]);
    expect(find(2, "2026-11-21")?.fromTime).toBe("14:30");
    expect(find(2, "2026-11-22")).toBeUndefined();
    expect(find(3, "2026-11-21")).toBeUndefined();
  });
});
