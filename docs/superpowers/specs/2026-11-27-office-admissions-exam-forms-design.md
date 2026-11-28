# Office: admissions and exam forms — design

Status: approved by the owner (2026-11-27).

## Why

The college office handles admissions and collects exam forms on paper. Today the app only gets students
through the admin's spreadsheet import, and nothing tracks which papers a student still owes or who has
handed in the exam form. The office needs one place to:

1. enter a new student on admission day, which also opens the student app for them, and see what each
   student still has to hand in (documents, college fee);
2. tick off exam forms as they come in, with the K2 challan number (CRN), so it is clear who has given and
   who hasn't.

No files are uploaded. It is record keeping only.

## Goals

- Office staff admit a student in one form, on the day, with the register number they already have.
- At a glance: which students still owe a document or the college fee; which students have not handed in
  this term's exam form.
- Rules held by the database, not only the screen (CRN unique, one form per student per term, document
  rules per category / entry route).
- Every change audited (who, when, before / after).

## Non-goals

- Fee amounts, receipts, instalments. College fee is paid / not paid; the exam form is given / not given.
- Uploading document scans.
- Dropped-out students rewriting exams: the office handles them on paper.
- Working out who failed: the app has no pass rules yet (PLAN.md §8 "later"), so back papers are entered by
  the office.
- Messages to parents about any of this.

## Anti-goals (failure even if it "works")

- The 126 already-imported CS students showing as "documents pending" on day one.
- A typo silently giving one student another student's CRN.
- An admission that half-saves (student created but no class, or no admission record).

## Approaches considered

- **A. Columns on `student`.** Least code, but every existing student would read "documents pending".
- **B. Separate `admission` record + `exam_form` table.** Chosen by the owner. Students admitted before the
  app have no admission row, so no false pending; exam forms are their own table with DB constraints.
- **C. General checklist builder.** Flexible, far more code and failure modes; the owner asked for two exact
  things.

## What the owner decided

- The register number is known on admission day (same format, e.g. `204CS26012`).
- Date of birth is stored, the age is shown from it.
- Entry routes: SSLC, CBSE, ICSE (join Sem 1); lateral entry from 12th (PUC) or ITI (join Sem 3).
- Documents: SSLC marks card, school TC, medical certificate, caste certificate; lateral students also hand
  in their 12th / ITI marks card.
- Caste certificate is needed for every category except General.
- College fee: paid / not paid.
- Exam forms: one challan, one CRN per student per exam. Back papers are paid in the same challan, so they
  go on the same row (no separate CRN).
- Exams happen once per term, back papers in the same exam, so "the exam" is the term.
- A student who finished Sem 6 and still has a back paper must show on the exam-form list as back paper.
- Current students' admission details will be provided later; the system must then hold up properly.

## Design

### Data

**`admission`** — one row per student admitted through the office (or whose details were filled in later).
- `student_id` (PK and FK to `student`)
- `entry_route` enum `SSLC | CBSE | ICSE | PUC | ITI`
- `category` enum `GM | SC | ST | CAT1 | 2A | 2B | 3A | 3B` (Karnataka reservation categories)
- document status columns, each enum `GIVEN | PENDING` or null when not needed:
  `sslc_card` (not null), `tc` (not null), `medical` (not null), `caste_cert`, `qualifying_card` (12th / ITI)
- `fee_paid` boolean not null default false
- `created_by`, `created_at`, `updated_at`
- Checks: `caste_cert` is null exactly when `category = 'GM'`; `qualifying_card` is null exactly when
  `entry_route IN ('SSLC','CBSE','ICSE')`.
- `student.lateral_entry` is set from the entry route in the same transaction (PUC / ITI = lateral).

**`exam_form`** — one handed-in exam form.
- `id`, `term_id` FK, `student_id` FK, `crn` text, `given_on` date, `recorded_by`, `created_at`, `updated_at`
- `UNIQUE (term_id, student_id)`, `UNIQUE (term_id, crn)`
- Check `crn ~ '^[A-Z0-9]{6,30}$'` (stored in capitals, spaces removed before saving). The real Khajane-II
  format is not confirmed; tighten the check once a real challan is seen.

**`exam_form_back_paper`** — `(exam_form_id, course_id)` primary key, FK to `course`. The subjects being
rewritten.

**`exam_back_paper_student`** — `(term_id, student_id)`: students not in a class this term who are on the
list for back papers (e.g. finished Sem 6). Added by the office by register number.

Each new constraint gets a friendly message in `CONSTRAINT_MESSAGES`.

### Permissions (pure rules in `permissions.ts`, tested)

- `canManageAdmissions`, `canManageExamForms`: office and admin.
- View: principal (whole college) and HOD (own departments), read-only. *(builder's call — see below)*

### Screens — new "Office" nav item (office, admin; view for principal / HOD)

**Office → Admissions**
- Browse by department → admission year; list shows reg no, name, entry route, each document, fee.
  "Pending only" switch. Counts on top ("CS 2026: 12 of 60 complete").
- **New admission** form: reg no, name, gender, date of birth (age shown), entry route, category, parent
  phone (optional, same fields as today's contact form), documents (given / pending), fee paid.
  - Department and admission year come from the reg no (`204` + dept code + `YY`); shown back for a check;
    refused if the dept code is unknown or the reg no already exists.
  - Saves, in one transaction: `student`, `admission`, class membership in the department's Sem 1 class
    (Sem 3 for PUC / ITI) of the current term from today, optional contact, audit. Refused with a clear
    message if that class doesn't exist this term.
  - The student app works at once with the college's first password (existing sign-in).
- **Fill in admission details** for a student who already exists without an admission row (how current
  students' details get in, one by one; spreadsheet import is a later step).
- Row detail: tick a document or the fee in one tap; edit the rest.
- **Undo admission** (a wrong reg no): only while the student has no attendance, marks, leave or exam form;
  deletes the student, membership, contact and admission, audited. Otherwise refused. *(builder's call)*

**Office → Exam forms**
- Term picker (default current term) → department → semester. Every ACTIVE / DETAINED student in that
  term's classes, plus a "Back papers only" group per department.
- Counts on top ("CS Sem 3: 38 / 42 given"); "Not given only" switch.
- **Tick given** opens an in-page box: CRN (required), date given (default today, not in the future),
  back-paper subjects (optional pick from the student's department's courses).
- Row shows `Given · CRN … · date · N back papers`. Edit and Undo (deletes the form, audited).
- **Add back-paper student** by reg no: the student must exist and not be in a class this term and not be
  DROPPED; at least one back paper is required when their form is ticked.

### Where the code goes (house conventions)

- Pure rules: `src/lib/domain/admission.ts` (reg no → dept / year, which documents apply, pending check,
  CRN normalising), with tests.
- Server data loaders in `src/server/office-data.ts`; actions in `src/app/(app)/office/…/actions.ts` via
  `formAction` + `ensure(can…)` + `audit(tx, …)`.
- Schema in `src/db/schema.ts`, `npm run db:generate`; DB tests for every constraint.
- Seed: a few demo admissions and exam forms (demo DB only).

## Left to the builder (marked calls)

- HOD / principal read-only view.
- Undo admission rules above.
- B1 / B2 batch of a newly admitted student: same default as the student import.
- Exact layout, following the existing browse-first style.

## Owner's answer (2026-11-27)

- Approved. A back-paper student who isn't in the database yet (finished Sem 6 before the app) can be added
  by the office from **Add back-paper student**: reg no + name (department and year from the reg no), saved
  with status ALUMNI, no class, no admission row. Audited. Alumni can't sign in to the student portal.
