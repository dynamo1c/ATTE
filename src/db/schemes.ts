/**
 * The college's marks schemes (docs/PLAN.md §7, confirmed 2026-11-10). Used by the demo seed and by
 * db:setup for a real database. Each subject picks one; the formula is read by src/lib/domain/marks.ts.
 */
const cie = (codes: [string, string, "THEORY" | "PRACTICAL"][]) => codes.map(([code, label, component]) => ({ code, label, component, isFinal: false, maxMarks: 50 }));
const MAIN_CIE = cie([
  ["CIE_T1", "Theory test 1", "THEORY"],
  ["CIE_T2", "Theory test 2", "THEORY"],
  ["CIE_P1", "Practical test 1", "PRACTICAL"],
  ["CIE_P2", "Practical test 2", "PRACTICAL"],
  ["ACT", "Activity", "THEORY"],
]);
export const SCHEME_DEFS = {
  MAIN_THEORY: {
    name: "Main subject, theory final exam",
    formula: { cieOutOf: 50, seeOutOf: 50 },
    note: "CIE: 5 parts x 50 = 250, scaled to 50. Final theory exam /100 scaled to 50. Total /100.",
    parts: [...MAIN_CIE, { code: "SEE", label: "Final exam (theory)", component: "THEORY", isFinal: true, maxMarks: 100 }],
  },
  MAIN_PRACTICAL: {
    name: "Main subject, practical final exam",
    formula: { cieOutOf: 50, seeOutOf: 50 },
    note: "CIE: 5 parts x 50 = 250, scaled to 50. Final practical exam /100 scaled to 50. Total /100.",
    parts: [...MAIN_CIE, { code: "SEE", label: "Final exam (practical)", component: "PRACTICAL", isFinal: true, maxMarks: 100 }],
  },
  MINOR: {
    name: "Minor subject (English / Kannada / EVS), no final",
    formula: { cieOutOf: 100, seeOutOf: null, rawParts: ["ACT"] },
    note: "4 theory tests (200) scaled to 50, plus activity /50 as is. No final exam. Total /100.",
    parts: cie([
      ["CIE_T1", "Theory test 1", "THEORY"],
      ["CIE_T2", "Theory test 2", "THEORY"],
      ["CIE_T3", "Theory test 3", "THEORY"],
      ["CIE_T4", "Theory test 4", "THEORY"],
      ["ACT", "Activity", "THEORY"],
    ]),
  },
} as const;
