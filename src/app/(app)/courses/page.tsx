import { asc, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/db/client";
import { assessmentScheme, course, department } from "@/db/schema";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, Empty, NoAccess, PageHeader, RowLink, Table, Tabs, Td, Th } from "@/components/ui";
import { canManageDepartment, visibleDepartmentIds } from "@/lib/auth/permissions";
import { requireStaff } from "@/server/current";
import { listDepartments } from "@/server/queries";
import { createCourse } from "./actions";
import { COURSE_KIND_LABEL, CourseFields } from "./course-fields";

export const metadata = { title: "Subjects · MEI Attendance" };

export default async function CoursesPage(props: PageProps<"/courses">) {
  const me = await requireStaff();
  const visible = visibleDepartmentIds(me.actor);
  if (visible && visible.length === 0) return <NoAccess what="subjects" />;
  const sp = await props.searchParams;
  const allDepts = await listDepartments();
  const departments = visible ? allDepts.filter((d) => visible.includes(d.id)) : allDepts;
  const dept = departments.find((d) => String(d.id) === sp.dept) ?? (departments.length === 1 ? departments[0] : null);

  const db = getDb();
  const [all, schemes] = await Promise.all([
    db
      .select({
        id: course.id,
        code: course.code,
        shortName: course.shortName,
        name: course.name,
        kind: course.kind,
        semester: course.semester,
        active: course.active,
        dept: department.code,
        departmentId: course.departmentId,
      })
      .from(course)
      .innerJoin(department, eq(department.id, course.departmentId))
      .where(
        inArray(
          course.departmentId,
          departments.map((d) => d.id),
        ),
      )
      .orderBy(asc(department.code), asc(course.semester), asc(course.code)),
    db.select({ id: assessmentScheme.id, name: assessmentScheme.name }).from(assessmentScheme).orderBy(asc(assessmentScheme.name)),
  ]);
  const canAdd = departments.some((d) => canManageDepartment(me.actor, d.id));
  const subtitle = "The syllabus catalogue. Give a subject to a class from that class's page.";
  const addCard = canAdd && (
    <Card title="Add a subject" className="mt-6 max-w-3xl">
      <ActionForm action={createCourse} resetOnSuccess className="space-y-4">
        <CourseFields departments={departments} schemes={schemes} />
        <SubmitButton>Add subject</SubmitButton>
      </ActionForm>
    </Card>
  );

  // Browse first: the department list, then one department's subjects by semester.
  if (!dept) {
    return (
      <>
        <PageHeader section title="Subjects" subtitle={subtitle} />
        <Card flush>
          {departments.map((d) => {
            const own = all.filter((c) => c.departmentId === d.id);
            const sems = [...new Set(own.map((c) => c.semester))].sort((a, b) => a - b);
            return (
              <RowLink key={d.id} href={`/courses?dept=${d.id}`}>
                <span className="code text-slate-900">{d.code}</span> <span className="text-slate-700">{d.name}</span>
                <span className="block text-sm text-slate-600 tabular-nums">
                  {own.length} subjects{sems.length > 0 && ` · Sem ${sems.join(", ")}`}
                </span>
              </RowLink>
            );
          })}
        </Card>
        {addCard}
      </>
    );
  }
  const inDept = all.filter((c) => c.departmentId === dept.id);
  const semesters = [...new Set(inDept.map((c) => c.semester))].sort((a, b) => a - b);
  const sem = semesters.find((n) => String(n) === sp.sem) ?? null;
  const rows = inDept.filter((c) => sem === null || c.semester === sem);
  const href = (n: number | null) => `/courses?${new URLSearchParams({ dept: String(dept.id), ...(n ? { sem: String(n) } : {}) })}`;

  return (
    <>
      <PageHeader
        section={departments.length === 1}
        title={departments.length === 1 ? "Subjects" : dept.name}
        subtitle={subtitle}
        back={departments.length > 1 ? { href: "/courses", label: "All departments" } : undefined}
      />
      {semesters.length > 1 && (
        <Tabs items={[{ href: href(null), label: "All semesters", active: sem === null }, ...semesters.map((n) => ({ href: href(n), label: `Sem ${n}`, active: sem === n }))]} />
      )}
      <Card>
        {rows.length === 0 ? (
          <Empty>No subjects here yet.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Subject</Th>
                <Th>Sem</Th>
                <Th>Type</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className={c.active ? "" : "opacity-50"}>
                  <Td className="font-mono text-xs">{c.code}</Td>
                  <Td>
                    <Link href={`/courses/${c.id}`} className="font-medium text-blue-700 hover:underline">
                      {c.shortName}
                    </Link>
                    {c.name !== c.shortName && <span className="text-slate-500"> — {c.name}</span>}
                    {!c.active && <Badge tone="red">Inactive</Badge>}
                  </Td>
                  <Td>{c.semester}</Td>
                  <Td className="text-slate-600">{COURSE_KIND_LABEL[c.kind]}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      {addCard}
    </>
  );
}
