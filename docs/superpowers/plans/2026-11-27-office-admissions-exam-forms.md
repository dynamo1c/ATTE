# Office: Admissions and Exam Forms Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An "Office" tab where office staff admit new students (documents, category, fee) and tick off each term's exam forms with the K2 challan CRN.

**Architecture:** New tables `admission`, `exam_form`, `exam_form_back_paper`, `exam_back_paper_student`. Pure rules in `src/lib/domain/admission.ts`, permissions in `permissions.ts`, loaders in `src/server/office-data.ts`, Server Actions under `src/app/(app)/office/`. Every write uses `formAction` + `ensure(can…)` + `audit(tx, …)` in one transaction.

**Tech Stack:** Next 16 App Router, React 19, Drizzle 0.45, Postgres 17, Zod 4, Vitest, Tailwind.

**Spec:** `docs/superpowers/specs/2026-11-27-office-admissions-exam-forms-design.md`

## Global Constraints

- Read CLAUDE.md and AGENTS.md first; read `node_modules/next/dist/docs/` before using a Next API.
- **Never commit.** The owner commits only when asked. Where a task ends, stop at "checks pass".
- Never touch `THE information/` or the `mei_real` database. DB tests run on the demo DB (`npm run db:up`).
- Schema: edit `src/db/schema.ts`, then `npm run db:generate`; never edit an applied migration (latest applied is 0015).
- Every new constraint gets a line in `CONSTRAINT_MESSAGES` (`src/server/action.ts`).
- Server files start with `import "server-only"`. Dates are `YYYY-MM-DD` strings in college time (`todayIn()`).
- Confirm prompts use `ActionForm`'s in-page confirm (no `window.confirm`).
- UI follows the existing browse-first style (click down department → semester), no filter bars, no UI library.
- Plain words on screen: "Given", "Pending", "Not needed", "Back papers".
- Finish with `npx tsc --noEmit`, `npm run lint`, `npx vitest run`, and a browser check at desktop and phone width.

## Review Focus

1. Same CRN typed for two students, differing only in case/spaces: normalised before save, refused with "This CRN is already used by another student this term." (Task 3 DB test, Task 6 action check).
2. New admission while the current term has no Sem 1 (or Sem 3 for lateral) class of that department, e.g. even term: refused with a clear message, nothing saved (Task 4).
3. Double tap on "Save admission": second submit hits `student_reg_no_unique`, friendly message, no half-saved student (Task 4 — the whole admission is one transaction).
4. Category changed GM ↔ other after admission: the action sets / clears `caste_cert` so the DB check holds; switching between regular and lateral routes after admission is refused ("Undo the admission and admit again") because the class would be wrong (Task 1 rule, Task 4 action).
5. Student who left their class mid-term (`left_on` set): not listed unless they already have a form this term (Task 6 loader).

---

### Task 1: Admission rules (pure)

**Files:**
- Create: `src/lib/domain/admission.ts`
- Test: `src/lib/domain/admission.test.ts`

**Interfaces:**
- Produces:
  - `type EntryRoute = "SSLC" | "CBSE" | "ICSE" | "PUC" | "ITI"`; `ENTRY_ROUTES: readonly EntryRoute[]`; `ENTRY_ROUTE_LABEL: Record<EntryRoute,string>` (`PUC` → "Lateral – 12th / PUC", `ITI` → "Lateral – ITI").
  - `isLateral(r: EntryRoute): boolean`; `joiningSemester(r: EntryRoute): 1 | 3`.
  - `type Category = "GM" | "SC" | "ST" | "CAT1" | "2A" | "2B" | "3A" | "3B"`; `CATEGORIES`, `CATEGORY_LABEL` (`GM` → "General", `CAT1` → "Category 1").
  - `type DocStatus = "GIVEN" | "PENDING"`; `type DocKey = "sslcCard" | "tc" | "medical" | "casteCert" | "qualifyingCard"`; `DOC_LABEL: Record<DocKey,string>` ("SSLC marks card", "School TC", "Medical certificate", "Caste certificate", "12th / ITI marks card").
  - `neededDocuments(route: EntryRoute, category: Category): DocKey[]` — always sslcCard, tc, medical; casteCert unless GM; qualifyingCard when lateral.
  - `pendingItems(a: { route: EntryRoute; category: Category; feePaid: boolean } & Partial<Record<DocKey, DocStatus | null>>): string[]` — labels of needed docs not GIVEN, then "College fee" if unpaid.
  - `canChangeRoute(from: EntryRoute, to: EntryRoute): boolean` — false when `isLateral` differs.
  - `ageOn(dob: string, today: string): number` (whole years).
  - `normalizeCrn(raw: string): string` (remove all whitespace, upper-case); `CRN_PATTERN = /^[A-Z0-9]{6,30}$/`.

