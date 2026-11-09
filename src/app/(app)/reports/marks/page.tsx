import Link from "next/link";
import { ReportActions } from "@/components/report-actions";
import { Card, Chevron, Empty, NoAccess, PageHeader, RowLink, Stat, Stats, StatusCell, Table, Td, Th } from "@/components/ui";
import { canViewMarksAndLeave } from "@/lib/auth/permissions";
import { formatMark } from "@/lib/domain/marks";
import { requireStaff } from "@/server/current";
import { getClassMarks } from "@/server/marks-data";
import { getCurrentTerm, getSettings, listVisibleClasses, mapLimit } from "@/server/queries";
import { ReportTabs } from "../tabs";

export const metadata = { title: "Low marks · MEI Attendance" };

export default async function LowMarksReport(props: PageProps<"/reports/marks">) {
  const me = await requireStaff();
  if (!canViewMarksAndLeave(me.actor)) return <NoAccess what="marks reports" />;
  const term = await getCurrentTerm();
  if (!term) return <NoAccess what="reports (no term set up)" />;
  const visible = await listVisibleClasses(me.actor, term.id);
  if (visible.length === 0) return <NoAccess what="reports" />;
  const sp = await props.searchParams;
  const depts = [...new Map(visible.map((c) => [c.departmentId, c.departmentCode])).entries()];
  const deptId = typeof sp.dept === "string" && depts.some(([id]) => String(id) === sp.dept) ? Number(sp.dept) : null;
  const classes = visible.filter((c) => deptId === null || c.departmentId === deptId);
  const settings = await getSettings();
  const low = settings.lowMarksPct;

  const results = await mapLimit(classes, 4, (c) => getClassMarks(c.id));
  const rows = results.flatMap((data, i) =>
    data.students
      .filter((s) => s.current)
      .map((s) => {
        const weak = data.subjects.flatMap((sub) => {
          const r = s.subjects.get(sub.offeringId)!.result;
          const v = r.cie.scaled ?? r.cie.scaledSoFar;
          return v !== null && v * 100 < low * r.cieOutOf ? [{ subject: sub.subject, value: v, outOf: r.cieOutOf, final: r.cie.scaled !== null, parts: `${r.cie.entered}/${r.cie.parts}` }] : [];
        });
        return { cls: classes[i], s, weak, worst: Math.min(...weak.map((w) => (w.value / w.outOf) * 100)) };
      })
      .filter((r) => r.weak.length > 0),
  );
  rows.sort((a, b) => a.cls.departmentCode.localeCompare(b.cls.departmentCode) || a.cls.semester - b.cls.semester || a.worst - b.worst);
  const studentCount = results.reduce((n, d) => n + d.students.filter((s) => s.current).length, 0);

  return (
    <>
      <PageHeader section title="Reports" subtitle={`Internal marks (CIE) below ${low}% in a subject — from the tests entered so far, including drafts.`} actions={<ReportActions />} />
      <ReportTabs active="marks" />
      <Stats className="mb-5">
        <Stat label={`Students below ${low}% in a subject`} value={rows.length} hint={`of ${studentCount.toLocaleString("en-IN")} in ${classes.length} classes`} />
      </Stats>
      {depts.length > 1 && deptId === null ? (
        // Browse first: one line per department, a tap opens its list.
        <Card title="Departments" flush>
          {depts.map(([id, code]) => {
            const n = rows.filter((r) => r.cls.departmentId === id).length;
            return (
              <RowLink
                key={id}
                href={`/reports/marks?dept=${id}`}
                status={
                  <StatusCell tone={n ? "red" : "green"} solid={n > 0}>
                    {n ? n : "OK"}
                  </StatusCell>
                }
              >
                <span className="code text-slate-900">{code}</span> <span className="text-slate-700">{visible.find((c) => c.departmentId === id)?.departmentName}</span>
                <span className="block text-sm text-slate-600 tabular-nums">
                  {n} student{n === 1 ? "" : "s"} below {low}% in a subject
                </span>
              </RowLink>
            );
          })}
        </Card>
      ) : (
        <>
          {depts.length > 1 && (
            <Link href="/reports/marks" className="mb-2 inline-flex min-h-9 items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
              <Chevron dir="left" /> All departments
            </Link>
          )}
          <Card title="Low internal marks">
            {rows.length === 0 ? (
              <Empty>No student is below {low}%.</Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Class</Th>
                    <Th>Student</Th>
                    <Th>Subjects (internal so far)</Th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ cls, s, weak }) => (
                    <tr key={s.studentId}>
                      <Td className="whitespace-nowrap">
                        <Link href={`/classes/${cls.id}/marks`} className="text-blue-700 hover:underline">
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
                            <span key={w.subject} className="rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-800" title={`${w.parts} tests entered${w.final ? "" : " (so far)"}`}>
                              {w.subject} {formatMark(w.value)}/{w.outOf}
                              {!w.final && "*"}
                            </span>
                          ))}
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            <p className="mt-3 text-xs text-slate-500">* so far: not every test is in yet. The low level is set in Settings.</p>
          </Card>
        </>
      )}
    </>
  );
}
