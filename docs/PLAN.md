# MEI Polytechnic — Attendance, Marks & Parent Alerts System

Living spec. Last updated 2026-10-31. Items marked **[OPEN]** wait on the college.

---

## 1. Context

- **College:** MEI Polytechnic, Rajajinagar, Bengaluru-10. Aided by DTE Karnataka (Department of Collegiate and Technical Education), AICTE approved.
- **Departments (7):** CE Civil, CS Computer Science, EE Electrical & Electronics, EC Electronics & Communication, EI Electronics Instrumentation & Control, ME Mechanical, CG Cloud Computing.
- **Structure:** 3-year diploma = 6 semesters. 1 section per department per year. Each class is split into 2 batches (B1, B2).
- **Terms:** Odd term (sem 1, 3, 5) and even term (sem 2, 4, 6) run in parallel across years. Current: odd semester 2026-27.
- **Status:** Official college project. Prototype/demo phase now, under the student developer's name. Handed to a college lecturer for maintenance later.

### Register number

`204CS25012` = college `204` + department `CS` + admission year `25` + allotted roll `012`.

- Validation: `^204(CE|CS|EE|EC|EI|ME|CG)\d{2}\d{3}$` (college code configurable).
- The register number is the student's permanent ID. It never changes.
- **Important:** the year inside the register number is the *admission* year, not the current class. A detained student (year back) or a lateral-entry student sits in a class whose admission year differs. So class membership is stored separately and never derived from the register number at runtime. It is only used as a default during import.

---

## 2. What the CS timetable told us

Source: `Time Table of Odd sem 1,3,5.pdf` (CS, 2026-27).

| Fact | Impact on design |
|---|---|
| Periods: 9–10, 10–11, 11–12, 12–1, lunch, 1:30–2:30, 2:30–3:30, 3:30–4:30. Saturday till 1 pm. | Period grid is configurable per college, not hardcoded. |
| **Theory classes are also split by batch** (e.g. Wed 10–11: MATHS (B1) and BDLCO (B2) in parallel). Some slots are whole class (MATHS Tue 9–10, EVS). | Every timetable slot targets ALL, B1 or B2. Attendance % only counts sessions the student was supposed to attend. |
| Labs span 2–3 periods (e.g. Fri 1:30–4:30). | A lab block = **one session = one attendance**, whatever its length (confirmed). |
| Each main subject has theory + lab sessions (Sem I: Maths, BDLCO, FEEE, IT Skills; Sem III: DSP, S&NA, DC&T, CN). 5th subject is theory-only (EVS, Kannada, English). | Subject = one course with components (theory, practical). Matches "4 internals: 2 theory + 2 practical + final". |
| "ACTIVITY PERIOD" slots. | Not an academic subject. **[OPEN]** Track attendance for these or not? Default: not tracked. |
| **Sem V is "Programme Specialization (Cyber Security)" all day, every day.** | Sem V does not fit the 5-subject pattern. Model must allow any number of courses per semester with any assessment scheme. **[OPEN]** see §14. |
| Timetable is signed by HOD + Principal per semester. | Timetables are versioned with an effective-from date. Mid-semester changes create a new version and never rewrite past attendance. |

Rule that follows: **nothing about "5 subjects", "4 internals" or "2 batches" is hardcoded.** These are default *templates*. Data drives everything, so Sem V, Sem VI or a future syllabus change needs zero code changes.

---

## 3. Users & roles