- [ ] **Step 1: Write the failing tests** in `admission.test.ts`:
  - `neededDocuments("SSLC","GM")` → `["sslcCard","tc","medical"]`; `("ITI","SC")` → `["sslcCard","tc","medical","casteCert","qualifyingCard"]`.
  - `pendingItems({route:"CBSE",category:"2A",feePaid:false,sslcCard:"GIVEN",tc:"GIVEN",medical:"PENDING",casteCert:"GIVEN"})` → `["Medical certificate","College fee"]`; everything given + paid → `[]`; GM ignores a stray `casteCert:"PENDING"`.
  - `joiningSemester("PUC")` → 3, `("ICSE")` → 1; `canChangeRoute("SSLC","CBSE")` true, `("SSLC","ITI")` false.
  - `ageOn("2010-11-28","2026-11-27")` → 15; `ageOn("2010-11-27","2026-11-27")` → 16; leap day `ageOn("2008-02-29","2026-02-28")` → 17.
  - `normalizeCrn(" cr1126 0020 20012345 ")` → `"CR1126002020012345"`, which matches `CRN_PATTERN`; `"CR-11"` does not.
- [ ] **Step 2:** `npx vitest run src/lib/domain/admission.test.ts` — FAIL (module missing).
- [ ] **Step 3:** Implement `admission.ts` with the exports above.
- [ ] **Step 4:** Same command — PASS.

### Task 2: Permissions and nav

**Files:**
- Modify: `src/lib/auth/permissions.ts` (header comment, new functions, `navFor`, `bottomNavFor` office preference)
- Test: `src/lib/auth/permissions.test.ts`

**Interfaces:**
- Produces:
  - `canManageOffice(a: Actor): boolean` — office or admin (admissions and exam forms writes).
  - `canViewOffice(a: Actor, departmentId: number): boolean` — `seesWholeCollege(a)` or HOD of that department.
  - `officeDepartmentScope(a: Actor): number[] | "ALL"` — "ALL" for whole-college roles, else HOD department ids.
  - `navFor` adds `{ href: "/office", label: "Office", group: "College" }` when `seesWholeCollege(a) || hodDepartmentIds(a).length > 0`. Office's bottom nav prefers `["/office", "/students", "/updates"]`.

- [ ] **Step 1: Failing tests:** office and admin `canManageOffice` true; principal, HOD, faculty false. `canViewOffice`: principal any dept true; HOD own dept true, other dept false; faculty false. `navFor(office)` contains `/office`; `navFor(faculty)` doesn't.
- [ ] **Step 2:** `npx vitest run src/lib/auth/permissions.test.ts` — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS.

### Task 3: Schema, migration, DB constraints

**Files:**
- Modify: `src/db/schema.ts`, `src/server/action.ts` (`CONSTRAINT_MESSAGES`)
- Create: `drizzle/0016_*.sql` (generated) — rename to `0016_office.sql` with matching journal tag, as done for 0014/0015
- Test: `tests/db/constraints.test.ts`

**Interfaces:**
- Produces (Drizzle exports): `entryRoute` enum, `category` enum (`"reservation_category"`), `docStatus` enum, `admission`, `examForm`, `examFormBackPaper`, `examBackPaperStudent`.

Tables (column names snake_case in SQL):
- `admission`: `studentId` PK → `student.id`; `entryRoute` notNull; `category` notNull; `sslcCard`, `tc`, `medical` docStatus notNull default PENDING; `casteCert`, `qualifyingCard` docStatus nullable; `feePaid` boolean notNull default false; `createdBy` → staff notNull; `createdAt`; `updatedAt` timestamptz notNull default now.
  - check `admission_caste_cert`: `(category = 'GM') = (caste_cert IS NULL)`
  - check `admission_qualifying_card`: `(entry_route IN ('PUC','ITI')) = (qualifying_card IS NOT NULL)`
- `exam_form`: `id`; `termId` → term notNull; `studentId` → student notNull; `crn` text notNull; `givenOn` date notNull; `recordedBy` → staff notNull; `createdAt`; `updatedAt`.
  - unique `exam_form_term_student (term_id, student_id)`, unique `exam_form_term_crn (term_id, crn)`, check `exam_form_crn_format`: `crn ~ '^[A-Z0-9]{6,30}$'`.
- `exam_form_back_paper`: `examFormId` → exam_form `onDelete: cascade`; `courseId` → course; PK `(exam_form_id, course_id)`.
- `exam_back_paper_student`: `termId` → term; `studentId` → student; `addedBy` → staff; `createdAt`; PK `(term_id, student_id)`.

