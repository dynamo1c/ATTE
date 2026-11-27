import { describe, expect, it } from "vitest";
import { dayBlocks, gridColumns, rowSlots } from "./day-grid";

// Hour n of the day: 09:00 is hour 1.
const h = (n: number) => `${String(8 + n).padStart(2, "0")}:00`;
const s = (id: string, from: number, to = from) => ({ id, startsAt: h(from), endsAt: h(to + 1) });

describe("dayBlocks", () => {
  it("puts parallel batches in one cell and keeps separate periods apart", () => {
    const blocks = dayBlocks([s("CN B1", 1), s("DC&T B2", 1), s("S&NA B1", 3), s("DSP B2", 3)]);
    expect(blocks.map((b) => [b.from, b.to, b.sessions.map((x) => x.id)])).toEqual([
      [h(1), h(2), ["CN B1", "DC&T B2"]],
      [h(3), h(4), ["S&NA B1", "DSP B2"]],
    ]);
  });

  it("a lab spanning periods takes the classes that overlap it", () => {
    const blocks = dayBlocks([s("FEEE B2", 2), s("IT lab B1", 1, 2), s("BDLCO", 4)]);
    expect(blocks.map((b) => [b.from, b.to, b.sessions.map((x) => x.id)])).toEqual([
      [h(1), h(3), ["IT lab B1", "FEEE B2"]],
      [h(4), h(5), ["BDLCO"]],
    ]);
  });

  it("a full-morning specialization is one cell", () => {
    expect(dayBlocks([s("SPEC", 1, 4)])).toEqual([{ from: h(1), to: h(5), sessions: [s("SPEC", 1, 4)] }]);
    expect(dayBlocks([])).toEqual([]);
  });
});

describe("rowSlots", () => {
  const columns = [1, 2, 3, 4, 5, 6, 7].map(h);
  it("marks spans, covered columns and empty ones", () => {
    const slots = rowSlots(columns, dayBlocks([s("lab", 1, 2), s("x", 4), s("y", 5, 7)]));
    expect(slots.map((x) => (x.kind === "block" ? `block${x.span}` : x.kind))).toEqual(["block2", "covered", "empty", "block1", "block3", "covered", "covered"]);
  });
});

describe("gridColumns", () => {
  it("is every distinct start time in order, so odd times get their own column", () => {
    expect(gridColumns([s("a", 3), s("b", 1, 2), { startsAt: "09:30", endsAt: "10:15" }, s("c", 1)])).toEqual(["09:00", "09:30", "11:00"]);
  });
});
