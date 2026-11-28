import "server-only";
/** Read side of the Office screens: who has given which admission documents. */
import { and, asc, desc, eq, inArray, isNotNull, isNull, or, type SQL } from "drizzle-orm";
import { getDb, type DbOrTx } from "@/db/client";
import { academicYear, admission, auditLog, classGroup, classMembership, course, department, examBackPaperStudent, examForm, examFormBackPaper, student, term } from "@/db/schema";
import { pendingItems, type Category, type DocKey, type DocStatus, type EntryRoute } from "@/lib/domain/admission";

export type AdmissionRow = {
  studentId: number;
  regNo: string;
  name: string;
  /** null for a student who joined before the office screens (no admission details yet). */
  route: EntryRoute | null;
  category: Category | null;
  feePaid: boolean;
  docs: Partial<Record<DocKey, DocStatus | null>>;
  pending: string[];
  /** The office created this student on the admit screen (not imported), so Undo may remove them completely. */
  admittedHere: boolean;
};

type Scope = number[] | "ALL";
const inScope = (scope: Scope, departmentId: number) => scope === "ALL" || scope.includes(departmentId);

async function query(where: SQL | undefined) {
  const rows = await getDb()
    .select({ s: student, a: admission })
    .from(student)
    .leftJoin(admission, eq(admission.studentId, student.id))
    .where(and(inArray(student.status, ["ACTIVE", "DETAINED"]), where))
    .orderBy(asc(student.regNo));
  return rows.map(({ s, a }): AdmissionRow & { year: number } => ({
    admittedHere: false,
    year: s.admissionYear,
    studentId: s.id,
    regNo: s.regNo,
    name: s.name,
    route: a?.entryRoute ?? null,
    category: a?.category ?? null,
    feePaid: a?.feePaid ?? false,
    docs: a ? { sslcCard: a.sslcCard, tc: a.tc, medical: a.medical, casteCert: a.casteCert, qualifyingCard: a.qualifyingCard } : {},
    pending: a ? pendingItems({ route: a.entryRoute, category: a.category, feePaid: a.feePaid, sslcCard: a.sslcCard, tc: a.tc, medical: a.medical, casteCert: a.casteCert, qualifyingCard: a.qualifyingCard }) : [],
  }));
}

/** Departments this person may open. */
export async function loadOfficeDepartments(scope: Scope) {
  if (scope !== "ALL" && scope.length === 0) return [];
  const all = await getDb().select().from(department).orderBy(asc(department.code));
  return scope === "ALL" ? all : all.filter((d) => scope.includes(d.id));
}

/** Students admitted to a department in one year, with what is still pending. */
export async function loadAdmissions(scope: Scope, departmentId: number, year: number): Promise<AdmissionRow[]> {
  if (!inScope(scope, departmentId)) return [];
  const rows = await query(and(eq(student.departmentId, departmentId), eq(student.admissionYear, year)));
  if (rows.length === 0) return rows;
  const admitted = await getDb()
    .select({ id: auditLog.entityId })
    .from(auditLog)
    .where(and(eq(auditLog.action, "ADMIT"), eq(auditLog.entity, "student"), inArray(auditLog.entityId, rows.map((r) => String(r.studentId)))));
  const here = new Set(admitted.map((a) => a.id));
  return rows.map((r) => ({ ...r, admittedHere: here.has(String(r.studentId)) }));
}

/** Admission years of a department, newest first. Counts cover students WITH admission details; `without` counts the rest (never treated as pending). */
export async function loadAdmissionYears(departmentId: number) {
  const years = new Map<number, { year: number; total: number; complete: number; without: number }>();
  for (const r of await query(eq(student.departmentId, departmentId))) {
    const y = years.get(r.year) ?? { year: r.year, total: 0, complete: 0, without: 0 };
    if (r.route === null) y.without++;
    else y.total++;
    if (r.route !== null && r.pending.length === 0) y.complete++;
    years.set(r.year, y);
  }
  return [...years.values()].sort((a, b) => b.year - a.year);
}

/** Students with something still pending, over the departments in scope (landing page headline). */
export async function countPendingAdmissions(scope: Scope): Promise<number> {
  if (scope !== "ALL" && scope.length === 0) return 0;
  const rows = await query(scope === "ALL" ? undefined : inArray(student.departmentId, scope));
  return rows.filter((r) => r.pending.length > 0).length;
}

// ---------------------------------------------------------------------------
// Exam forms
// ---------------------------------------------------------------------------

export type ExamFormRow = {
  studentId: number;
  regNo: string;
  name: string;
  form: { id: number; crn: string; givenOn: string; backPapers: { courseId: number; code: string; shortName: string }[] } | null;
};

