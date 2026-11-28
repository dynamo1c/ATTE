"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db/client";
import { ageOn, type DocKey } from "@/lib/domain/admission";
import { todayIn } from "@/lib/domain/dates";
import { normalizeIndianMobile } from "@/lib/domain/phone";
import { canManageOffice } from "@/lib/auth/permissions";
import { checkbox, date, int, oneOf, optionalText, text } from "@/lib/forms";
import { formAction } from "@/server/action";
import { ensure } from "@/server/current";
import { admitInTx, fillAdmissionInTx, setAdmissionItemInTx, undoAdmissionInTx, updateAdmissionInTx } from "@/server/office-admit";
import { getCurrentTerm } from "@/server/queries";

const DOC_KEYS: DocKey[] = ["sslcCard", "tc", "medical", "casteCert", "qualifyingCard"];

// Each document is a "given" checkbox; documents the route/category does not need are ignored later.
const detailFields = {
  entryRoute: oneOf(["SSLC", "CBSE", "ICSE", "PUC", "ITI"], "Entry route"),
  category: oneOf(["GM", "SC", "ST", "CAT1", "2A", "2B", "3A", "3B"], "Category"),
  sslcCard: checkbox(),
  tc: checkbox(),
  medical: checkbox(),
  casteCert: checkbox(),
  qualifyingCard: checkbox(),
  feePaid: checkbox(),
};

type DocFlags = Record<DocKey, boolean>;
const givenOf = (v: DocFlags) => Object.fromEntries(DOC_KEYS.map((k) => [k, v[k]])) as Record<DocKey, boolean>;

const detailSchema = z.object(detailFields).transform(({ entryRoute, category, feePaid, ...docs }) => ({ entryRoute, category, feePaid, given: givenOf(docs) }));

const admitSchema = z
  .object({
    regNo: text("Register number", 20),
    name: text("Name", 120),
    gender: z.enum(["", "MALE", "FEMALE", "OTHER"]).transform((v) => (v === "" ? null : v)),
    dateOfBirth: date("Date of birth").superRefine((v, ctx) => {
      const today = todayIn();
      if (v > today) ctx.addIssue({ code: "custom", message: "Date of birth cannot be in the future" });
      else if (ageOn(v, today) < 13 || ageOn(v, today) > 40) ctx.addIssue({ code: "custom", message: "Age must be between 13 and 40" });
    }),
    batch: z.enum(["B1", "B2"]).default("B1"),
    ...detailFields,
    // Parent contact is optional: left empty means none is added.
    contactRelation: z.enum(["", "FATHER", "MOTHER", "GUARDIAN", "OTHER"]).default(""),
    contactPhone: z.string().trim().default(""),
    contactName: optionalText(120),
    consent: checkbox(),
    consentMethod: optionalText(120),
  })
  .transform(({ regNo, name, gender, dateOfBirth, batch, entryRoute, category, feePaid, contactRelation, contactPhone, contactName, consent, consentMethod, ...rest }, ctx) => {
    let contact = null;
    if (contactPhone || contactRelation) {
      const phone = normalizeIndianMobile(contactPhone);
      if (!contactRelation) ctx.addIssue({ code: "custom", path: ["contactRelation"], message: "Choose a relation" });
      else if (!phone.ok) ctx.addIssue({ code: "custom", path: ["contactPhone"], message: phone.error });
      else contact = { relation: contactRelation, phone: phone.value, name: contactName, consent, consentMethod };
    }
    return { regNo, name, gender, dateOfBirth, batch, entryRoute, category, feePaid, given: givenOf(rest), contact };
  });

const WHO = "Only the office or admin can change admissions.";

export const admitStudent = formAction(admitSchema, async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const term = await getCurrentTerm();
  const r = await getDb().transaction((tx) => admitInTx(tx, { ...input, termId: term?.id ?? null }, me));
  revalidatePath("/office/admissions");
  return { ok: true, message: r.message };
});

export const fillAdmission = formAction(z.object({ studentId: int("Student") }).and(detailSchema), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => fillAdmissionInTx(tx, input, me));
  revalidatePath("/office/admissions");
  revalidatePath(`/students/${input.studentId}`);
  return { ok: true, message: r.message };
});

export const updateAdmission = formAction(z.object({ studentId: int("Student") }).and(detailSchema), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => updateAdmissionInTx(tx, input, me));
  revalidatePath("/office/admissions");
  revalidatePath(`/students/${input.studentId}`);
  return { ok: true, message: r.message };
});

// One tap on one document or the fee: changes only that item.
export const setAdmissionItem = formAction(z.object({ studentId: int("Student"), field: z.enum([...DOC_KEYS, "feePaid"]), given: checkbox() }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => setAdmissionItemInTx(tx, input, me));
  revalidatePath("/office/admissions");
  revalidatePath(`/students/${input.studentId}`);
  return { ok: true, message: r.message };
});

export const undoAdmission = formAction(z.object({ studentId: int("Student") }), async (input, { me }) => {
  ensure(canManageOffice(me.actor), WHO);
  const r = await getDb().transaction((tx) => undoAdmissionInTx(tx, input, me));
  revalidatePath("/office/admissions");
  revalidatePath(`/students/${input.studentId}`);
  return { ok: true, message: r.message };
});