Messages: `exam_form_term_crn` → "This CRN is already used by another student this term."; `exam_form_term_student` → "This student's exam form is already ticked. Refresh to see it."; `exam_form_crn_format` → "CRN must be 6–30 letters or digits."; `admission_caste_cert` → "Caste certificate applies to every category except General."; `admission_qualifying_card` → "The 12th / ITI marks card applies only to lateral entry."; `admission_pkey` → "This student's admission details are already saved."; `exam_back_paper_student_pkey` → "This student is already on the back-paper list for this term."

- [ ] **Step 1: Failing DB tests** (style of existing `constraints.test.ts`, savepoint per case): inserting an admission with GM + caste_cert GIVEN fails `admission_caste_cert`; SC + null caste_cert fails; SSLC + qualifying_card fails; two exam_forms same term same crn fail `exam_form_term_crn`; same term same student fail `exam_form_term_student`; crn `'cr 11'` fails `exam_form_crn_format`.
- [ ] **Step 2:** `npm run db:up` then `npx vitest run tests/db/constraints.test.ts` — FAIL (tables missing).
- [ ] **Step 3:** Edit schema, `npm run db:generate`, rename file/tag, apply (`npm run db:migrate` on the demo DB), add messages.
- [ ] **Step 4:** Same test command — PASS. `npx tsc --noEmit` clean.

### Task 4: Admission actions

**Files:**
- Create: `src/app/(app)/office/admissions/actions.ts`
- Test: `tests/db/office.test.ts` (calls handlers through a small exported pure helper where needed; otherwise asserts DB state after running the transaction function directly — follow `tests/db/login-code.test.ts` setup)

**Interfaces:**
- Consumes: Task 1 rules; Task 2 `canManageOffice`; Task 3 tables; `parseRegNo`; `getCurrentTerm()`; `contactFields`-style fields (copy the zod fields from `students/actions.ts`, consent rules included).
- Produces Server Actions (all `formAction`):
  - `admitStudent` — fields: `regNo`, `name` (text 120), `gender`, `dateOfBirth` (date, not future, age 13–40), `entryRoute`, `category`, `batch` (B1|B2, default B1), each doc as checkbox "given", `feePaid` checkbox, optional parent contact (relation, phone, name, consent, consentMethod). One transaction: insert `student` (dept from reg no code via `department.code`, `admissionYear` from reg no, `lateralEntry = isLateral`), `admission` (docs not needed = null), `class_membership` in `class_group` (dept, current term, `joiningSemester`) with `joinedOn = todayIn()`, `batch_assignment`, optional `parent_contact`, one `audit` per row (action `ADMIT` on student with the whole input). Refuse: unparsable reg no; unknown dept; no current term; no matching class ("CS has no Sem 1 class this term. Ask the admin to add it."). Returns `{ ok, message: "Admitted 204CS26012 Arun K to CS Sem 1." }`.
  - `fillAdmission` — for an existing student with no admission row: `studentId`, `entryRoute`, `category`, docs, `feePaid`. Refuse when `canChangeRoute` fails against `student.lateral_entry`.
  - `updateAdmission` — same fields as `fillAdmission` for an existing admission; route change refused when `canChangeRoute` is false; category change sets/clears `casteCert`; audit with before/after (`changedFields`).
  - `undoAdmission` — `studentId`; refuse if any `attendance_record`, `mark`, `leave_notice`, `exam_form` row exists for the student ("This student already has records; correct the details instead."); else delete batch_assignment → class_membership → parent_contact → admission → student, audited `UNDO_ADMISSION` with the before rows. Confirm prompt on the button.

- [ ] **Step 1: Failing DB tests:** admitting a valid SSLC student creates student + admission + membership + batch in the current term's Sem 1 class; ITI goes to Sem 3 with `lateral_entry = true` and `qualifying_card = 'PENDING'`; GM leaves `caste_cert` null; a second admit with the same reg no fails and leaves exactly one student; undo removes all rows; undo after an exam form exists is refused.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement. Keep the transaction body in a plain exported function `admitInTx(tx, input, me)` in `src/server/office-admit.ts` (server-only) so the test calls it without a request.
- [ ] **Step 4:** Run — PASS.

### Task 5: Admissions screens

**Files:**
- Create: `src/server/office-data.ts` (loaders), `src/app/(app)/office/page.tsx` (two cards: Admissions, Exam forms, with headline counts), `src/app/(app)/office/admissions/page.tsx`, `src/app/(app)/office/admissions/new/page.tsx`, `src/app/(app)/office/admissions/admission-form.tsx` (client, `ActionForm`)
- Modify: `src/app/(app)/students/[id]/page.tsx` — "Admission" card: details + pending list, or "Fill in admission details" link when none (office/admin only).

**Interfaces:**
- Produces: `loadAdmissions(scope: number[] | "ALL", departmentId: number, year: number): Promise<AdmissionRow[]>` with `AdmissionRow = { studentId, regNo, name, route, category, feePaid, docs: Partial<Record<DocKey, DocStatus|null>>, pending: string[] }`; `loadAdmissionYears(departmentId)`.

