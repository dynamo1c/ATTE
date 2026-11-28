import { describe, expect, it } from "vitest";
import { CRN_PATTERN, ageOn, canChangeRoute, joiningSemester, neededDocuments, normalizeCrn, pendingItems } from "./admission";

describe("neededDocuments", () => {
  it("asks the basics, plus caste certificate unless General, plus the qualifying card for lateral", () => {
    expect(neededDocuments("SSLC", "GM")).toEqual(["sslcCard", "tc", "medical"]);
    expect(neededDocuments("ITI", "SC")).toEqual(["sslcCard", "tc", "medical", "casteCert", "qualifyingCard"]);
  });
});

describe("pendingItems", () => {
  it("lists needed documents not given, then the fee", () => {
    expect(
      pendingItems({ route: "CBSE", category: "2A", feePaid: false, sslcCard: "GIVEN", tc: "GIVEN", medical: "PENDING", casteCert: "GIVEN" }),
    ).toEqual(["Medical certificate", "College fee"]);
  });
  it("is empty when everything is given and paid", () => {
    expect(pendingItems({ route: "SSLC", category: "GM", feePaid: true, sslcCard: "GIVEN", tc: "GIVEN", medical: "GIVEN" })).toEqual([]);
  });
  it("ignores a stray caste certificate for General", () => {
    expect(
      pendingItems({ route: "SSLC", category: "GM", feePaid: true, sslcCard: "GIVEN", tc: "GIVEN", medical: "GIVEN", casteCert: "PENDING" }),
    ).toEqual([]);
  });
});

describe("routes", () => {
  it("joins Sem 3 only for lateral routes", () => {
    expect(joiningSemester("PUC")).toBe(3);
    expect(joiningSemester("ICSE")).toBe(1);
  });
  it("cannot switch between lateral and non-lateral", () => {
    expect(canChangeRoute("SSLC", "CBSE")).toBe(true);
    expect(canChangeRoute("SSLC", "ITI")).toBe(false);
  });
});

describe("ageOn", () => {
  it("counts whole years", () => {
    expect(ageOn("2010-11-28", "2026-11-27")).toBe(15);
    expect(ageOn("2010-11-27", "2026-11-27")).toBe(16);
    expect(ageOn("2008-02-29", "2026-02-28")).toBe(17);
  });
});

describe("normalizeCrn", () => {
  it("removes spaces and upper-cases", () => {
    const crn = normalizeCrn(" cr1126 0020 20012345 ");
    expect(crn).toBe("CR1126002020012345");
    expect(CRN_PATTERN.test(crn)).toBe(true);
    expect(CRN_PATTERN.test("CR-11")).toBe(false);
  });
});
