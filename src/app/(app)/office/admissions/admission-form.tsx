"use client";

import { useState } from "react";
import { ActionForm, Field, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { CATEGORIES, CATEGORY_LABEL, DOC_LABEL, ENTRY_ROUTES, ENTRY_ROUTE_LABEL, ageOn, isLateral, neededDocuments, type Category, type DocKey, type DocStatus, type EntryRoute } from "@/lib/domain/admission";
import { parseRegNo } from "@/lib/domain/regNo";
import { admitStudent, fillAdmission, updateAdmission } from "./actions";

const check = "flex items-center gap-2 text-sm text-slate-700";

/** Route, category, the documents that route needs, and the fee. Shared by "admit" and "fill in". */
type Saved = { entryRoute: EntryRoute; category: Category; feePaid: boolean } & Record<DocKey, DocStatus | null>;

function DetailFields({ lateral, saved }: { lateral?: boolean; saved?: Saved }) {
  const routes = lateral === undefined ? ENTRY_ROUTES : ENTRY_ROUTES.filter((r) => isLateral(r) === lateral);
  const [route, setRoute] = useState<EntryRoute>(saved?.entryRoute ?? routes[0]);
  const [category, setCategory] = useState<Category>(saved?.category ?? "GM");
  return (
    <>
      <Field label="How they joined" name="entryRoute">
        <Select id="entryRoute" name="entryRoute" value={route} onChange={(e) => setRoute(e.target.value as EntryRoute)}>
          {routes.map((r) => (
            <option key={r} value={r}>
              {ENTRY_ROUTE_LABEL[r]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Category" name="category">
        <Select id="category" name="category" value={category} onChange={(e) => setCategory(e.target.value as Category)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </Select>
      </Field>
      <fieldset className="space-y-2 sm:col-span-2">
        <legend className="mb-1 text-sm font-medium text-slate-700">Documents given to the office</legend>
        {neededDocuments(route, category).map((k) => (
          <label key={k} className={check}>
            <input type="checkbox" name={k} defaultChecked={saved?.[k] === "GIVEN"} className="size-4" /> {DOC_LABEL[k]}
          </label>
        ))}
        <label className={check}>
          <input type="checkbox" name="feePaid" defaultChecked={saved?.feePaid} className="size-4" /> College fee paid
        </label>
      </fieldset>
    </>
  );
}

/** Admit a new student: register number, details, documents and (optionally) a parent number. */
export function AdmissionForm({ departments, today }: { departments: { code: string; name: string }[]; today: string }) {
  const [regNo, setRegNo] = useState("");
  const [dob, setDob] = useState("");
  const [round, setRound] = useState(0); // new key each success, so the route/category choice resets with the form
  const reg = regNo.trim() ? parseRegNo(regNo) : null;
  const deptName = reg?.ok ? departments.find((d) => d.code === reg.value.departmentCode)?.name : undefined;
  const age = dob && dob <= today ? ageOn(dob, today) : null;
  return (
    <ActionForm
      action={admitStudent}
      resetOnSuccess
      onSuccess={() => {
        setRegNo("");
        setDob("");
        setRound((n) => n + 1);
      }}
      className="space-y-6"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Register number" name="regNo" hint={reg?.ok ? (deptName ? `${deptName}, admitted ${reg.value.admissionYear}` : `Unknown department code ${reg.value.departmentCode}`) : reg ? reg.error : "Example: 204CS25012"}>
          <Input id="regNo" name="regNo" value={regNo} onChange={(e) => setRegNo(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Name" name="name">
          <Input id="name" name="name" autoComplete="off" />
        </Field>
        <Field label="Gender" name="gender">
          <Select id="gender" name="gender" defaultValue="">
            <option value="">—</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
        <Field label="Date of birth" name="dateOfBirth" hint={age !== null ? `Age ${age}` : undefined}>
          <Input id="dateOfBirth" name="dateOfBirth" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
        </Field>
        <Field label="Batch" name="batch">
          <Select id="batch" name="batch" defaultValue="B1">
            <option value="B1">B1</option>
            <option value="B2">B2</option>
          </Select>
        </Field>
        <DetailFields key={round} />
      </div>

      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium text-slate-700">Parent number (optional)</legend>
        <Field label="Relation" name="contactRelation">
          <Select id="contactRelation" name="contactRelation" defaultValue="">
            <option value="">—</option>
            <option value="FATHER">Father</option>
            <option value="MOTHER">Mother</option>
            <option value="GUARDIAN">Guardian</option>
            <option value="OTHER">Other</option>
          </Select>
        </Field>
        <Field label="Mobile number" name="contactPhone">
          <Input id="contactPhone" name="contactPhone" type="tel" inputMode="tel" placeholder="98450 12345" />
        </Field>
        <Field label="Name (optional)" name="contactName">
          <Input id="contactName" name="contactName" />
        </Field>
        <label className={`${check} sm:self-end sm:pb-2`}>
          <input type="checkbox" name="consent" className="size-4" /> Consent to receive updates
        </label>
        <Field label="How consent was given" name="consentMethod" className="sm:col-span-2">
          <Input id="consentMethod" name="consentMethod" placeholder="Signed admission form" />
        </Field>
      </fieldset>
      <SubmitButton>Admit student</SubmitButton>
    </ActionForm>
  );
}

/** For a student who has no admission details yet (joined before the office screens). */
export function FillAdmissionForm({ studentId, lateral }: { studentId: number; lateral: boolean }) {
  return (
    <ActionForm action={fillAdmission} className="space-y-3">
      <input type="hidden" name="studentId" value={studentId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <DetailFields lateral={lateral} />
      </div>
      <SubmitButton size="sm">Save admission details</SubmitButton>
    </ActionForm>
  );
}

/** Change route, category, documents or fee of a saved admission. */
export function EditAdmissionForm({ studentId, lateral, saved }: { studentId: number; lateral: boolean; saved: Saved }) {
  return (
    <ActionForm action={updateAdmission} className="mt-4 space-y-3 border-t border-slate-200 pt-4">
      <input type="hidden" name="studentId" value={studentId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <DetailFields lateral={lateral} saved={saved} />
      </div>
      <SubmitButton size="sm">Save changes</SubmitButton>
    </ActionForm>
  );
}
