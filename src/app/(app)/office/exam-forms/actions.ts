"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { canManageOffice } from "@/lib/auth/permissions";
import { date, int, optionalText, text } from "@/lib/forms";
import { formAction } from "@/server/action";
import { ensure } from "@/server/current";
import { addBackPaperStudentInTx, giveExamFormInTx, removeBackPaperStudentInTx, undoExamFormInTx, updateExamFormInTx } from "@/server/office-exam";

const WHO = "Only the office or admin can change exam forms.";

// Ticked back-paper subjects arrive as repeated "backPaperCourseIds" fields (none, one or many).
const courseIds = z.preprocess((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]), z.array(z.coerce.number().int().positive()).max(12, "At most 12 back papers"));

// The CRN is checked after trimming and upper-casing, inside the transaction.
const formFields = { crn: text("CRN", 60), givenOn: date("Date given"), backPaperCourseIds: courseIds };

export const giveExamForm = formAction(z.object({ termId: int("Term"), studentId: int("Student"), ...formFields }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => giveExamFormInTx(tx, input, me));
  revalidatePath("/office/exam-forms");
  return { ok: true, message: r.message };
});

export const updateExamForm = formAction(z.object({ id: int("Exam form"), ...formFields }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => updateExamFormInTx(tx, input, me));
  revalidatePath("/office/exam-forms");
  return { ok: true, message: r.message };
});

export const undoExamForm = formAction(z.object({ id: int("Exam form") }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => undoExamFormInTx(tx, input, me));
  revalidatePath("/office/exam-forms");
  return { ok: true, message: r.message };
});

export const addBackPaperStudent = formAction(z.object({ termId: int("Term"), regNo: text("Register number", 20), name: optionalText(120) }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => addBackPaperStudentInTx(tx, input, me));
  revalidatePath("/office/exam-forms");
  return { ok: true, message: r.message };
});

export const removeBackPaperStudent = formAction(z.object({ termId: int("Term"), studentId: int("Student") }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => removeBackPaperStudentInTx(tx, input, me));
  revalidatePath("/office/exam-forms");
  return { ok: true, message: r.message };
});
