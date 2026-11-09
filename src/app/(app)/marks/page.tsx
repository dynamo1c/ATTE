import { sql } from "drizzle-orm";
import Link from "next/link";
import { FilterBar, FilterSearch, FilterSelect } from "@/components/filters";
import { PartLegend, PartStrip } from "@/components/marks";
import { Card, Empty, NoAccess, PageHeader, Table, Tabs, Td, Th } from "@/components/ui";
import { canEnterMarks, canViewMarksAndLeave, classTeacherClassIds, hodDepartmentIds, seesWholeCollege } from "@/lib/auth/permissions";
import { requireStaff } from "@/server/current";
import { listOfferingMarks } from "@/server/marks-data";
import { getCurrentTerm } from "@/server/queries";

export const metadata = { title: "Marks · MEI Attendance" };

const STATUS = { entering: "Being entered", "not-started": "Not started", shown: "All shown to parents" } as const;
type StatusKey = keyof typeof STATUS;

export default async function MarksPage(props: PageProps<"/marks">) {
  const me = await requireStaff();
  if (!canViewMarksAndLeave(me.actor)) return <NoAccess what="marks" />;
  const term = await getCurrentTerm();
  if (!term) return <NoAccess what="marks (no term set up)" />;
  const sp = await props.searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 60) : "");
  const depts = hodDepartmentIds(me.actor);
  const wide = seesWholeCollege(me.actor) || depts.length > 0;
  const scope = wide && str("scope") === "mine" ? "mine" : wide ? "all" : "mine";

  const own = [...new Set([...classTeacherClassIds(me.actor)])];
  const where =
    scope === "mine"
      ? sql`cg.term_id = ${term.id} AND (EXISTS (SELECT 1 FROM teaching_assignment ta WHERE ta.offering_id = o.id AND ta.staff_id = ${me.id})
             ${
               own.length
                 ? sql`OR cg.id IN (${sql.join(
                     own.map((c) => sql`${c}`),
                     sql`, `,
                   )})`
                 : sql``
             })`
      : seesWholeCollege(me.actor)
        ? sql`cg.term_id = ${term.id}`
        : sql`cg.term_id = ${term.id} AND cg.department_id IN (${sql.join(
            depts.map((d) => sql`${d}`),
            sql`, `,
          )})`;
  const offerings = await listOfferingMarks(where);
  if (offerings.length === 0 && !wide) return <NoAccess what="marks (you don't teach any subject this term)" />;

  // Filters (all in the URL). Options come from what this person can see, so nothing filters to an empty list by design.
  const dept = str("dept");
  const sem = str("sem");
  const cls = str("class");
  const status = (str("status") in STATUS ? str("status") : "") as StatusKey | "";
  const q = str("q").toLowerCase();
  const deptOptions = [...new Map(offerings.map((o) => [String(o.classRef.departmentId), o.className.split(" ")[0]])).entries()].map(([value, label]) => ({ value, label }));
  const semOptions = [...new Set(offerings.map((o) => o.className.split("Sem ")[1]))].sort().map((s) => ({ value: s, label: `Sem ${s}` }));
  const classOptions = [...new Map(offerings.filter((o) => !dept || String(o.classRef.departmentId) === dept).map((o) => [String(o.classRef.id), o.className])).entries()].map(([value, label]) => ({
    value,
    label,
  }));
  const shown = offerings.filter((o) => {
    if (dept && String(o.classRef.departmentId) !== dept) return false;
    if (sem && o.className.split("Sem ")[1] !== sem) return false;
    if (cls && String(o.classRef.id) !== cls) return false;
    if (q && !`${o.subject} ${o.subjectName} ${o.code}`.toLowerCase().includes(q)) return false;
    const st = o.parts.map((p) => p.assessment?.status ?? "NONE");
    if (status === "entering" && !st.some((s) => s === "DRAFT" || s === "SUBMITTED")) return false;
    if (status === "not-started" && !st.includes("NONE")) return false;
    if (status === "shown" && !st.every((s) => s === "PUBLISHED")) return false;
    return true;
  });
  const active = Boolean(dept || sem || cls || status || q);
  const base = scope === "mine" ? "/marks?scope=mine" : "/marks";

  return (
    <>
      <PageHeader section title="Marks" subtitle="Internal (CIE) is all tests + activity, scaled to 50. Final exam out of 100, scaled to 50." />

      {wide && (
        <Tabs
          items={[
            { href: "/marks", label: seesWholeCollege(me.actor) ? "All subjects" : "Department", active: scope === "all" },
            { href: "/marks?scope=mine", label: "My subjects", active: scope === "mine" },
          ]}
        />
      )}

      {offerings.length > 6 && (
        <FilterBar clearHref={base} active={active} count={`${shown.length} of ${offerings.length} subjects`}>
          {scope === "mine" && <input type="hidden" name="scope" value="mine" />}
          <FilterSearch value={str("q")} placeholder="Subject" />
          {deptOptions.length > 1 && <FilterSelect name="dept" label="Department" value={dept} options={deptOptions} all="All departments" />}
          {semOptions.length > 1 && <FilterSelect name="sem" label="Semester" value={sem} options={semOptions} all="All semesters" />}
          {classOptions.length > 1 && <FilterSelect name="class" label="Class" value={cls} options={classOptions} all="All classes" />}
          <FilterSelect name="status" label="Status" value={status} options={Object.entries(STATUS).map(([value, label]) => ({ value, label }))} all="Any status" />
        </FilterBar>
      )}

      <PartLegend />
      <Card>
        {shown.length === 0 ? (
          <Empty
            action={
              active && (
                <Link href={base} className="font-medium text-blue-700 hover:underline">
                  Clear filters
                </Link>
              )
            }
          >
            {active ? "No subject matches these filters." : "No subjects this term."}
          </Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Subject</Th>
                <Th>Class</Th>
                <Th>Tests</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.offeringId}>
                  <Td>
                    <Link href={`/marks/${o.offeringId}`} className="font-semibold text-blue-700 hover:underline">
                      {o.subject}
                    </Link>
                    <span className="text-slate-600 md:hidden"> · {o.className}</span>
                    <div className="max-w-64 text-xs text-slate-600">{o.subjectName}</div>
                  </Td>
                  <Td cell="hide" className="whitespace-nowrap">
                    {o.className}
                  </Td>
                  <Td>
                    <PartStrip offeringId={o.offeringId} parts={o.parts.map((p) => ({ ...p, mine: canEnterMarks(me.actor, { classRef: o.classRef, assignedStaffIds: p.assignedStaffIds }) }))} />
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
