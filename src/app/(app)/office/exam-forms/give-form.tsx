"use client";

import { useState } from "react";
import { ActionForm, Field, SubmitButton } from "@/components/action-form";
import { buttonClass, Input } from "@/components/ui";
import { addBackPaperStudent, giveExamForm, updateExamForm } from "./actions";

type Course = { id: number; semester: number; code: string; shortName: string };
type Form = { id: number; crn: string; givenOn: string; backPapers: { courseId: number }[] };

/** "Tick given" (or "Edit" when a form exists): an in-page dialog with CRN, date and back papers. */
export function GiveForm({
  termId,
  student,
  form,
  courses,
  today,
  needsBackPaper,
}: {
  termId: number;
  student: { id: number; name: string; regNo: string };
  form: Form | null;
  courses: Course[];
  today: string;
  needsBackPaper: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ticked = new Set(form?.backPapers.map((b) => b.courseId));
  const semesters = [...new Set(courses.map((c) => c.semester))];
  return (
    <>
      <button type="button" className={buttonClass(form ? "secondary" : "primary", "sm")} onClick={() => setOpen(true)}>
        {form ? "Edit" : "Tick given"}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
          <div role="dialog" aria-label={`Exam form of ${student.name}`} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-lg bg-white p-4 shadow-xl sm:rounded-lg">
            <h2 className="text-base font-semibold text-slate-900">{form ? "Edit exam form" : "Exam form given"}</h2>
            <p className="mb-3 text-sm text-slate-600">
              {student.name} · <span className="font-mono">{student.regNo}</span>
            </p>
            <ActionForm action={form ? updateExamForm : giveExamForm} onSuccess={() => setOpen(false)} className="space-y-3">
              {form ? <input type="hidden" name="id" value={form.id} /> : <><input type="hidden" name="termId" value={termId} /><input type="hidden" name="studentId" value={student.id} /></>}
              <Field label="CRN" name="crn">
                <Input id="crn" name="crn" defaultValue={form?.crn} autoComplete="off" autoFocus />
              </Field>
              <Field label="Date given" name="givenOn">
                <Input id="givenOn" name="givenOn" type="date" defaultValue={form?.givenOn ?? today} max={today} />
              </Field>
              <Field label="Back papers" name="backPaperCourseIds" htmlFor="backPapers" hint={needsBackPaper ? "Tick at least one back paper." : "Tick the subjects this student writes as back papers, if any."}>
                <div id="backPapers" className="max-h-56 space-y-2 overflow-y-auto rounded-md border border-slate-300 p-2">
                  {courses.length === 0 && <p className="text-sm text-slate-600">No subjects in this department.</p>}
                  {semesters.map((sem) => (
                    <fieldset key={sem}>
                      <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sem {sem}</legend>
                      {courses
                        .filter((c) => c.semester === sem)
                        .map((c) => (
                          <label key={c.id} className="flex min-h-9 items-center gap-2 text-sm text-slate-700">
                            <input type="checkbox" name="backPaperCourseIds" value={c.id} aria-label={`${c.code} ${c.shortName}`} defaultChecked={ticked.has(c.id)} className="size-4" />
                            <span className="font-mono text-xs">{c.code}</span> {c.shortName}
                          </label>
                        ))}
                    </fieldset>
                  ))}
                </div>
              </Field>
              <div className="flex gap-2">
                <SubmitButton>Save</SubmitButton>
                <button type="button" className={buttonClass("secondary")} onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
            </ActionForm>
          </div>
        </div>
      )}
    </>
  );
}

/** Add a student (often an old pass-out) to this term's back-paper list. */
export function AddBackPaperForm({ termId }: { termId: number }) {
  // The name box appears only after the server says this register number is new.
  const [needName, setNeedName] = useState(false);
  const add: typeof addBackPaperStudent = async (prev, fd) => {
    const r = await addBackPaperStudent(prev, fd);
    setNeedName(!r?.ok && !!r?.fieldErrors?.name);
    return r;
  };
  return (
    <ActionForm action={add} resetOnSuccess className="space-y-3">
      <input type="hidden" name="termId" value={termId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Register number" name="regNo">
          <Input id="regNo" name="regNo" autoComplete="off" />
        </Field>
        {needName && (
          <Field label="Name" name="name" hint="New register number: type the student's name.">
            <Input id="name" name="name" autoComplete="off" autoFocus />
          </Field>
        )}
      </div>
      <SubmitButton size="sm">Add back-paper student</SubmitButton>
    </ActionForm>
  );
}
