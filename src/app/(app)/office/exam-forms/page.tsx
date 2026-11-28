import { Card, Empty, NoAccess, PageHeader, RowLink, StatusCell } from "@/components/ui";
import { officeDepartmentScope } from "@/lib/auth/permissions";
import { requireStaff } from "@/server/current";
import { loadExamCounts, loadOfficeDepartments } from "@/server/office-data";
import { pickTerm, TermPicker } from "./term-picker";

export const metadata = { title: "Exam forms · MEI Attendance" };

export default async function ExamFormsPage(props: PageProps<"/office/exam-forms">) {
  const me = await requireStaff();
  const departments = await loadOfficeDepartments(officeDepartmentScope(me.actor));
  if (departments.length === 0) return <NoAccess what="exam forms" />;
  const { terms, term } = await pickTerm((await props.searchParams).term);
  if (!term) return <Empty>No terms have been set up yet.</Empty>;
  const counts = (await loadExamCounts(term.id)).filter((c) => departments.some((d) => d.id === c.departmentId));

  return (
    <>
      <PageHeader title="Exam forms" subtitle={term.label} back={{ href: "/office", label: "Office" }} />
      <TermPicker terms={terms} termId={term.id} path="/office/exam-forms" />
      <div className="space-y-4">
        {departments.map((d) => {
          const mine = counts.filter((c) => c.departmentId === d.id);
          const rowFor = (semester: number | "BACK") => mine.find((c) => c.semester === semester);
          // Semesters with students, in order, then the back-paper list (always shown: the office adds students there).
          const sems = mine.flatMap((c) => (c.semester === "BACK" ? [] : [c.semester])).sort((a, b) => a - b);
          return (
            <Card key={d.id} title={`${d.code} ${d.name}`} flush>
              {[...sems, "BACK" as const].map((sem) => {
                const c = rowFor(sem);
                const left = c ? c.total - c.given : 0;
                return (
                  <RowLink
                    key={sem}
                    href={`/office/exam-forms/${d.id}/${sem === "BACK" ? "back" : sem}?term=${term.id}`}
                    status={!c || c.total === 0 ? <StatusCell>None</StatusCell> : <StatusCell tone={left === 0 ? "green" : "amber"}>{left === 0 ? "Done" : `${left} left`}</StatusCell>}
                  >
                    <span className="font-medium">{sem === "BACK" ? "Back papers" : `Sem ${sem}`}</span>
                    <span className="text-slate-600">
                      {" "}
                      · {c?.given ?? 0} / {c?.total ?? 0} given
                    </span>
                  </RowLink>
                );
              })}
            </Card>
          );
        })}
      </div>
    </>
  );
}