| Role | Scope | Can do |
|---|---|---|
| Admin | Whole college | Everything: setup, users, calendar, imports, message settings and outbox, audit log; decides anyone's leave (except their own) |
| Principal | Whole college | **View only** (decided 2026-11-07): every dashboard, department overview with HOD contacts, report, staff list, parent messages, audit log. Approves nothing (no leave of anyone), publishes nothing, marks nothing. **[OPEN]** a principal ↔ HOD messaging space, once the principal says what is needed |
| Office | Whole college | Keeps the college calendar (holidays, exams, events; the only role besides admin that edits it); publishes college updates (WhatsApp + parent portal); edits students and parent numbers college-wide; records admissions and the exam forms students hand in (see Office progress note); views and downloads every report, marks included, but never changes attendance or marks. Own leave is recorded without approval |
| HOD | Own department | Manage department subjects, timetables, faculty assignment; **adds the department's staff** (as faculty; can make them class teacher of a department class; can edit / reset / deactivate them, never senior roles); approve late edits; approve student leave choosing **present / excused / absent** for each notice; decide **teachers' own leave**; can enter or correct any marks in the department (no approval step); publish updates for the department or its classes; see compliance. Teaches own subjects like any teacher. Own leave is recorded without approval |
| Faculty | Department + assigned subjects | **Attendance** opens on the department's day timetable grid (classes × periods, B1/B2 together, labs spanning their periods; on phones periods × classes) with who saved each class; takes attendance for any class nobody has saved yet (substitute). A saved class stays with the person who saved it, the subject teacher and the HOD. Marks for their assessments; apply for own leave (HOD decides; common-pool teachers: admin). No parent messages |
| Class teacher | One class (dept + semester) | Everything faculty can + **My class** page (today's periods and who took them, classes not entered this week per teacher, marks entry status per test, shortage list), leave/OD entry for the class (also after the day, up to 30 days back; HOD approves), student/parent contact edits. Teaches own subjects like any teacher |
| Parent | Own child(ren) | View attendance, marks, the college calendar and college updates; receive WhatsApp/SMS |

- Roles are **scoped grants** (user × role × scope). One person can be faculty for 3 subjects *and* class teacher of CS Sem 3 *and* HOD.
- Students get no login for now (may be added later; design keeps it possible).

### Login

- **Staff:** phone number + password (demo). Phone + OTP added once a message provider exists. Forced password change on first login. Rate-limited, lockout after repeated failures.
- **Parents:** register number + phone number. Phone must match a number already on record for that student, then OTP to that phone. No match = no access (otherwise anyone who knows a register number could see a child's data).
- One phone can be linked to several students (siblings). Parent sees all their children.
- Phones stored normalized (`+91XXXXXXXXXX`, 10 digits starting 6–9).

---

## 4. Data model (core entities)

```
College ─ settings (college code, thresholds, message settings)
AcademicYear (2026-27) ─ Term (ODD/EVEN, start/end dates)
Department (code, name)
Class            = department + semester + term   (e.g. CS Sem 3, Odd 2026-27)
Student          (reg_no, name, gender, dob, status, admission_year, lateral_entry)
ClassMembership  (student, class, batch B1/B2)    ← where the student sits this term
ParentContact    (student, phone, relation, preferred_language, whatsapp_ok, consent_at)  up to 2+ per student
Course           (code, name, dept, semester, kind: INTEGRATED | THEORY_ONLY | SPECIALIZATION | ...)
CourseOffering   (course, class)                   ← the subject running this term
TeachingAssignment (offering, component THEORY/PRACTICAL, batch ALL/B1/B2, faculty)
TimetableVersion (class, effective_from, approved_by)
TimetableSlot    (version, weekday, starts_at, ends_at, offering, component, batch, room, activity name)
CalendarDay      (date, type: WORKING | HOLIDAY | EXAM | EVENT, follows_weekday?, note)
ClassSession     (offering, component, batch, date, start/end, status, faculty_actual, source)
AttendanceRecord (session, student, status, marked_by, marked_at, client_op_id)
LeaveNotice      (student, from_date, to_date, type, counts_as, approved_by, document)
AssessmentScheme (course kind → list of components with max marks + formula)
Assessment       (offering, kind CIE_T1/CIE_T2/CIE_P1/CIE_P2/SEE_T/SEE_P, max, date, status)
Mark             (assessment, student, value | AB | MP, entered_by)
Notification     (outbox row: recipient, template, payload, channel, status, attempts, provider_id)
Admission        (student, entry route, category, SSLC card / TC / medical / caste cert / 12th-ITI card GIVEN|PENDING, fee paid)  only for students the office admits
ExamForm         (term, student, CRN, given on)             one per student per term; CRN unique per term
ExamFormBackPaper (form, course)                            back papers on that form (same department)
ExamBackPaperStudent (term, student)                        alumni listed to write back papers this term
AuditLog         (who, when, entity, before, after, reason)
```

Key constraints (enforced in the database, not just code):

- `UNIQUE(session_id, student_id)` on attendance: no duplicate marks.
- `UNIQUE(student_id, class_id)` on membership; one active class per student per term.
- `UNIQUE(reg_no)`; check constraint on format.
- Marks: `CHECK (value BETWEEN 0 AND max)`.
- Foreign keys everywhere; no orphan rows.
- Soft delete only for students/staff; history stays intact.

---

## 5. Attendance

### 5.1 Sessions

- Each night (and on demand), the system generates **ClassSession** rows for each class from: active timetable version + calendar.
- Holiday ⇒ no sessions. "Saturday follows Monday timetable" ⇒ calendar `follows_weekday = MON`.
- Faculty can also add an **extra class** (ad-hoc session) and mark a scheduled class as **Not held** (teacher absent, event, etc.). Not-held sessions never count in percentages.
- **Substitute:** any faculty of the department can mark a session. The real marker is recorded; the subject teacher sees it.

### 5.2 Statuses

| Status | Counts as | Notes |
|---|---|---|
| Present | present | Default |
| Absent | absent | |
| Late | present | Separate button, recorded as late (confirmed) |
| On Duty (OD) | chosen by the HOD per notice (suggested: present) | Sports, NSS, college events. Comes from a leave notice. |
| Medical / leave | chosen by the HOD per notice: present / excused (removed from total) / absent (reason shown) | The leave policy in Settings only sets the suggested choice per type |

### 5.3 Two ways to mark (both first-class)

1. **Live, on phone during class.** Opens straight to "today's classes". Everyone is Present by default; tap absentees; tap-and-hold for Late. Big roll numbers (last 3 digits) for speed. One Save.
2. **From attendance book, later (end of day or later).** Desktop or phone. "Pending" list shows every unmarked session for that faculty. Grid view: students × sessions for a day or week, keyboard friendly (type roll numbers of absentees, e.g. `3, 12, 27`).

Reliability on bad network:

- Drafts auto-save in the browser while marking. Closing the tab or losing signal loses nothing.
- Every save carries a client-generated ID (`client_op_id`). Retries never create duplicates.
- Clear on-screen state: Draft / Saving / Saved ✓ / Failed (retry).

### 5.4 Editing & lock

- Faculty can edit freely until the **lock window** (default: 3 days after the session, configurable).
- After lock: faculty submits an edit request with a reason; HOD approves. All edits audited (old → new, who, when, why).
- Concurrent edits on the same session: optimistic locking (version number). Second writer sees "changed by X, reload".

### 5.5 Calculation

- Per student per subject: `attended / counted sessions`, where counted = held sessions for that student's batch (or ALL), after the student joined the class, minus excused.
- Theory and practical shown separately and combined.
- Overall %: across all subjects.
- **Eligibility threshold: 60%** (configurable). **[OPEN]** Per subject, overall, or both? Default: per subject.
- Warning band (configurable, default 70%): "at risk".
- All math is pure functions with unit tests. Percentages rounded only for display, never stored.

### 5.6 Compliance

- HOD dashboard: sessions not marked by end of day, per faculty.
- Daily reminder to faculty with pending sessions (in-app; WhatsApp later).
- Weekly parent summary only includes **marked** sessions; unmarked are flagged to the HOD before sending.

---

## 6. Calendar

No college calendar system exists, so the system provides one:

- Term setup: start date, end date, CIE windows, SEE window.
- Mark any day as Holiday / Exam / Event / Working (with "follows weekday" for swaps).
- Bulk-add from a list (government holidays).
- **Mark this day as holiday** button on the dashboard. If attendance was already marked that day, it asks before cancelling those sessions (records kept in audit).
- Department-specific or class-specific days (e.g. only CS Sem 5 on industrial visit).

---

## 7. Marks & assessments

Confirmed by a lecturer (2026-11-01). Each semester has 5 subjects of three kinds:

| Kind | Internals (CIE) | Final (SEE) | Result |
|---|---|---|---|
| Main subject, practical final (2 per sem) | Theory test 1, theory test 2, practical test 1, practical test 2, activity: **5 × 50 = 250** | Practical exam /100 | CIE /50 + SEE /50 = **/100** |
| Main subject, theory final (2 per sem) | Same 5 × 50 = 250 | Theory exam /100 | CIE /50 + SEE /50 = **/100** |
| Minor (English / Kannada / EVS) | Theory tests 1–4 (**200, scaled to 50**) + activity **/50 added as is** | **None** | **/100** (confirmed 2026-11-10) |

- **CIE /50 = (sum of the 5 marks) ÷ 250 × 50.** Example: 210/250 → 42.
- **SEE /50 = SEE /100 ÷ 2.** Example: 75/100 → 37.5.
- **Total /100 = CIE /50 + SEE /50.** Example: 42 + 37.5 = 79.5.
- **No rounding:** decimals are kept (42.2 stays 42.2). Display to 2 decimals at most, never rounded up.
- **AB (absent) and MP (malpractice) count as 0**, still out of 250; the flag stays visible on the sheet.
- A result is shown as **incomplete** while any of its marks is missing (not entered ≠ 0).
- SEE marks are typed in by college staff (HOD / exam cell) when results come out.
- Attendance does **not** add to marks.
- Pass/fail, grades, SGPA/CGPA: **later**, once the college gives pass minimums, grade bands and credits.
- Mark entry by the faculty assigned to the component (theory tests: theory teacher; practical tests: lab teacher; activity: theory teacher by default). Grid + roll-number entry, drafts kept on the device, version check like attendance.
- Workflow (decided 2026-11-07, no HOD approval): the subject teacher enters and saves (parents see nothing), then presses **Done – show to parents** once everyone has a mark, AB or MP; marks stay editable afterwards (parents see the correction, no new message; every change audited). HOD and admin can do the same.

---|---|---|
| Integrated (main subjects) | 2 theory tests + 2 practical tests | Theory final + practical final |
| Theory-only (EVS, Kannada, English) | 4 theory tests | **[OPEN]** final? |
| Specialization (Sem V) | **[OPEN]** | **[OPEN]** |

- Max marks per assessment: every test and the activity **/50**, the final exam **/100** (confirmed 2026-11-10).
- **Internal total formula (confirmed 2026-11-10):** main subjects: all 5 parts summed (250) and scaled to 50. Minor: tests scaled to 50 plus the activity as is (`rawParts` in the scheme formula).
- **SEE ownership:** college staff enter the final exam marks (confirmed).
- Attendance does **not** add to marks (confirmed).
- Mark values: number, `AB` (absent for test), `MP` (malpractice). Entry by faculty assigned to that component. Bulk entry grid + Excel upload.
- Workflow (decided 2026-11-07, no HOD approval): the subject teacher enters and saves (parents see nothing), then presses **Done – show to parents** once everyone has a mark, AB or MP; marks stay editable afterwards (parents see the correction, no new message; every change audited). HOD and admin can do the same.

---

## 8. Notifications (WhatsApp first, SMS fallback)

### 8.1 Triggers

| # | Trigger | When sent | Default |
|---|---|---|---|
| 1 | **Weekly attendance summary** | Sunday evening, covers Mon–Sat | On |
| 2 | Attendance falls below warning band (70%) | Once, on crossing | On |
| 3 | Attendance falls below eligibility (60%) | Once, on crossing | On |
| 4 | Absent 3 consecutive working days | Next morning | **[OPEN]** On? |
| 5 | Absent for a whole day | Evening (after lock) | **[OPEN]** Off (weekly only) |
| 6 | Marks published | When the teacher presses Done – show to parents | On |
| 7 | Low marks (below X% of max) | With #6 | On |
| 8 | Exam schedule (CIE/SEE dates) | When announced + 1 day before | On |
| 9 | Holiday / college notice broadcast | Manual by admin/principal | Manual |
| 10 | Leave/OD recorded | When approved | Off |
| 11 | Exam eligibility warning before SEE | 2 weeks before SEE | On |
| 12 | Parent login OTP | On request | On |

All triggers can be turned on/off per college.

### 8.2 Message rules

- Send to **every registered parent number** (up to 2, or more) for the student.
- **Bilingual: English + Kannada in one message.** Kannada wording to be checked by college staff before templates are submitted to Meta.
- Short message + link to the parent portal for full details (keeps under template limits and costs down).
- No sensitive detail beyond what the parent needs.

Example weekly summary (English half):

```
MEI Polytechnic – Weekly Attendance
Week: 27 Oct – 01 Nov 2026
Student: Rahul K (204CS25012), CS Sem 3
This week: 26 of 30 classes attended
Missed: DSP (Tue), CN Lab (Thu), Kannada (Wed, Thu)
Overall: 82%   Minimum required: 60%
Details: <portal link>
```

### 8.3 Delivery pipeline (outbox pattern)

1. Event happens (e.g. marks published) → notification rows written **in the same DB transaction**. If the save fails, no message; if the save succeeds, the message is guaranteed to be queued.
2. Background worker picks rows, sends via provider, stores provider message ID.
3. Provider delivery webhooks update status: sent → delivered → read / failed.
4. Retry with backoff on temporary errors. On permanent WhatsApp failure (number not on WhatsApp) → SMS fallback (critical triggers only).
5. Deduplication key per (student, trigger, period): never sends the same alert twice.
6. Quiet hours (no sends 9 pm – 8 am), rate limiting.
7. Admin outbox screen: every message, status, retry button.

### 8.4 Providers

- **Demo (now, ₹0):** `MockProvider` shows messages in an in-app "phone preview" outbox. Plus **Twilio WhatsApp sandbox** (`NOTIFY_PROVIDER=twilio`, chosen 2026-11-07: the Meta test number stayed blocked because the Meta business account had no payment method / business verification) or the **Meta Cloud API test number**. Both send real WhatsApp only to allow-listed test numbers.
- **Cost cap:** `NOTIFY_MONTHLY_LIMIT` = most real messages per calendar month (counted by `sent_at`, login codes included); past it, messages are SKIPPED with the reason. Twilio adds its own per-message fee (~₹0.4–0.5) on top of Meta's, so for production prefer the college's own verified Meta account (Cloud API direct) and keep Twilio for demos.
- **Production:** Meta WhatsApp Cloud API directly (cheapest) or a BSP (Gupshup / AiSensy / Interakt / WATI: easier setup, small markup). Needs a Meta Business account verified in **the college's name**, a dedicated phone number, and approved "utility" templates. Per-message fee; verify current India rates before budgeting. Rough scale: ~1,300 students × ~1.5 numbers × weekly ≈ 8,000 messages/month + event alerts.
- **SMS fallback:** Indian SMS needs **TRAI DLT** registration (college as entity, sender ID header, each template pre-registered). Providers: MSG91, Fast2SMS, etc. Kannada SMS is Unicode (70 chars/segment), so SMS = short text + link.
- Code talks to an interface (`MessageProvider`); swapping providers = config change.

### 8.5 Consent & privacy

- Many diploma students are minors. India's **DPDP Act 2023** needs verifiable parental consent. Capture consent (date + method) per parent contact at admission. Contacts without consent get no messages.
- Parents can opt out of non-critical messages.

---

## 9. Reports (PDF + Excel)

- Student report card: attendance per subject + all marks.
- Class attendance register (monthly), in the familiar book layout.
- Shortage list (below threshold) per class / department / college.
- Exam eligibility list before SEE.
- Marks sheet per assessment and consolidated internal marks per class.
- Faculty compliance report (unmarked sessions).
- Message delivery report.

PDFs come from the browser's print / "Save as PDF" on each report page, so Kannada text shapes correctly (most PDF libraries break Kannada conjuncts). Headless Chromium on the server only if reports must be generated without a person (e.g. emailed).

---

## 10. Student lifecycle & edge cases

| Case | Handling |
|---|---|
| New admission mid-term | Joins class with `joined_on`; earlier sessions not counted against them |
| Lateral entry (joins Sem 3) | Same register format; membership starts at Sem 3 |
| Batch change B1 ↔ B2 | Membership change with effective date; history kept |
| Detained / year back | New membership in junior class; register number unchanged |
| Backlog subject (re-exam only) | Marks only, no attendance |
| Dropout / TC | Status change; excluded from future sessions & messages; history kept |
| Semester promotion | Bulk "promote class" at term end with preview and exclusions |
| Pass out | Status = alumni; data retained per college policy |
| Wrong parent number | Class teacher edits; audited; WhatsApp failure shows on dashboard |
| Faculty leaves college | Deactivate user; reassign subjects; their records remain |
| Timetable change mid-term | New version from date X; past sessions untouched |
| Holiday declared after marking | Confirm, cancel sessions, audit |
| Two staff edit same session | Optimistic lock |
| Clock/timezone | All dates in Asia/Kolkata; "today" computed server-side |

---

## 11. Engineering principles

1. **Database is the referee.** Constraints, foreign keys and transactions guard correctness, not just app code.
2. **Everything audited.** Every attendance/mark/contact change: who, when, old, new, reason.
3. **Idempotent writes.** Retries never duplicate.
4. **Config over code.** Periods, thresholds, batches, schemes, formulas, triggers are data.
5. **Pure, tested rule logic.** Percentage, eligibility and marks formulas are pure functions with unit tests on edge cases.
6. **Outbox for messages.** No lost or double messages.
7. **Role scoping enforced on the server for every query.** An HOD can never fetch another department's data, even with a crafted request.
8. **Fast by default.** Indexed queries; target < 1 s page load on 4G, < 300 ms save. Scale is small: ~1,300 students ≈ 1.5–2M attendance rows/year, comfortable for PostgreSQL.
9. **Backups.** Nightly database dump, kept off-machine, restore tested.
10. **Boring, maintainable code** so a lecturer can maintain it: one language, one repo, clear folder layout, README for setup.

---

## 12. Stack (proposed, to confirm)

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** everywhere | One language front to back; type errors caught before running |
| Web app | **Next.js** (App Router, server actions) | Server-rendered = fast on cheap phones; one project for UI + API |
| UI | Tailwind CSS + shadcn/ui, TanStack Table | Clean, accessible, fast grids for attendance/marks |
| Database | **PostgreSQL** | Strong constraints, transactions, reliable |
| DB access | Drizzle ORM + SQL migrations | Typed, close to SQL, readable migrations |
| Validation | Zod | Same schema checks inputs on client and server |
| Auth | Own: scrypt passwords + DB sessions (see Progress) | No extra framework; parent OTP added in phase 7 |
| Background jobs | pg-boss (queue + cron inside PostgreSQL) | No Redis; retries, schedules (weekly summary, session generation) |
| i18n | next-intl (English / Kannada) | UI and messages in both languages |
| PDF | HTML → headless Chromium (Playwright) | Correct Kannada rendering |
| Excel | ExcelJS | Import students/timetables, export reports |
| Tests | Vitest (rules) + Playwright (end-to-end flows) | Rules can't silently break |
| Deploy | Docker Compose: app + worker + PostgreSQL + Caddy (HTTPS) | Runs the same on a laptop, a ₹500–1000/month VPS, or a college server |

Alternative considered: **Django + HTMX** (Python). Equally solid, comes with a free admin panel. Pick it instead if the lecturer who will maintain this knows Python but not JavaScript.

---

## 13. Build phases

| Phase | Deliverable |
|---|---|
| 0 | Repo, Docker setup, database schema + migrations, CI running tests |
| 1 | Dummy data generator: 7 depts × 3 classes (Sem 1/3/5) × 60 students, CS timetables from the PDF, synthetic timetables for other depts, faculty, parents, attendance history since term start, some CIE marks |
| 2 | Login + roles + admin setup screens (departments, courses, classes, faculty, calendar, timetable editor) |
| 3 | Attendance: session generation, live marking, book/bulk marking, pending list, lock & edit requests, leave/OD |
| 4 | Dashboards & calculations: student/class/department %, shortage, compliance |
| 5 | Marks: schemes, assessments, entry, publish, formula engine (once formula confirmed) |
| 6 | Notifications: outbox, mock provider + phone preview, WhatsApp Cloud API test number, weekly summary, threshold alerts |
| 7 | Parent portal (register no + phone + OTP) |
| 8 | PDF/Excel reports |
| 9 | Hardening: audit screens, backups, load test with full dummy data, security review |
| 10 | Real data import (students, subjects, timetables, faculty) + production WhatsApp/SMS |

Demo-ready after phases 0–4 + 6 (mock + test number).

**Progress:** Phase 0 and 1 done (2026-10-31). Schema with DB-level checks, pure rule logic (attendance %, calendar, timetable, reg no, phone) with 62 unit tests, 14 database-constraint tests, deterministic dummy data seed, CI workflow, status page.

**Progress:** Roles for the demo done (2026-11-03), on top of phase 10 work. Role redesign done (2026-11-07):
principal view-only, HOD adds department staff and publishes department updates, Attendance timetable grid for
substitutes, class teacher's My class page, per-notice leave outcome (migration 0009).

- Office role (calendar, college updates, students college-wide, all reports; no attendance or marks). Calendar editing moved to office + admin only.
- Staff leave: apply (CL / medical / EL / OD / other, full or half day, up to 30 days back and 180 ahead), HOD decides teachers', principal decides HODs' and staff without a department, admin any, never your own (also a DB check). Overlapping open leave is refused by an exclusion constraint (half days FN / AN may share a date). Waiting and upcoming approved leave list the timetable classes that need a substitute.
- College updates: published by office / principal / admin for the college, a department or a class; saved for the parent portal and sent on WhatsApp through the outbox (dedupe per update + number); can be withdrawn from the portal. Replaces the old "send a notice" form.
- Dashboard: "needs your attention" per role, staff on leave today, per-department overview for principal / admin / office (attendance, students below the minimum, not entered, tests being entered, staff leave, HOD phone + WhatsApp).
- Parent portal: Updates and Calendar pages.
- WhatsApp: clear messages for Meta's common errors (24-hour window, number not on the test list, expired token), admin "send a test WhatsApp", and real sending to every number is refused while the dummy data is loaded (`college_settings.demo_data`).
- Subjects: one subject per (department, code), so shared courses like Maths 25SC11I exist once per department; import matches on department + code.
- Dummy data: real C-25 subjects for CS, EC, ME, EE Sem 1/3 (docs/c25-subjects.md); CE, EI, Cloud Computing and non-CS Sem 5 stay placeholders. Office accounts, staff leave history, college updates with sent messages, demo login hints on both sign-in pages (dummy data only), `DEMO_PARENT_PHONE` to put your own number on the demo guardian.

**Progress:** Office: admissions and exam forms (2026-11-28, migration 0016).

- Office tab (office role and admin write; the principal reads every department, an HOD their own): Admissions (admit a student, track documents as Given / Pending, fee paid) and Exam forms (browse department then semester, record a form handed in, with its CRN and back papers, list alumni who write back papers).
- Rules: CRN is unique per term and one form per student per term (both database constraints); a caste certificate is needed for every category except General (`admission_caste_cert`); a lateral (12th / ITI) student also needs the qualifying card (`admission_qualifying_card`); imported students have no admission row, so they are never shown as pending; undo an admission only while the student has no attendance, marks or other records; back papers must be subjects of the student's own department; alumni back-paper students are added per term by register number.
- Code: `src/lib/domain/admission.ts` (rules), `src/server/office-admit.ts`, `office-exam.ts`, `office-data.ts`, screens in `src/app/(app)/office/`. Admission details are edited on the student page; undo removes the whole student only if the office admitted them, else just the admission details. Demo data: 6 admissions in CS, 10 CS Sem 3 exam forms (two with back papers) and one alumni back-paper student.

**Progress:** Timetable grid editor and bell timings (2026-11-27).

- Timetable page is a tap-a-cell editor (week grid on laptops, one day at a time on phones); only free batches are offered; the same server checks refuse clashes.
- Class times (decided 2026-11-27, migrations 0014–0015; replaces the short-lived bell timings of 0013): no period grid and no college timings. Each timetable entry, class session and early day end stores its own `starts_at`/`ends_at` (`from_time`) as the teacher typed it; P1, P2 … is only the order of a day’s classes. Add dialog: Class (subject, part, whole class / B1 / B2), “Lab – B1 and B2” (each batch its own lab subject and room, saved together; same teacher for both refused), Activity with a name (`timetable_slot.activity`). Clashes are by time overlap (students and teachers). The day grid’s columns are the distinct start times; end the day early picks one of today’s start times. Timetable import uses Starts/Ends columns. Confirm prompts are in-page (window.confirm is blocked in some in-app browsers).

**Progress:** CS pilot features (2026-11-21).

- End the day early (`day_end`, migration 0011): a department's teacher, HOD or admin stops the rest of today's classes from a chosen period for some or all of the department's classes (Attendance → Day grid, today only). Not-taken classes are cancelled ("Day ended early #id:"), taken ones kept, planning creates later ones already cancelled, other departments untouched. Undo the same day (HOD, admin or whoever pressed it) restores them exactly; refused if a holiday/exam was set for today since.
- Timetables: any teacher of the department may create versions and edit periods (`canEditTimetable`); subjects and teacher assignments stay with the HOD.
- Student portal (migration 0012): students sign in at /parent/login (Student tab) with register number + the college's first password (Settings → Student sign-in), must set their own at once; the default then stops working for them. Same pages as parents; students can't change the parents' message choice. Staff reset a forgotten password on the student page (back to the first password). Parent-code reset comes with WhatsApp.
- Real data is the local app (`DATABASE_URL` → real database); DB tests use `TEST_DATABASE_URL` (demo); the seed refuses to wipe a database whose `demo_data` is off.

**Progress:** Phase 10 in progress (2026-11-02).

- Done: reader for .xlsx / .csv uploads (no library; first non-empty tab, row numbers as in Excel, old .xls and password-protected files explained, size and zip-bomb limits). Checks for staff (matched by mobile; roles only added), subjects (matched by code; only names change by import; given to this term's class), students with up to 3 parent numbers (matched by register number; joins this term's class; never moves class or batch; consent only when the Consent column says how), and timetables (whole class from a start date; same clash and teacher rules as the screen; replaces only an unused version). Import flow: check writes nothing; import re-checks the same file inside a locked transaction and saves all or nothing, with audit rows.
- Phone: installable as an app (manifest + icons); compact filters fixed on small screens.
- Left: template downloads, upload route and import screen, setup script for a fresh real database (term, classes, schemes, first admin), demo-data guard for live messages.

**Progress:** Phase 9 done (2026-11-01).

- Security review: all 24 data-changing server actions check permission (directly or through a checking helper), every page that loads by id checks access, no raw SQL from input, 0 known vulnerable packages. Fixed: the IP used for rate limits came from a header the visitor can fake (now the rightmost `TRUSTED_PROXY_HOPS` entry); added security headers (no framing, nosniff, same-origin referrer, form-action self, HSTS in production, no X-Powered-By); staff idle sign-out (72 h).
- Audit log screen (admin / principal) with filters, change summary, full before/after and Excel. `audit_log` is append-only in the database (trigger).
- Backups: `db:backup` (pg_dump custom format, atomic write, header check, rotation, off-machine copy) and `db:restore-check` (restores into a scratch database and compares every key table). Verified: all rows restored.
- Health check `/api/health` (database + message-job lag). Friendly error pages that show a reference code instead of internals; custom not-found.
- Database pool: query and idle-transaction timeouts, connection timeout, and a handler so a dropped connection can't crash the app.
- Load test (`npm run load-test`): 40 users clicking with no pause for 60 s, 0 errors, ~46 pages/s on one process. Found: dashboard and attendance list re-planned every class's whole term on each load (~120 ms for the college); now remembered per class and redone only when a timetable or the calendar changes (p50 under load 1.6 s → 1.0 s; ~0.1 s under normal use).
- Not done here: server-side scheduled jobs are still started by Task Scheduler / cron (pg-boss not needed at this size).

**Progress:** Phase 8 done (2026-11-01).

- Excel (`/exports/<kind>`, same filters and permission as the screen, every download audited as EXPORT): attendance shortage list (college / department / semester), class attendance with exam eligibility by attendance + a by-subject sheet, monthly register in the book layout (one column per class: P, L, A, P*, E, A*, ?), class marks (summary + one sheet per subject with every test and its status), classes not entered, parent message delivery (up to 20,000 rows).
- Written by our own small .xlsx writer (`src/lib/xlsx.ts`, no dependency): title block, bold header with filter, frozen name columns, landscape fit-to-width printing with the header repeated. Text is never a formula. Files checked by opening them in Microsoft Excel.
- **PDF: decided against headless Chromium.** Every report screen has "Print / PDF"; a print stylesheet hides navigation and buttons and prints tables in full. The browser shapes Kannada correctly, and there is no 170 MB browser to install on the server. New printable student report card (attendance + published marks, signature lines); parents can print their child's page too. Server-side PDF (e.g. to email reports) can be added later if needed.
- Exam eligibility here is attendance only; the marks / condonation rules come with pass/fail later.

**Progress:** Phase 7 done (2026-11-01).

- Sign-in at `/parent`: register number + mobile number → 6-digit code on WhatsApp (SMS if the number isn't on WhatsApp) → 30-day session. Separate cookie (path `/parent`) and table (`parent_session`); staff sign-in is unaffected.
- The code is never stored: `parent_otp` keeps sha256(challenge + code), the challenge lives only in the parent's cookie. Valid 10 minutes, 5 tries, single use. The outbox row is logged with the code masked; the worker, webhook and "retry" never resend a login code.
- Wrong register number / phone pair looks exactly like a right one (same screen, every code "wrong"), so the portal can't be used to find out whose number is on record. Limits: 1 code per minute and 3 per 15 min per phone, 10 a day; 20 per 15 min per IP.
- The parent sees every child whose record has that number (siblings), looked up on every request: a number removed by the class teacher stops working at once. Only active / detained students.
- Shows attendance per subject (with "can miss N more" / "must attend the next N"), recent absences, **published marks only**, recent messages. Parents can switch to urgent messages only (opt-out, audited).
- Demo: mock sender shows the code on screen (development, or `PARENT_OTP_DEMO=yes`). Expired sessions / old codes are cleaned up by `npm run notify:run`.
- Fixes found: the SMS fallback was scheduled by wall clock instead of the run's time (a test failed depending on the hour); database test files now run one at a time.

**Progress:** Phase 5 done (2026-11-01).

- Three marks schemes as data (`assessment_scheme.formula`, `scheme_component`): main subject with theory final, main subject with practical final, minor (no final). Each subject picks one on the Subjects screen; it can't change once marks exist.
- Calculation in `src/lib/domain/marks.ts` (exact, in hundredths): CIE = sum ÷ 250 × 50, final ÷ 2, total = both. Not entered ≠ 0: results show "so far" (*) until every part is in.
- Entry: the part's teacher (theory tests + activity: theory teacher; practical tests: lab teacher); final exam: the same teacher (theory or lab); HOD and admin too. Whole-list save with version check, retry-safe id, browser draft. Test date required before submitting, never in the future.
- Workflow (decided 2026-11-07, no HOD approval): the subject teacher enters and saves (parents see nothing), then presses **Done – show to parents** once everyone has a mark, AB or MP; marks stay editable afterwards (parents see the correction, no new message; every change audited). HOD and admin can do the same.
- Publishing queues one message per student (in the same transaction): "marks published", or "low marks" when below the low-marks level in Settings. Includes internal marks so far. Reopen + republish does not message again.
- Views: subject results (each test, CIE /50, final /50, total), class marks sheet, student page, Reports → Low marks.
- Safety fix found while testing: a message with no text (e.g. a stale build that didn't know a message kind) is now impossible: rendering throws, the outbox refuses empty text (the publish rolls back), and the sender fails such a row instead of sending it.

**Progress:** Phase 6 done (2026-11-01).

- Built triggers: weekly summary (Sunday 17:00, Mon–Sat, catch-up until Tuesday 09:00, never stale), below warning / below minimum (once per drop, remembered in `student_alert_state`; a subject needs ≥ 8 counted classes before it can alert), absent N working days in a row (Settings; days with unentered classes never count as absent), absent all day (off), leave/OD approved (off, queued in the approval transaction), notices from principal/admin to college / department / class.
- On/off per trigger in Settings (`notification_setting`). Marks triggers wait for phase 5, OTP for phase 7.
- Consent required for every message (DPDP). Opt-out stops everything except shortage / consecutive-absence / eligibility / OTP. Same number saved twice = one message.
- Quiet hours 21:00–08:00 IST: messages wait until 08:00.
- Sender: claims rows with SKIP LOCKED, retries temporary errors (1/4/16/64 min, 5 tries), "not on WhatsApp" on a critical message → SMS copy. Stuck "sending" rows requeue after 10 min (at-least-once).
- Providers: mock (default), WhatsApp Cloud API (text messages; templates needed for production), SMS not configured yet. Test-mode allow-list `NOTIFY_ALLOWED_NUMBERS`.
- Webhook `/api/whatsapp/webhook`: signature-checked delivery statuses, forward-only.
- **[OPEN]** Kannada wording to be checked by college staff. Whether parents should get the day-absence alert.

**Progress:** Phase 4 done (2026-11-01).

- Percentages are never stored: every page computes them from the raw marks with the tested rules, so a corrected mark or leave notice shows at once. Unentered classes are left out and counted separately.
- Shortage rule used: **below the minimum in any subject** (theory + lab of a subject combined), per the default in §5.5 until the college confirms. Overall % is shown alongside.
- Standing is decided from the counts (attended × 100 ≥ min × counted), not from a rounded float.
- Student page: % per subject (theory, lab, total), "must attend the next N in a row" / "can miss N more", recent absences with leave/OD tags.
- Class page → Attendance %: every student × subject, date range filter, shortage/at-risk filter.
- Reports → Attendance shortage (class / department / college, filter by department, semester, level) and Not yet entered (per teacher, HOD/principal/admin only).
- Whole-college shortage list: ~0.5 s in a production build with full dummy data (21 classes, ~233k marks).

**Progress:** Phase 3 done (2026-11-01). How it behaves:

- Sessions are created from timetable + calendar on demand (attendance pages, dashboard) and by `npm run sessions:generate` nightly. Idempotent.
- Marking screen: everyone Present by default (students on approved leave/OD start Absent and show a hint); tap to toggle, small L for late; or type roll numbers from the book ("3, 12, 27", "5-8"). Where two students share a roll (detained student), both show and accept the 5-digit year+roll.
- Saves are all-or-nothing for the whole class list, idempotent (retry-safe id), and version-checked (two people saving at once: second is refused, marks kept as a draft on the phone to restore).
- Drafts survive reloads and lost connections (stored per class in the browser).
- Edit window (Settings, default 3 days): after it, teacher changes become requests with a reason; HOD/admin approves and they apply only if nothing changed since. HOD/admin may edit locked classes directly (audited).
- "Not held" with reason (removes marks, kept in audit); can be reopened.
- Leave/OD notices: class teacher records → HOD approves; HOD/admin entries are approved at once. Overlapping notices are blocked.

**Progress:** Phase 2 done (2026-11-01). Decisions taken while building it:

- **Own auth instead of Better Auth.** Staff already live in our `staff` table. Passwords use Node's built-in scrypt; sessions are random tokens stored only as SHA-256 hashes, 30-day cookies. Login is rate-limited (5 failures per phone / 30 per IP in 15 min) and always runs one hash check so timing doesn't reveal which phones exist. New staff and resets get a one-time temporary password and must change it at first sign-in. Fewer moving parts for a lecturer to maintain.
- **Next.js Cache Components turned off.** Every page is per-user and attendance must be live; pages render on each request.
- **Timetable versions lock** once any class is recorded against them. Changes go into a new version starting tomorrow or later. Clashes are blocked for the same batch, and for the same teacher across classes.
- **Calendar holiday/exam on a day with recorded attendance** needs explicit confirmation; those classes become CANCELLED (marks kept). Deleting the entry restores them.
- **Batch changes** start today or later (backdating would re-assign already-marked classes).
- Every change writes an audit log row in the same transaction.

Assumptions made while building (change when the college answers):

- Sem V specialization: one morning (P1–P4) and one afternoon (P5–P7) session per day.
- Lateral-entry register numbers: admission year of lateral entry + roll from 301 (e.g. `204CS26301`).
- Leave policy defaults: OD = present, medical/personal/other = absent (annotated).
- Max marks placeholders: CIE 50, SEE 100.
- Activity periods not tracked.

---

## 14. Open questions

From the college:

1. ~~Final internal mark formula~~ — answered, see §7. Still open: minor subject result out of 50 or 100.
2. ~~SEE ownership~~ — college staff enter SEE marks. Pass/fail rules, grade bands and credits: later.
3. ~~Max marks~~ — every CIE test and activity 50, SEE 100.
4. Sem V (specialization all day): how is attendance taken? One session per day, per period, or per module? Are there other specializations besides Cyber Security (students split by choice)?
5. Sem VI: classes, internship, or project? Attendance needed?
6. Attendance threshold 60%: per subject, overall, or both?
7. OD and medical leave: do they count as present, get excused, or stay absent?
8. Activity periods: track attendance?
9. How are students split into B1 / B2? (e.g. first half of roll numbers)
10. Students per class (intake): 60?
11. Instant alert for 3 consecutive absent days, or strictly weekly only?
12. Low-marks threshold for alert (e.g. below 40% of max)?
13. Does theory-only subject (EVS/Kannada/English) have a final exam?
14. ~~Will the maintaining lecturer prefer JavaScript/TypeScript or Python?~~ Decided: TypeScript stack (§12).
15. Lateral-entry students: what roll numbers do they get?
16. Are Maths, EVS and Kannada taught by a common Science & Humanities staff pool, or by each department's own staff?
17. Odd term real start and end dates for 2026-27, and the official holiday list.

Data to collect later: student list (reg no, name, parent phones, consent), subjects per dept/sem with codes, faculty list + phone, timetables for all depts.
