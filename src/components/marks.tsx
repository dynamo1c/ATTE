/** Display pieces for marks. Server-safe (no hooks). */
import Link from "next/link";
import { formatMark, type MarkEntry, type SubjectResult } from "@/lib/domain/marks";
import { StatusCell } from "./ui";

type Status = "DRAFT" | "SUBMITTED" | "PUBLISHED";
type Part = { code: string; label: string; assessment: { status: Status; marked: number } | null };

const WORD: Record<Status | "NONE", string> = { NONE: "not started", DRAFT: "being entered", SUBMITTED: "being entered", PUBLISHED: "shown to parents" };

/** One test's state as a status cell: Shown (solid green), Entering (amber, with how many marks are in), Not started (outline). */
export function PartChip({ href, part, mine }: { href: string; part: Part; mine: boolean }) {
  const st = part.assessment?.status ?? "NONE";
  const cell =
    st === "PUBLISHED" ? (
      <StatusCell tone="green" solid>Shown</StatusCell>
    ) : st === "NONE" ? (
      <StatusCell outline>Not started</StatusCell>
    ) : (
      <StatusCell tone="amber">Entering · {part.assessment?.marked ?? 0}</StatusCell>
    );
  return mine || st !== "NONE" ? (
    <Link href={href} title={`${part.label}: ${WORD[st]}`} className="shrink-0 hover:opacity-85">
      {cell}
    </Link>
  ) : (
    <span title={`${part.label}: ${WORD[st]}`}>{cell}</span>
  );
}

const CELL: Record<Status | "NONE", string> = {
  PUBLISHED: "border-green-700 bg-green-700 text-white",
  DRAFT: "border-amber-400 bg-amber-100 text-amber-950",
  SUBMITTED: "border-amber-400 bg-amber-100 text-amber-950",
  NONE: "border-slate-300 bg-white text-slate-500",
};

/**
 * A subject's tests as one strip of equal cells (T1 T2 P1 P2 Act Final), like the status column of a
 * chart: solid green = shown to parents, amber = being entered (with the number of marks in), outline =
 * not started. A cell links to the test when the viewer may open it.
 */
export function PartStrip({ offeringId, parts }: { offeringId: number; parts: (Part & { mine: boolean })[] }) {
  return (
    <ul className="grid max-w-md grid-flow-col auto-cols-fr gap-1 max-md:mt-1.5" aria-label="Tests">
      {parts.map((p) => {
        const st = p.assessment?.status ?? "NONE";
        const body = (
          <>
            <span className="code text-[0.8125rem] leading-none">{shortLabel(p.code, p.label)}</span>
            <span className="mt-0.5 text-[0.6875rem] leading-none tabular-nums opacity-90">{st === "PUBLISHED" ? "shown" : st === "NONE" ? "—" : `${p.assessment?.marked ?? 0} in`}</span>
          </>
        );
        const cls = `cell flex h-11 flex-col items-center justify-center rounded-sm border ${CELL[st]}`;
        const label = `${p.label}: ${WORD[st]}`;
        return (
          <li key={p.code}>
            {p.mine || st !== "NONE" ? (
              <Link href={`/marks/${offeringId}/${p.code}`} title={label} aria-label={label} className={`${cls} hover:brightness-95`}>
                {body}
              </Link>
            ) : (
              <span title={label} aria-label={label} className={cls}>
                {body}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Key for the strip, shown once above a list. */
export function PartLegend() {
  const key = (st: Status | "NONE", text: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block size-3.5 rounded-sm border ${CELL[st]}`} aria-hidden />
      {text}
    </span>
  );
  return (
    <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
      {key("PUBLISHED", "Shown to parents")}
      {key("DRAFT", "Being entered (marks in)")}
      {key("NONE", "Not started")}
    </p>
  );
}

export function StatusPill({ status }: { status: Status | null }) {
  const st = status ?? "NONE";
  return st === "PUBLISHED" ? (
    <StatusCell tone="green" solid>Shown to parents</StatusCell>
  ) : st === "NONE" ? (
    <StatusCell outline>Not started</StatusCell>
  ) : (
    <StatusCell tone="amber">Being entered</StatusCell>
  );
}

/** "T1", "P2", "Act", "Final" — compact column headers. */
export function shortLabel(code: string, label: string): string {
  if (code.startsWith("CIE_T")) return `T${code.slice(5)}`;
  if (code.startsWith("CIE_P")) return `P${code.slice(5)}`;
  if (code === "ACT") return "Act";
  if (code === "SEE") return "Final";
  return label;
}

export function EntryCell({ entry }: { entry: MarkEntry | undefined }) {
  if (!entry) return <span className="text-slate-300">—</span>;
  if (entry.flag) return <span className="font-medium text-red-700">{entry.flag}</span>;
  return <span className="tabular-nums">{formatMark(entry.value)}</span>;
}

/** Scaled result: final value when complete, else "so far" in grey with a tooltip. */
export function ResultCell({ value, soFar, outOf, low }: { value: number | null; soFar?: number | null; outOf: number; low?: boolean }) {
  if (value !== null) return <span className={`tabular-nums ${low ? "rounded bg-red-50 px-1 font-semibold text-red-800" : "font-medium"}`}>{formatMark(value)}</span>;
  if (soFar !== null && soFar !== undefined)
    return (
      <span className="tabular-nums text-slate-500" title={`So far, from the tests entered (out of ${outOf}). Not final until every test is in.`}>
        {formatMark(soFar)}*
      </span>
    );
  return <span className="text-slate-300">—</span>;
}

/** Is a scaled internal below the low-marks level? */
export function lowCie(r: SubjectResult, lowPct: number): boolean {
  const v = r.cie.scaled ?? r.cie.scaledSoFar;
  return v !== null && v * 100 < lowPct * r.cieOutOf;
}
