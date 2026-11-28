import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Card, Empty, LinkButton, NoAccess, PageHeader, StatusCell, Table, Td, Th } from "@/components/ui";
import { canManageOffice, canViewOffice } from "@/lib/auth/permissions";
import { todayIn } from "@/lib/domain/dates";
import { requireStaff } from "@/server/current";
import { loadDepartmentCourses, loadExamForms } from "@/server/office-data";
import { listDepartments, parseId } from "@/server/queries";
import { removeBackPaperStudent, undoExamForm } from "../../actions";
import { AddBackPaperForm, GiveForm } from "../../give-form";
import { pickTerm, TermPicker } from "../../term-picker";

export const metadata = { title: "Exam forms · MEI Attendance" };

/** "2026-11-20" as "20 Nov". */
const dayMonth = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

export default async function ExamFormListPage(props: PageProps<"/office/exam-forms/[deptId]/[sem]">) {
  const me = await requireStaff();
  const params = await props.params;
  const deptId = parseId(params.deptId);
  const isBack = params.sem === "back";
  const semester = isBack ? "BACK" : /^[1-6]$/.test(params.sem) ? Number(params.sem) : null;
  if (!deptId || semester === null) notFound();
  const dept = (await listDepartments()).find((d) => d.id === deptId);
  if (!dept) notFound();
  if (!canViewOffice(me.actor, dept.id)) return <NoAccess what="this department's exam forms" />;

  const sp = await props.searchParams;
  const { terms, term } = await pickTerm(sp.term);
  if (!term) notFound();
  const pendingOnly = sp.pending === "1";
  const canManage = canManageOffice(me.actor);
  const today = todayIn();
  const [all, courses] = await Promise.all([loadExamForms(term.id, dept.id, semester), canManage ? loadDepartmentCourses(dept.id) : []]);
  const given = all.filter((r) => r.form).length;
  const rows = pendingOnly ? all.filter((r) => !r.form) : all;
  const path = `/office/exam-forms/${dept.id}/${params.sem}`;
  const title = `${dept.code} ${isBack ? "back papers" : `Sem ${semester}`}`;

  return (
    <>
      <PageHeader
        title={title}
        subtitle={`${term.label} · ${given} of ${all.length} given`}
        back={{ href: `/office/exam-forms?term=${term.id}`, label: "Exam forms" }}
        actions={
          <LinkButton href={pendingOnly ? `${path}?term=${term.id}` : `${path}?term=${term.id}&pending=1`} variant="secondary" size="sm">
            {pendingOnly ? "Show everyone" : "Not given only"}
          </LinkButton>
        }
      />
      <TermPicker terms={terms} termId={term.id} path={path} extra={pendingOnly ? "&pending=1" : ""} />
      <Card flush>
        {rows.length === 0 ? (
          <Empty>{pendingOnly ? "Every exam form has been given." : isBack ? "No back-paper students for this term yet." : "No students in this class."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Exam form</Th>
                {canManage && (
                  <Th>
                    <span className="sr-only">Actions</span>
                  </Th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.studentId}>
                  <Td>
                    <Link href={`/students/${r.studentId}`} className="font-medium text-blue-700 hover:underline">
                      {r.name}
                    </Link>
                    <div className="font-mono text-xs text-slate-600">{r.regNo}</div>
                  </Td>
                  <Td cell="status">
                    {r.form ? (
                      <StatusCell tone="green">
                        Given · CRN {r.form.crn} · {dayMonth(r.form.givenOn)}
                        {r.form.backPapers.length > 0 && ` · ${r.form.backPapers.length} back ${r.form.backPapers.length === 1 ? "paper" : "papers"}`}
                      </StatusCell>
                    ) : (
                      <StatusCell tone="amber">Not given</StatusCell>
                    )}
                  </Td>
                  {canManage && (
                    <Td>
                      <div className="flex flex-wrap gap-2">
                        <GiveForm termId={term.id} student={{ id: r.studentId, name: r.name, regNo: r.regNo }} form={r.form} courses={courses} today={today} needsBackPaper={isBack} />
                        {r.form && (
                          <ActionForm action={undoExamForm} confirm={`Undo the exam form of ${r.name} (${r.regNo})?`}>
                            <input type="hidden" name="id" value={r.form.id} />
                            <SubmitButton size="sm" variant="danger">
                              Undo
                            </SubmitButton>
                          </ActionForm>
                        )}
                        {isBack && !r.form && (
                          <ActionForm action={removeBackPaperStudent} confirm={`Remove ${r.name} (${r.regNo}) from this term's back-paper list?`}>
                            <input type="hidden" name="termId" value={term.id} />
                            <input type="hidden" name="studentId" value={r.studentId} />
                            <SubmitButton size="sm" variant="secondary">
                              Remove
                            </SubmitButton>
                          </ActionForm>
                        )}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {isBack && canManage && (
        <Card title="Add back-paper student" className="mt-4">
          <AddBackPaperForm termId={term.id} />
        </Card>
      )}
    </>
  );
}
