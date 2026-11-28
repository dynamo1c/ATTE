// Office admission rules: entry routes, categories, documents and what is still pending.

export type EntryRoute = "SSLC" | "CBSE" | "ICSE" | "PUC" | "ITI";
export const ENTRY_ROUTES: readonly EntryRoute[] = ["SSLC", "CBSE", "ICSE", "PUC", "ITI"];
export const ENTRY_ROUTE_LABEL: Record<EntryRoute, string> = {
  SSLC: "SSLC",
  CBSE: "CBSE",
  ICSE: "ICSE",
  PUC: "Lateral – 12th / PUC",
  ITI: "Lateral – ITI",
};

/** Lateral entry students join in the 2nd year (Sem 3). */
export function isLateral(r: EntryRoute): boolean {
  return r === "PUC" || r === "ITI";
}

export function joiningSemester(r: EntryRoute): 1 | 3 {
  return isLateral(r) ? 3 : 1;
}

export type Category = "GM" | "SC" | "ST" | "CAT1" | "2A" | "2B" | "3A" | "3B";
export const CATEGORIES: readonly Category[] = ["GM", "SC", "ST", "CAT1", "2A", "2B", "3A", "3B"];
export const CATEGORY_LABEL: Record<Category, string> = {
  GM: "General",
  SC: "SC",
  ST: "ST",
  CAT1: "Category 1",
  "2A": "2A",
  "2B": "2B",
  "3A": "3A",
  "3B": "3B",
};

export type DocStatus = "GIVEN" | "PENDING";
export type DocKey = "sslcCard" | "tc" | "medical" | "casteCert" | "qualifyingCard";
export const DOC_LABEL: Record<DocKey, string> = {
  sslcCard: "SSLC marks card",
  tc: "School TC",
  medical: "Medical certificate",
  casteCert: "Caste certificate",
  qualifyingCard: "12th / ITI marks card",
};

export function neededDocuments(route: EntryRoute, category: Category): DocKey[] {
  const docs: DocKey[] = ["sslcCard", "tc", "medical"];
  if (category !== "GM") docs.push("casteCert");
  if (isLateral(route)) docs.push("qualifyingCard");
  return docs;
}

type PendingInput = { route: EntryRoute; category: Category; feePaid: boolean } & Partial<Record<DocKey, DocStatus | null>>;

/** Labels of needed documents not yet given, then "College fee" if unpaid. */
export function pendingItems(a: PendingInput): string[] {
  const items = neededDocuments(a.route, a.category)
    .filter((k) => a[k] !== "GIVEN")
    .map((k) => DOC_LABEL[k]);
  if (!a.feePaid) items.push("College fee");
  return items;
}

/** A student cannot move between first-year and lateral entry. */
export function canChangeRoute(from: EntryRoute, to: EntryRoute): boolean {
  return isLateral(from) === isLateral(to);
}

/** Whole years between two YYYY-MM-DD dates; a 29 Feb birthday is reached on 1 Mar in non-leap years. */
export function ageOn(dob: string, today: string): number {
  const [by, bm, bd] = dob.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  const birthdayPassed = tm > bm || (tm === bm && td >= bd);
  return ty - by - (birthdayPassed ? 0 : 1);
}

export function normalizeCrn(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}
export const CRN_PATTERN = /^[A-Z0-9]{6,30}$/;