const ON_ROLL = ["ACTIVE", "DETAINED"] as const;

/** A student shows in a class if still in it, or if they left but already handed in a form. */
const stillCounts = or(isNull(classMembership.leftOn), isNotNull(examForm.id));

/** Students of one department's semester (or the back-paper list) for a term, each with their form if any. */
export async function loadExamForms(termId: number, departmentId: number, semester: number | "BACK", db: DbOrTx = getDb()): Promise<ExamFormRow[]> {
  const formJoin = and(eq(examForm.studentId, student.id), eq(examForm.termId, termId));
  const base = db.select({ s: student, f: examForm }).from(student);
  const rows =
    semester === "BACK"
      ? await base
          .innerJoin(examBackPaperStudent, and(eq(examBackPaperStudent.studentId, student.id), eq(examBackPaperStudent.termId, termId)))
          .leftJoin(examForm, formJoin)
          .where(eq(student.departmentId, departmentId))
          .orderBy(asc(student.regNo))
      : await base
          .innerJoin(classMembership, and(eq(classMembership.studentId, student.id), eq(classMembership.termId, termId)))
          .innerJoin(classGroup, and(eq(classGroup.id, classMembership.classGroupId), eq(classGroup.departmentId, departmentId), eq(classGroup.semester, semester)))
          .leftJoin(examForm, formJoin)
          .where(and(inArray(student.status, [...ON_ROLL]), stillCounts))
          .orderBy(asc(student.regNo));

  const formIds = rows.flatMap((r) => (r.f ? [r.f.id] : []));
  const papers = formIds.length
    ? await db
        .select({ formId: examFormBackPaper.examFormId, courseId: course.id, code: course.code, shortName: course.shortName })
        .from(examFormBackPaper)
        .innerJoin(course, eq(course.id, examFormBackPaper.courseId))
        .where(inArray(examFormBackPaper.examFormId, formIds))
        .orderBy(asc(course.code))
    : [];
  return rows.map(({ s, f }) => ({
    studentId: s.id,
    regNo: s.regNo,
    name: s.name,
    form: f ? { id: f.id, crn: f.crn, givenOn: f.givenOn, backPapers: papers.filter((p) => p.formId === f.id).map(({ courseId, code, shortName }) => ({ courseId, code, shortName })) } : null,
  }));
}

/** Given / total per department and semester (or "BACK") for the term, for the browse-down screens. */
export async function loadExamCounts(termId: number, db: DbOrTx = getDb()) {
  const formJoin = and(eq(examForm.studentId, student.id), eq(examForm.termId, termId));
  const classRows = await db
    .select({ departmentId: classGroup.departmentId, semester: classGroup.semester, formId: examForm.id })
    .from(classMembership)
    .innerJoin(student, eq(student.id, classMembership.studentId))
    .innerJoin(classGroup, eq(classGroup.id, classMembership.classGroupId))
    .leftJoin(examForm, formJoin)
    .where(and(eq(classMembership.termId, termId), inArray(student.status, [...ON_ROLL]), stillCounts));
  const backRows = await db
    .select({ departmentId: student.departmentId, formId: examForm.id })
    .from(examBackPaperStudent)
    .innerJoin(student, eq(student.id, examBackPaperStudent.studentId))
    .leftJoin(examForm, formJoin)
    .where(eq(examBackPaperStudent.termId, termId));

  const counts = new Map<string, { departmentId: number; semester: number | "BACK"; given: number; total: number }>();
  for (const r of [...classRows, ...backRows.map((b) => ({ ...b, semester: "BACK" as const }))]) {
    const key = `${r.departmentId}-${r.semester}`;
    const c = counts.get(key) ?? { departmentId: r.departmentId, semester: r.semester, given: 0, total: 0 };
    c.total++;
    if (r.formId !== null) c.given++;
    counts.set(key, c);
  }
  return [...counts.values()];
}

/** Every term, newest first, with a plain label like "2026-27 ODD". */
export async function loadOfficeTerms() {
  const rows = await getDb()
    .select({ id: term.id, label: academicYear.label, kind: term.kind })
    .from(term)
    .innerJoin(academicYear, eq(academicYear.id, term.academicYearId))
    .orderBy(desc(term.startsOn));
  return rows.map((t) => ({ id: t.id, label: `${t.label} ${t.kind}` }));
}

/** Subjects of a department, for the back-paper tick boxes. */
export async function loadDepartmentCourses(departmentId: number) {
  return getDb()
    .select({ id: course.id, semester: course.semester, code: course.code, shortName: course.shortName })
    .from(course)
    .where(eq(course.departmentId, departmentId))
    .orderBy(asc(course.semester), asc(course.code));
}
