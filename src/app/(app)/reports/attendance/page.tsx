import Link from "next/link";
import { ReportActions } from "@/components/report-actions";
import { Pct, StandingBadge } from "@/components/attendance";
import { Card, Chevron, Empty, NoAccess, PageHeader, RowLink, Stat, Stats, StatusCell, Table, Tabs, Td, Th } from "@/components/ui";
import { canViewMarksAndLeave } from "@/lib/auth/permissions";
import { tallyStanding } from "@/lib/domain/attendance";
import { formatDateShort } from "@/lib/domain/dates";
import { requireStaff } from "@/server/current";
import { getCurrentTerm, listVisibleClasses } from "@/server/queries";
import { loadShortage, shortageFilters } from "@/server/report-data";
import { ReportTabs } from "../tabs";

export const metadata = { title: "Attendance shortage · MEI Attendance" };

export default async function ShortageReport(props: PageProps<"/reports/attendance">) {
  const me = await requireStaff();
  const term = await getCurrentTerm();
  if (!term) return <NoAccess what="reports (no term set up)" />;
  const visible = await listVisibleClasses(me.actor, term.id);
  if (visible.length === 0) return <NoAccess what="attendance reports" />;

  const sp = await props.searchParams;
  const { depts, deptId, sem, level } = shortageFilters(visible, sp);
  // Browse first: with several departments the report opens on one line per department, a tap opens it.
  const index = depts.length > 1 && deptId === null;
  const { classes, rows, minPct, warnPct, to, shortCount, studentsCovered } = await loadShortage(visible, { deptId, sem: index ? null : sem, level });
  const deptSems = [...new Set(visible.filter((c) => c.departmentId === deptId || depts.length === 1).map((c) => c.semester))].sort((a, b) => a - b);
  /** This report's URL with the semester and/or the at-risk switch changed. */
  const link = (patch: { sem?: number | null; level?: string }) => {
    const nextSem = patch.sem !== undefined ? patch.sem : sem;
    const nextLevel = patch.level !== undefined ? patch.level : level === "risk" ? "risk" : "";
    const p = new URLSearchParams();
    if (deptId) p.set("dept", String(deptId));
    if (nextSem) p.set("sem", String(nextSem));
    if (nextLevel) p.set("level", nextLevel);
    return `/reports/attendance?${p}`;
  };
  const deptName = visible.find((c) => c.departmentId === deptId)?.departmentName;

  return (
    <>
      <PageHeader
        section
        title="Reports"
        subtitle={`Up to ${formatDateShort(to ?? term.startsOn)} · rule: at least ${minPct}% in every subject`}
        actions={<ReportActions excel={`/exports/shortage?${new URLSearchParams({ ...(deptId ? { dept: String(deptId) } : {}), ...(sem ? { sem: String(sem) } : {}), level })}`} />}
      />
      <ReportTabs showMarks={canViewMarksAndLeave(me.actor)} active="attendance" />

      <Stats className="mb-5">
        <Stat label={`Students below ${minPct}%`} value={shortCount} hint={`of ${studentsCovered.toLocaleString("en-IN")} in ${classes.length} classes`} />
        {level === "risk" && <Stat label={`At risk (${minPct}–${warnPct}%)`} value={rows.length - shortCount} />}
      </Stats>

      {index ? (
        <Card
          title={`Departments · ${level === "risk" ? `below ${warnPct}%` : `below ${minPct}%`} in a subject`}
          actions={<RiskToggle href={link({ level: level === "risk" ? "" : "risk" })} on={level === "risk"} warnPct={warnPct} />}
          flush
        >
          {depts.map(([id, code]) => {
            const n = rows.filter((r) => r.cls.departmentId === id).length;
            const name = visible.find((c) => c.departmentId === id)?.departmentName;
            return (
              <RowLink
                key={id}
                href={`/reports/attendance?${new URLSearchParams({ dept: String(id), ...(level === "risk" ? { level } : {}) })}`}
                status={
                  <StatusCell tone={n ? "red" : "green"} solid={n > 0}>
                    {n ? n : "OK"}
                  </StatusCell>
                }
              >
                <span className="code text-slate-900">{code}</span> <span className="text-slate-700">{name}</span>
                <span className="block text-sm text-slate-600 tabular-nums">
                  {n} student{n === 1 ? "" : "s"} below the line · {classes.filter((c) => c.departmentId === id).length} classes
                </span>
              </RowLink>
            );
          })}
        </Card>
      ) : (
        <>
          {depts.length > 1 && (
            <p className="mb-2">
              <Link href={`/reports/attendance${level === "risk" ? "?level=risk" : ""}`} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
                <Chevron dir="left" /> All departments
              </Link>
              <span className="ml-2 text-sm text-slate-600">{deptName}</span>
            </p>
          )}
          <Tabs
            items={[{ href: link({ sem: null }), label: "All semesters", active: sem === null }, ...deptSems.map((n) => ({ href: link({ sem: n }), label: `Sem ${n}`, active: sem === n }))]}
            aside={<RiskToggle href={link({ level: level === "risk" ? "" : "risk" })} on={level === "risk"} warnPct={warnPct} />}
          />
          <Card title={level === "risk" ? `Below ${warnPct}% in a subject` : `Below ${minPct}% in a subject`}>
            {rows.length === 0 ? (
              <Empty>No student is below the line here.</Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Class</Th>
                    <Th>Student</Th>
                    <Th>Subjects</Th>
                    <Th className="text-right">Overall</Th>
                    <Th>Needs</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ cls, s, weak, need }) => (
                    <tr key={s.studentId}>
                      <Td className="whitespace-nowrap">
                        <Link href={`/classes/${cls.id}/attendance?show=risk`} className="text-blue-700 hover:underline">
                          {cls.departmentCode} Sem {cls.semester}
                        </Link>
                      </Td>
                      <Td>
                        <Link href={`/students/${s.studentId}`} className="text-blue-700 hover:underline">
                          {s.name}
                        </Link>
                        <div className="font-mono text-xs text-slate-500">{s.regNo}</div>
                      </Td>
                      <Td>
                        <div className="flex flex-wrap gap-1.5">
                          {weak.map((w) => (
                            <span key={w.o.offeringId} className="text-xs" title={w.subject.name}>
                              {w.subject.shortName} <Pct tally={w.o.total} standing={w.standing} compact />
                            </span>
                          ))}
                        </div>
                      </Td>
                      <Td label="Overall" className="text-right">
                        <Pct tally={s.attendance.overall} standing={tallyStanding(s.attendance.overall, minPct, warnPct)} compact />
                      </Td>
                      <Td className="text-sm text-slate-600">{need > 0 ? `${need} classes in a row` : "—"}</Td>
                      <Td>
                        <StandingBadge standing={s.standing} minPct={minPct} />
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </>
  );
}

/** One link that switches between "shortage only" and "shortage + at risk". */
function RiskToggle({ href, on, warnPct }: { href: string; on: boolean; warnPct: number }) {
  return (
    <Link
      href={href}

      className={`inline-flex min-h-9 items-center gap-2 rounded-sm border px-2.5 text-sm ${on ? "border-amber-400 bg-amber-50 font-medium text-amber-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
    >
      <span aria-hidden className={`size-3 rounded-sm border ${on ? "border-amber-600 bg-amber-500" : "border-slate-400"}`} />
      Include at risk (below {warnPct}%)
    </Link>
  );
}
