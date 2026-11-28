import "server-only";
/** Transaction bodies for office exam forms. Plain functions so tests can call them without a request. */
import { and, eq, inArray } from "drizzle-orm";
import type { DbTx } from "@/db/client";
import { classMembership, course, department, examBackPaperStudent, examForm, examFormBackPaper, student, term } from "@/db/schema";
import { CRN_PATTERN, normalizeCrn } from "@/lib/domain/admission";
import { todayIn } from "@/lib/domain/dates";
import { parseRegNo } from "@/lib/domain/regNo";
import { UserError } from "./action";
import { audit } from "./audit";

type Me = { id: number };
type FormFields = { crn: string; givenOn: string; backPaperCourseIds: number[] };

const MAX_BACK_PAPERS = 12;
const CRN_TAKEN = "This CRN is already used by another student this term.";

async function requireTerm(tx: DbTx, termId: number) {
  const [t] = await tx.select({ id: term.id }).from(term).where(eq(term.id, termId));
  if (!t) throw new UserError("Term not found.");
}

/** Where this student stands for the term: in a class, on the back-paper list, or neither. */
async function standing(tx: DbTx, termId: number, studentId: number) {
  const [member] = await tx.select({ id: classMembership.id }).from(classMembership).where(and(eq(classMembership.termId, termId), eq(classMembership.studentId, studentId)));
  const [listed] = await tx.select({ id: examBackPaperStudent.studentId }).from(examBackPaperStudent).where(and(eq(examBackPaperStudent.termId, termId), eq(examBackPaperStudent.studentId, studentId)));
  return { inClass: !!member, onBackList: !!listed };
}

/** Checks the fields shared by give and update; returns the clean CRN and unique course ids. */
async function checkFields(tx: DbTx, input: FormFields, s: { departmentId: number }, backOnly: boolean) {
  const crn = normalizeCrn(input.crn);
  if (!CRN_PATTERN.test(crn)) throw new UserError("CRN must be 6 to 30 letters and digits.", { crn: ["6 to 30 letters and digits"] });
  if (input.givenOn > todayIn()) throw new UserError("The date given cannot be in the future.", { givenOn: ["Cannot be in the future"] });
  const courseIds = [...new Set(input.backPaperCourseIds)];
  if (courseIds.length > MAX_BACK_PAPERS) throw new UserError(`At most ${MAX_BACK_PAPERS} back papers.`, { backPaperCourseIds: ["Too many"] });
  if (backOnly && courseIds.length === 0) throw new UserError("Tick at least one back paper for this student.", { backPaperCourseIds: ["Choose at least one"] });
  if (courseIds.length > 0) {
    const found = await tx.select({ id: course.id }).from(course).where(and(inArray(course.id, courseIds), eq(course.departmentId, s.departmentId)));
    if (found.length !== courseIds.length) throw new UserError("A back paper is not a subject of this student's department.", { backPaperCourseIds: ["Not in this department"] });
  }
  return { crn, courseIds };
}

async function crnTaken(tx: DbTx, termId: number, crn: string, exceptFormId: number | null) {
  const rows = await tx.select({ id: examForm.id }).from(examForm).where(and(eq(examForm.termId, termId), eq(examForm.crn, crn)));
  if (rows.some((r) => r.id !== exceptFormId)) throw new UserError(CRN_TAKEN, { crn: [CRN_TAKEN] });
}

export async function giveExamFormInTx(tx: DbTx, input: FormFields & { termId: number; studentId: number }, me: Me) {
  await requireTerm(tx, input.termId);
  const [s] = await tx.select().from(student).where(eq(student.id, input.studentId));
  if (!s) throw new UserError("Student not found.");
  const { inClass, onBackList } = await standing(tx, input.termId, s.id);
  if (!inClass && !onBackList) throw new UserError("This student isn't on this term's list.");
  const { crn, courseIds } = await checkFields(tx, input, s, !inClass);
  const [had] = await tx.select({ id: examForm.id }).from(examForm).where(and(eq(examForm.termId, input.termId), eq(examForm.studentId, s.id)));
  if (had) throw new UserError("This student already has an exam form this term.");
  await crnTaken(tx, input.termId, crn, null); // the unique constraint is the backstop

  const [row] = await tx.insert(examForm).values({ termId: input.termId, studentId: s.id, crn, givenOn: input.givenOn, recordedBy: me.id }).returning();
  if (courseIds.length) await tx.insert(examFormBackPaper).values(courseIds.map((courseId) => ({ examFormId: row.id, courseId })));
  await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "exam_form", entityId: row.id, after: { ...row, backPaperCourseIds: courseIds } });
  return { message: `Exam form recorded for ${s.regNo} ${s.name}.` };
}

