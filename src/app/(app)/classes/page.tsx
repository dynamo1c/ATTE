import Link from "next/link";
import { Card, Empty, NoAccess, PageHeader, RowLink, StatusCell, Table, Tabs, Td, Th } from "@/components/ui";
import { classTeacherClassIds, seesWholeCollege, visibleDepartmentIds } from "@/lib/auth/permissions";
import { formatDateShort } from "@/lib/domain/dates";
import { requireStaff } from "@/server/current";
import { getCurrentTerm, listClasses } from "@/server/queries";

export const metadata = { title: "Classes · MEI Attendance" };

export default async function ClassesPage(props: PageProps<"/classes">) {
  const me = await requireStaff();
  const term = await getCurrentTerm();
  if (!term) return <NoAccess what="classes (no term set up yet)" />;
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const depts = visibleDepartmentIds(me.actor);
  const ownClasses = [...new Set([...classTeacherClassIds(me.actor), ...me.actor.teachingClassIds])];
  const classes = seesWholeCollege(me.actor)
    ? await listClasses(term.id)
    : depts && depts.length > 0
      ? (await listClasses(term.id)).filter((c) => depts.includes(c.departmentId) || ownClasses.includes(c.id))
      : await listClasses(term.id, { classIds: ownClasses });

  const termLine = `${term.kind === "ODD" ? "Odd" : "Even"} semester · ${formatDateShort(term.startsOn)} – ${formatDateShort(term.endsOn)}`;
  // Browse first: with several departments the page opens on the department list, a tap opens one.
  const departments = [...new Map(classes.map((c) => [String(c.departmentId), { id: String(c.departmentId), code: c.departmentCode, name: c.departmentName }])).values()];
  const dept = departments.find((d) => d.id === str("dept"));
  if (departments.length > 1 && !dept) {
    return (
      <>
        <PageHeader section title="Classes" subtitle={termLine} />
        <Card flush>
          {departments.map((d) => {
            const own = classes.filter((c) => String(c.departmentId) === d.id);
            const noTeacher = own.filter((c) => !c.classTeacher).length;
            return (
              <RowLink key={d.id} href={`/classes?dept=${d.id}`} status={noTeacher ? <StatusCell tone="amber">{noTeacher} no CT</StatusCell> : undefined}>
                <span className="code text-slate-900">{d.code}</span> <span className="text-slate-700">{d.name}</span>
                <span className="block text-sm text-slate-600 tabular-nums">
                  {own.length} classes · {own.reduce((n, c) => n + c.students, 0)} students
                </span>
              </RowLink>
            );
          })}
        </Card>
      </>
    );
  }
  const semesters = [...new Set(classes.filter((c) => !dept || String(c.departmentId) === dept.id).map((c) => c.semester))].sort((a, b) => a - b);
  const sem = semesters.find((n) => String(n) === str("sem")) ?? null;
  const shown = classes.filter((c) => (!dept || String(c.departmentId) === dept.id) && (sem === null || c.semester === sem));
  const href = (n: number | null) => `/classes?${new URLSearchParams({ ...(dept ? { dept: dept.id } : {}), ...(n ? { sem: String(n) } : {}) })}`;
  const active = Boolean(dept || sem);

  return (
    <>
      <PageHeader
        section={!dept || departments.length === 1}
        title={dept && departments.length > 1 ? dept.name : "Classes"}
        subtitle={termLine}
        back={dept && departments.length > 1 ? { href: "/classes", label: "All departments" } : undefined}
      />
      {semesters.length > 1 && (
        <Tabs items={[{ href: href(null), label: "All semesters", active: sem === null }, ...semesters.map((n) => ({ href: href(n), label: `Sem ${n}`, active: sem === n }))]} />
      )}
      <Card>
        {shown.length === 0 ? (
          <Empty>{active ? "No class here." : "You are not linked to any class yet."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Class</Th>
                <Th>Class teacher</Th>
                <Th>Timetable</Th>
                <Th className="text-right">Students</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <Td>
                    <Link href={`/classes/${c.id}`} className="font-semibold text-blue-700 hover:underline">
                      {c.departmentCode} Sem {c.semester}
                    </Link>
                  </Td>
                  <Td label="Class teacher">{c.classTeacher ?? <span className="font-medium text-amber-800">Not set</span>}</Td>
                  <Td cell="hide">
                    <Link href={`/classes/${c.id}/timetable`} className="text-blue-700 hover:underline">
                      Timetable
                    </Link>
                  </Td>
                  <Td label="Students" className="text-right tabular-nums">
                    {c.students}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
