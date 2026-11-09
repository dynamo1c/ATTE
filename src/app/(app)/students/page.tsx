import { sql } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/db/client";
import { FilterBar, FilterCheck, FilterSearch, FilterSelect } from "@/components/filters";
import { Card, Empty, NoAccess, PageHeader, StatusCell, Table, Td, Th } from "@/components/ui";
import { classTeacherClassIds, seesWholeCollege, visibleDepartmentIds } from "@/lib/auth/permissions";
import { todayIn } from "@/lib/domain/dates";
import { requireStaff } from "@/server/current";
import { getCurrentTerm, listClasses } from "@/server/queries";

export const metadata = { title: "Students · MEI Attendance" };
const LIMIT = 200;

export default async function StudentsPage(props: PageProps<"/students">) {
  const me = await requireStaff();
  const term = await getCurrentTerm();
  if (!term) return <NoAccess what="students (no term set up yet)" />;
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 60) : "");
  const q = str("q");

  // Classes this person may see.
  const all = await listClasses(term.id);
  const depts = visibleDepartmentIds(me.actor);
  const own = new Set([...classTeacherClassIds(me.actor), ...me.actor.teachingClassIds]);
  const classes = seesWholeCollege(me.actor) ? all : all.filter((c) => depts?.includes(c.departmentId) || own.has(c.id));
  if (classes.length === 0) return <NoAccess what="any students" />;

  const dept = str("dept");
  const sem = str("sem");
  const cls = str("class");
  const noContact = str("nocontact") === "1";
  const deptOptions = [...new Map(classes.map((c) => [String(c.departmentId), c.departmentCode])).entries()].map(([value, label]) => ({ value, label }));
  const semOptions = [...new Set(classes.map((c) => c.semester))].sort((a, b) => a - b).map((s) => ({ value: String(s), label: `Sem ${s}` }));
  const classOptions = classes.filter((c) => !dept || String(c.departmentId) === dept).map((c) => ({ value: String(c.id), label: `${c.departmentCode} Sem ${c.semester}` }));
  const classIds = classes.filter((c) => (!dept || String(c.departmentId) === dept) && (!sem || String(c.semester) === sem) && (!cls || String(c.id) === cls)).map((c) => c.id);
  const active = Boolean(q || dept || sem || cls || noContact);

  const search = q ? sql`AND (s.reg_no ILIKE ${`%${q.replace(/\s+/g, "")}%`} OR s.name ILIKE ${`%${q}%`})` : sql``;
  const contactFilter = noContact ? sql`AND NOT EXISTS (SELECT 1 FROM parent_contact pc WHERE pc.student_id = s.id AND pc.consent_at IS NOT NULL AND pc.opted_out_at IS NULL)` : sql``;
  const today = todayIn();
  const { rows } = classIds.length
    ? await getDb().execute<{ id: number; reg_no: string; name: string; dept: string; semester: number; batch: string | null; contacts: number; consented: number; left: boolean; status: string }>(sql`
    SELECT s.id, s.reg_no, s.name, d.code AS dept, cg.semester, s.status, (m.left_on IS NOT NULL) AS left,
      (SELECT ba.batch FROM batch_assignment ba WHERE ba.membership_id = m.id AND ba.effective_from <= ${today} ORDER BY ba.effective_from DESC LIMIT 1) AS batch,
      (SELECT count(*)::int FROM parent_contact pc WHERE pc.student_id = s.id) AS contacts,
      (SELECT count(*)::int FROM parent_contact pc WHERE pc.student_id = s.id AND pc.consent_at IS NOT NULL AND pc.opted_out_at IS NULL) AS consented
    FROM class_membership m
    JOIN student s ON s.id = m.student_id
    JOIN class_group cg ON cg.id = m.class_group_id
    JOIN department d ON d.id = cg.department_id
    WHERE m.class_group_id IN (${sql.join(classIds.map((c) => sql`${c}`), sql`, `)}) ${search} ${contactFilter}
    ORDER BY d.code, cg.semester, s.reg_no
    LIMIT ${LIMIT + 1}`)
    : { rows: [] };
  const truncated = rows.length > LIMIT;
  const shown = rows.slice(0, LIMIT);

  return (
    <>
      <PageHeader section title="Students" subtitle={term.kind === "ODD" ? "Odd semester" : "Even semester"} />
      <FilterBar clearHref="/students" active={active} count={truncated ? `First ${LIMIT} shown: narrow the filters to see the rest` : `${shown.length} students`}>
        <FilterSearch value={q} placeholder="Register no. or name" />
        {deptOptions.length > 1 && <FilterSelect name="dept" label="Department" value={dept} options={deptOptions} all="All departments" />}
        {semOptions.length > 1 && <FilterSelect name="sem" label="Semester" value={sem} options={semOptions} all="All semesters" />}
        {classOptions.length > 1 && <FilterSelect name="class" label="Class" value={cls} options={classOptions} all="All classes" />}
        <FilterCheck name="nocontact" label="No parent number with consent" checked={noContact} />
      </FilterBar>
      <Card>
        {shown.length === 0 ? (
          <Empty
            action={
              active && (
                <Link href="/students" className="font-medium text-blue-700 hover:underline">
                  Clear filters
                </Link>
              )
            }
          >
            {active ? "No student matches these filters." : "No students in your classes yet."}
          </Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Register no.</Th>
                <Th>Class</Th>
                <Th>Batch</Th>
                <Th>Parent numbers</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id} className={s.left ? "text-slate-500" : ""}>
                  <Td>
                    <Link href={`/students/${s.id}`} className={`font-medium hover:underline ${s.left ? "text-slate-500 line-through" : "text-blue-700"}`}>
                      {s.name}
                    </Link>
                    {s.left && <span className="ml-2 text-sm text-slate-600">left</span>}
                  </Td>
                  <Td className="tabular-nums">{s.reg_no}</Td>
                  <Td>
                    {s.dept} Sem {s.semester}
                    {s.batch && <span className="md:hidden"> · batch {s.batch}</span>}
                  </Td>
                  <Td cell="hide">{s.batch ?? "—"}</Td>
                  <Td cell="status">
                    {s.contacts === 0 ? (
                      <StatusCell tone="red" solid title="No parent number on record">No number</StatusCell>
                    ) : s.consented < s.contacts ? (
                      <StatusCell tone="amber" title={`${s.contacts - s.consented} of ${s.contacts} without consent`}>
                        {s.consented} of {s.contacts} consent
                      </StatusCell>
                    ) : (
                      <StatusCell tone="green" title={`${s.contacts} with consent`}>{s.contacts === 1 ? "1 number" : `${s.contacts} numbers`}</StatusCell>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <p className="mt-2 text-xs text-slate-600">Parent numbers: green, every number can get messages; amber, some numbers have no consent yet; red, no number on record.</p>
    </>
  );
}