Screen behaviour (spec §Screens): Office → Admissions → department → year list; "Pending only" as a link toggle (`?pending=1`); counts "CS 2026: 12 of 60 complete"; each doc cell is a one-tap toggle form (`updateAdmission` with only that field changed is fine); New admission page shows dept + year read back from the typed reg no live and the age from DOB. Page checks `canViewOffice`; write controls only when `canManageOffice`.

- [ ] **Step 1:** Build loaders and pages.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint` clean.
- [ ] **Step 3:** Browser (demo launch entry, office login from README): admit an SSLC and an ITI student; toggle a document; "Pending only" hides complete rows; undo the admission; principal sees the list without buttons; phone width (375) has no sideways scroll.

### Task 6: Exam-form actions and loader

**Files:**
- Create: `src/app/(app)/office/exam-forms/actions.ts`, `src/server/office-exam.ts` (server-only transaction helpers)
- Modify: `src/server/office-data.ts`
- Test: `tests/db/office.test.ts`

**Interfaces:**
- Produces:
  - `loadExamForms(termId: number, departmentId: number, semester: number | "BACK"): Promise<ExamFormRow[]>`; `ExamFormRow = { studentId, regNo, name, form: { id, crn, givenOn, backPapers: { courseId, code, shortName }[] } | null }`. Semester rows: memberships of that term's class with `left_on IS NULL`, plus any student with a form; status ACTIVE/DETAINED. `"BACK"`: rows of `exam_back_paper_student` for the term and department.
  - `loadExamCounts(termId): { departmentId, semester: number | "BACK", given, total }[]`.
  - Actions: `giveExamForm` (`termId`, `studentId`, `crn`, `givenOn` not in the future, `backPaperCourseIds` max 12, courses must belong to the student's department; back-paper-only students need ≥1), `updateExamForm` (`id`, same fields; replaces back papers), `undoExamForm` (`id`, confirm prompt), `addBackPaperStudent` (`termId`, `regNo`, optional `name`: existing student must not be DROPPED and not in a class this term; unknown reg no with a name creates `student` status `ALUMNI`, dept/year from reg no, no class, no admission), `removeBackPaperStudent` (refused while they have a form). All audited; CRN passed through `normalizeCrn` and `CRN_PATTERN` before the DB.

- [ ] **Step 1: Failing DB tests:** give a form → row with normalised CRN; same CRN (lower-case with spaces) for another student → `UserError` with the CRN message; second give for the same student refused; undo deletes form and back papers; add back-paper student by unknown reg no + name creates an ALUMNI student; adding a student who is in a class this term is refused; left-mid-term student without a form is not in `loadExamForms`.
- [ ] **Step 2:** Run — FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run — PASS.

### Task 7: Exam-form screens

**Files:**
- Create: `src/app/(app)/office/exam-forms/page.tsx` (term picker as links, default current term → department → semester cards with "38 / 42 given"), `src/app/(app)/office/exam-forms/[deptId]/[sem]/page.tsx` (list; `sem` is a number or `back`), `src/app/(app)/office/exam-forms/give-form.tsx` (client: "Tick given" opens an in-page dialog with CRN, date, back-paper checkboxes of the department's courses grouped by semester).

Behaviour: "Not given only" link toggle; row shows `Given · CRN … · 20 Nov · 2 back papers` with Edit / Undo; "Add back-paper student" form on the `back` page (reg no, name shown only when the reg no is unknown — server tells via `fieldErrors.name`). Page checks `canViewOffice`; writes only for `canManageOffice`.

- [ ] **Step 1:** Build pages.
- [ ] **Step 2:** tsc + lint clean.
- [ ] **Step 3:** Browser: tick a form with a CRN typed in lower case with spaces (saved in capitals); try the same CRN on another student (friendly error in the dialog); edit, undo; add an unknown alumni back-paper student and tick their form with one back paper; phone width check.

### Task 8: Seed, docs, final checks

**Files:**
- Modify: `src/db/seed/index.ts` (demo only: ~6 admissions in the newest year with mixed pending docs, ~10 exam forms in the current term, one back-paper alumni), `docs/PLAN.md` (progress note "Office: admissions and exam forms (2026-11-27)" + data model lines + Office role row), `CLAUDE.md` status line, `README.md` if it lists screens.

- [ ] **Step 1:** Seed and `npm run db:reset` on the demo DB; seed still refuses a DB with `demo_data` off.
- [ ] **Step 2:** `npx tsc --noEmit`, `npm run lint`, `npx vitest run` — all pass.
- [ ] **Step 3:** Browser pass over every Office screen at desktop and 375 px as office, principal and an HOD.
- [ ] **Step 4:** Report to the owner; do not commit.