export async function updateExamFormInTx(tx: DbTx, input: FormFields & { id: number }, me: Me) {
  const [before] = await tx.select().from(examForm).where(eq(examForm.id, input.id));
  if (!before) throw new UserError("This exam form was already removed.");
  const [s] = await tx.select().from(student).where(eq(student.id, before.studentId));
  const { inClass } = await standing(tx, before.termId, before.studentId);
  const { crn, courseIds } = await checkFields(tx, input, s, !inClass);
  await crnTaken(tx, before.termId, crn, before.id);

  const oldCourses = await tx.select({ courseId: examFormBackPaper.courseId }).from(examFormBackPaper).where(eq(examFormBackPaper.examFormId, before.id));
  const [after] = await tx.update(examForm).set({ crn, givenOn: input.givenOn, updatedAt: new Date() }).where(eq(examForm.id, before.id)).returning();
  await tx.delete(examFormBackPaper).where(eq(examFormBackPaper.examFormId, before.id));
  if (courseIds.length) await tx.insert(examFormBackPaper).values(courseIds.map((courseId) => ({ examFormId: before.id, courseId })));
  await audit(tx, {
    actorStaffId: me.id,
    action: "UPDATE",
    entity: "exam_form",
    entityId: before.id,
    before: { ...before, backPaperCourseIds: oldCourses.map((c) => c.courseId) },
    after: { ...after, backPaperCourseIds: courseIds },
  });
  return { message: "Saved." };
}

export async function undoExamFormInTx(tx: DbTx, input: { id: number }, me: Me) {
  const [before] = await tx.select().from(examForm).where(eq(examForm.id, input.id));
  if (!before) throw new UserError("Already removed.");
  const papers = await tx.select({ courseId: examFormBackPaper.courseId }).from(examFormBackPaper).where(eq(examFormBackPaper.examFormId, before.id));
  await tx.delete(examForm).where(eq(examForm.id, before.id)); // back papers go with it (cascade)
  await audit(tx, { actorStaffId: me.id, action: "DELETE", entity: "exam_form", entityId: before.id, before: { ...before, backPaperCourseIds: papers.map((p) => p.courseId) } });
  return { message: "Exam form taken back." };
}

export async function addBackPaperStudentInTx(tx: DbTx, input: { termId: number; regNo: string; name: string | null }, me: Me) {
  await requireTerm(tx, input.termId);
  const reg = parseRegNo(input.regNo);
  if (!reg.ok) throw new UserError(reg.error, { regNo: [reg.error] });
  const regNo = input.regNo.replace(/\s+/g, "").toUpperCase();
  let [s] = await tx.select().from(student).where(eq(student.regNo, regNo));

  if (s) {
    if (s.status === "DROPPED") throw new UserError("This student has dropped out.", { regNo: ["Dropped student"] });
    const { inClass, onBackList } = await standing(tx, input.termId, s.id);
    if (inClass) throw new UserError("This student is in a class this term; tick their form in that class instead.", { regNo: ["In a class this term"] });
    if (onBackList) throw new UserError("This student is already on the back-paper list.", { regNo: ["Already listed"] });
  } else {
    if (!input.name) throw new UserError("This register number is new. Type the student's name.", { name: ["Required for a new student"] });
    const [dept] = await tx.select().from(department).where(eq(department.code, reg.value.departmentCode));
    if (!dept) throw new UserError(`Unknown department code ${reg.value.departmentCode}`, { regNo: ["Unknown department code"] });
    [s] = await tx.insert(student).values({ regNo, name: input.name, departmentId: dept.id, admissionYear: reg.value.admissionYear, status: "ALUMNI" }).returning();
    await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "student", entityId: s.id, after: s });
  }

  const [row] = await tx.insert(examBackPaperStudent).values({ termId: input.termId, studentId: s.id, addedBy: me.id }).returning();
  await audit(tx, { actorStaffId: me.id, action: "CREATE", entity: "exam_back_paper_student", entityId: `${row.termId}-${row.studentId}`, after: row });
  return { message: `Added ${s.regNo} ${s.name} to the back-paper list.` };
}

export async function removeBackPaperStudentInTx(tx: DbTx, input: { termId: number; studentId: number }, me: Me) {
  const [form] = await tx.select({ id: examForm.id }).from(examForm).where(and(eq(examForm.termId, input.termId), eq(examForm.studentId, input.studentId)));
  if (form) throw new UserError("This student has an exam form this term. Take the form back first.");
  const [row] = await tx.delete(examBackPaperStudent).where(and(eq(examBackPaperStudent.termId, input.termId), eq(examBackPaperStudent.studentId, input.studentId))).returning();
  if (!row) throw new UserError("Already removed.");
  await audit(tx, { actorStaffId: me.id, action: "DELETE", entity: "exam_back_paper_student", entityId: `${row.termId}-${row.studentId}`, before: row });
  return { message: "Removed from the back-paper list." };
}
