import { Tabs } from "@/components/ui";
import { loadOfficeTerms } from "@/server/office-data";
import { getCurrentTerm, parseId } from "@/server/queries";

/** The term in `?term=` if it exists, else the current term. Null when there are no terms at all. */
export async function pickTerm(raw: string | string[] | undefined) {
  const terms = await loadOfficeTerms();
  const wanted = typeof raw === "string" ? parseId(raw) : null;
  const current = await getCurrentTerm();
  const chosen = terms.find((t) => t.id === wanted) ?? terms.find((t) => t.id === current?.id) ?? terms[0] ?? null;
  return { terms, term: chosen };
}

/** One link per term; `path` is the page's own address, `extra` keeps other query parts such as `&pending=1`. */
export function TermPicker({ terms, termId, path, extra = "" }: { terms: { id: number; label: string }[]; termId: number; path: string; extra?: string }) {
  if (terms.length < 2) return null;
  return <Tabs items={terms.map((t) => ({ href: `${path}?term=${t.id}${extra}`, label: t.label, active: t.id === termId }))} />;
}
