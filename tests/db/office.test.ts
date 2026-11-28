/**
 * Office admissions against the seeded demo database: what admit / fill / update / undo write.
 * Every test runs in a rolled-back transaction, so demo data is never changed.
 */
import "dotenv/config";
import { eq, ne, sql, TransactionRollbackError } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createDb, createPool, type DbTx } from "@/db/client";
import { admission, auditLog, batchAssignment, classGroup, classMembership, course, examBackPaperStudent, examForm, examFormBackPaper, parentContact, student } from "@/db/schema";
import { loadExamForms } from "@/server/office-data";
import { addBackPaperStudentInTx, giveExamFormInTx, removeBackPaperStudentInTx, undoExamFormInTx, updateExamFormInTx } from "@/server/office-exam";
import { admitInTx, fillAdmissionInTx, setAdmissionItemInTx, undoAdmissionInTx, updateAdmissionInTx, type AdmitInput } from "@/server/office-admit";

const url = process.env.DATABASE_URL;
const pool = url ? createPool(url) : null;
afterAll(async () => pool?.end());

async function inRollback(fn: (tx: DbTx, ctx: { termId: number; staffId: number }) => Promise<void>) {
  const db = createDb(pool!);
  try {
    await db.transaction(async (tx) => {
      const { rows } = await pool!.query("SELECT (SELECT id FROM term ORDER BY starts_on DESC LIMIT 1) AS term_id, (SELECT id FROM staff ORDER BY id LIMIT 1) AS staff_id");
      await fn(tx, { termId: rows[0].term_id, staffId: rows[0].staff_id });
      tx.rollback();
    });
  } catch (e) {
    if (!(e instanceof TransactionRollbackError)) throw e;
  }
}

const base = (termId: number | null, over: Partial<AdmitInput> = {}): AdmitInput => ({
  termId,
  regNo: "204CS26901",
  name: "Arun K",
  gender: "MALE",
  dateOfBirth: "2010-05-01",
  entryRoute: "SSLC",
  category: "GM",
  batch: "B1",
  given: { sslcCard: true },
  feePaid: false,
  contact: null,
  ...over,
});

describe("office admissions", () => {
  it("admits an SSLC student into the CS Sem 1 class", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const r = await admitInTx(tx, base(termId, { contact: { relation: "FATHER", phone: "+919876543210", name: "Kumar", consent: true, consentMethod: "Signed admission form" } }), { id: staffId });
      expect(r.message).toBe("Admitted 204CS26901 Arun K to CS Sem 1.");
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      expect(s.lateralEntry).toBe(false);
      expect(s.admissionYear).toBe(2026);
      const [a] = await tx.select().from(admission).where(eq(admission.studentId, s.id));
      expect(a).toMatchObject({ sslcCard: "GIVEN", tc: "PENDING", medical: "PENDING", casteCert: null, qualifyingCard: null, feePaid: false });
      const [m] = await tx.select().from(classMembership).where(eq(classMembership.studentId, s.id));
      expect(m.termId).toBe(termId);
      expect((await tx.select().from(batchAssignment).where(eq(batchAssignment.membershipId, m.id)))[0].batch).toBe("B1");
      expect(await tx.select().from(parentContact).where(eq(parentContact.studentId, s.id))).toHaveLength(1);
      const logs = await tx.select().from(auditLog).where(eq(auditLog.entityId, String(s.id)));
      expect(logs.some((l) => l.action === "ADMIT")).toBe(true);
    });
  });

  it("sends an ITI student to Sem 3 as lateral entry with the qualifying card pending", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const r = await admitInTx(tx, base(termId, { entryRoute: "ITI", category: "SC" }), { id: staffId });
      expect(r.message).toContain("Sem 3");
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      expect(s.lateralEntry).toBe(true);
      const [a] = await tx.select().from(admission).where(eq(admission.studentId, s.id));
      expect(a.qualifyingCard).toBe("PENDING");
      expect(a.casteCert).toBe("PENDING");
    });
  });

  it("refuses a second admit with the same register number", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      await admitInTx(tx, base(termId), { id: staffId });
      await expect(admitInTx(tx, base(termId), { id: staffId })).rejects.toThrow(/already/i);
      expect(await tx.select().from(student).where(eq(student.regNo, "204CS26901"))).toHaveLength(1);
    });
  });

  it("refuses an unknown department, a bad reg no and a missing term", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      await expect(admitInTx(tx, base(termId, { regNo: "204ZZ26001" }), { id: staffId })).rejects.toThrow(/department/i);
      await expect(admitInTx(tx, base(termId, { regNo: "nonsense" }), { id: staffId })).rejects.toThrow(/Register number/);
      await expect(admitInTx(tx, base(null), { id: staffId })).rejects.toThrow(/term/i);
    });
  });

  it("fills and updates admission details; route change across lateral is refused", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      await admitInTx(tx, base(termId), { id: staffId });
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      const me = { id: staffId };
      await expect(updateAdmissionInTx(tx, { studentId: s.id, entryRoute: "ITI", category: "GM", given: {}, feePaid: false }, me)).rejects.toThrow(/lateral|first-year/i);
      await updateAdmissionInTx(tx, { studentId: s.id, entryRoute: "CBSE", category: "2A", given: { tc: true, casteCert: true }, feePaid: true }, me);
      const [a] = await tx.select().from(admission).where(eq(admission.studentId, s.id));
      expect(a).toMatchObject({ entryRoute: "CBSE", category: "2A", sslcCard: "PENDING", tc: "GIVEN", casteCert: "GIVEN", feePaid: true });
      await updateAdmissionInTx(tx, { studentId: s.id, entryRoute: "CBSE", category: "GM", given: {}, feePaid: true }, me);
      expect((await tx.select().from(admission).where(eq(admission.studentId, s.id)))[0].casteCert).toBeNull();

      // A student with no admission yet (e.g. imported) can have it filled in once.
      await tx.delete(admission).where(eq(admission.studentId, s.id));
      await expect(fillAdmissionInTx(tx, { studentId: s.id, entryRoute: "PUC", category: "GM", given: {}, feePaid: false }, me)).rejects.toThrow(/first-year|lateral/i);
      await fillAdmissionInTx(tx, { studentId: s.id, entryRoute: "ICSE", category: "GM", given: {}, feePaid: false }, me);
      await expect(fillAdmissionInTx(tx, { studentId: s.id, entryRoute: "ICSE", category: "GM", given: {}, feePaid: false }, me)).rejects.toThrow(/already/i);
    });
  });

  it("undo refuses a student that has no admission row", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      await admitInTx(tx, base(termId), { id: staffId });
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      await tx.delete(admission).where(eq(admission.studentId, s.id));
      await expect(undoAdmissionInTx(tx, { studentId: s.id }, { id: staffId })).rejects.toThrow(/nothing to undo/);
      expect(await tx.select().from(student).where(eq(student.id, s.id))).toHaveLength(1);
    });
  });

  it("undo removes every row; refused once an exam form exists", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const me = { id: staffId };
      await admitInTx(tx, base(termId, { contact: { relation: "MOTHER", phone: "+919876543211", name: null, consent: false, consentMethod: null } }), me);
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      await undoAdmissionInTx(tx, { studentId: s.id }, me);
      expect(await tx.select().from(student).where(eq(student.id, s.id))).toHaveLength(0);
      expect(await tx.select().from(admission).where(eq(admission.studentId, s.id))).toHaveLength(0);
      expect(await tx.select().from(classMembership).where(eq(classMembership.studentId, s.id))).toHaveLength(0);
      expect(await tx.select().from(parentContact).where(eq(parentContact.studentId, s.id))).toHaveLength(0);

      await admitInTx(tx, base(termId), me);
      const [s2] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      await tx.insert(examForm).values({ termId, studentId: s2.id, crn: "ABC123", givenOn: "2026-11-20", recordedBy: staffId });
      await expect(undoAdmissionInTx(tx, { studentId: s2.id }, me)).rejects.toThrow(/already has records/);
      expect(await tx.select().from(student).where(eq(student.id, s2.id))).toHaveLength(1);
    });
  });

  it("undo of an imported student who was filled in removes only the admission row", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { staffId }) => {
      const me = { id: staffId };
      // An imported student: created without the admit screen, then filled in.
      const [dept] = await tx.select({ id: classGroup.departmentId }).from(classGroup).limit(1);
      const [s] = await tx.insert(student).values({ regNo: "204CS25999", name: "Imported", departmentId: dept.id, admissionYear: 2025, lateralEntry: false }).returning();
      await fillAdmissionInTx(tx, { studentId: s.id, entryRoute: "SSLC", category: "GM", given: {}, feePaid: false }, me);
      const r = await undoAdmissionInTx(tx, { studentId: s.id }, me);
      expect(r.message).toBe("Admission details removed.");
      expect(await tx.select().from(student).where(eq(student.id, s.id))).toHaveLength(1);
      expect(await tx.select().from(admission).where(eq(admission.studentId, s.id))).toHaveLength(0);
    });
  });

  it("setAdmissionItem changes one item only and refuses a document that is not needed", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const me = { id: staffId };
      await admitInTx(tx, base(termId), me);
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS26901"));
      await setAdmissionItemInTx(tx, { studentId: s.id, field: "tc", given: true }, me);
      await setAdmissionItemInTx(tx, { studentId: s.id, field: "medical", given: true }, me);
      const [a] = await tx.select().from(admission).where(eq(admission.studentId, s.id));
      expect(a).toMatchObject({ sslcCard: "GIVEN", tc: "GIVEN", medical: "GIVEN", feePaid: false });
      await setAdmissionItemInTx(tx, { studentId: s.id, field: "feePaid", given: true }, me);
      expect((await tx.select().from(admission).where(eq(admission.studentId, s.id)))[0].feePaid).toBe(true);
      await expect(setAdmissionItemInTx(tx, { studentId: s.id, field: "casteCert", given: true }, me)).rejects.toThrow(/not needed/);
    });
  });
});

describe("office exam forms", () => {
  /** Two students of one class this term plus two courses of their department. */
  async function setup(tx: DbTx, termId: number) {
    const rows = await tx
      .select({ studentId: classMembership.studentId, membershipId: classMembership.id, departmentId: classGroup.departmentId, semester: classGroup.semester })
      .from(classMembership)
      .innerJoin(classGroup, eq(classGroup.id, classMembership.classGroupId))
      .where(eq(classMembership.termId, termId));
    const { departmentId, semester } = rows[0];
    const mates = rows.filter((r) => r.departmentId === departmentId && r.semester === semester);
    const courses = await tx.select({ id: course.id }).from(course).where(eq(course.departmentId, departmentId)).limit(2);
    return { a: mates[0], b: mates[1], departmentId, semester, courseIds: courses.map((c) => c.id) };
  }
  const form = (termId: number, studentId: number, over = {}) => ({ termId, studentId, crn: "ab 123456", givenOn: "2026-11-20", backPaperCourseIds: [] as number[], ...over });

  it("gives a form with a normalised CRN, refuses a reused CRN and a second form", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const me = { id: staffId };
      const { a, b } = await setup(tx, termId);
      await giveExamFormInTx(tx, form(termId, a.studentId), me);
      const [row] = await tx.select().from(examForm).where(eq(examForm.studentId, a.studentId));
      expect(row.crn).toBe("AB123456");
      await expect(giveExamFormInTx(tx, form(termId, b.studentId), me)).rejects.toThrow(/CRN is already used/);
      await expect(giveExamFormInTx(tx, form(termId, a.studentId, { crn: "ZZ999999" }), me)).rejects.toThrow(/already/i);
      await expect(giveExamFormInTx(tx, form(termId, b.studentId, { crn: "bad" }), me)).rejects.toThrow(/CRN/);
      await expect(giveExamFormInTx(tx, form(termId, b.studentId, { crn: "ZZ999999", givenOn: "2999-01-01" }), me)).rejects.toThrow(/future/i);
    });
  });

  it("keeps back papers on a form, replaces them on update, deletes them on undo", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const me = { id: staffId };
      const { a, courseIds } = await setup(tx, termId);
      await giveExamFormInTx(tx, form(termId, a.studentId, { backPaperCourseIds: courseIds }), me);
      const [f] = await tx.select().from(examForm).where(eq(examForm.studentId, a.studentId));
      expect(await tx.select().from(examFormBackPaper).where(eq(examFormBackPaper.examFormId, f.id))).toHaveLength(courseIds.length);
      await updateExamFormInTx(tx, { id: f.id, crn: "NEW123456", givenOn: "2026-11-21", backPaperCourseIds: [courseIds[0]] }, me);
      expect(await tx.select().from(examFormBackPaper).where(eq(examFormBackPaper.examFormId, f.id))).toHaveLength(1);
      await undoExamFormInTx(tx, { id: f.id }, me);
      expect(await tx.select().from(examForm).where(eq(examForm.id, f.id))).toHaveLength(0);
      expect(await tx.select().from(examFormBackPaper).where(eq(examFormBackPaper.examFormId, f.id))).toHaveLength(0);
    });
  });

  it("adds a back-paper student: unknown reg no needs a name and becomes ALUMNI; class members are refused", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const me = { id: staffId };
      const { a } = await setup(tx, termId);
      const [inClass] = await tx.select().from(student).where(eq(student.id, a.studentId));
      await expect(addBackPaperStudentInTx(tx, { termId, regNo: inClass.regNo, name: null }, me)).rejects.toThrow(/this term/i);
      await expect(addBackPaperStudentInTx(tx, { termId, regNo: "204CS20901", name: null }, me)).rejects.toMatchObject({ fieldErrors: { name: expect.any(Array) } });
      await addBackPaperStudentInTx(tx, { termId, regNo: "204CS20901", name: "Old Student" }, me);
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS20901"));
      expect(s).toMatchObject({ status: "ALUMNI", admissionYear: 2020, name: "Old Student" });
      expect(await tx.select().from(classMembership).where(eq(classMembership.studentId, s.id))).toHaveLength(0);
      expect(await tx.select().from(admission).where(eq(admission.studentId, s.id))).toHaveLength(0);
      expect((await loadExamForms(termId, s.departmentId, "BACK", tx)).map((r) => r.regNo)).toContain("204CS20901");

      // A back-paper-only student needs at least one back paper.
      const [csCourse] = await tx.select({ id: course.id }).from(course).where(eq(course.departmentId, s.departmentId)).limit(1);
      await expect(giveExamFormInTx(tx, form(termId, s.id), me)).rejects.toThrow(/back paper/i);
      await giveExamFormInTx(tx, form(termId, s.id, { backPaperCourseIds: [csCourse.id, csCourse.id] }), me);
      await expect(removeBackPaperStudentInTx(tx, { termId, studentId: s.id }, me)).rejects.toThrow(/form/i);
    });
  });

  it("refuses back papers from another department", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const { a, departmentId } = await setup(tx, termId);
      const [foreign] = await tx.select({ id: course.id }).from(course).where(ne(course.departmentId, departmentId)).limit(1);
      expect(foreign).toBeDefined();
      await expect(giveExamFormInTx(tx, form(termId, a.studentId, { backPaperCourseIds: [foreign.id] }), { id: staffId })).rejects.toThrow(/department/i);
    });
  });

  it("removes a back-paper student with no form; a student not on the list cannot be given a form", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const me = { id: staffId };
      await addBackPaperStudentInTx(tx, { termId, regNo: "204CS20902", name: "Old Two" }, me);
      const [s] = await tx.select().from(student).where(eq(student.regNo, "204CS20902"));
      await removeBackPaperStudentInTx(tx, { termId, studentId: s.id }, me);
      expect(await tx.select().from(examBackPaperStudent).where(eq(examBackPaperStudent.studentId, s.id))).toHaveLength(0);
      await expect(giveExamFormInTx(tx, form(termId, s.id), me)).rejects.toThrow(/isn't on this term's list/);
    });
  });

  it("lists a class's students, leaving out one who left without a form", async (ctx) => {
    if (!pool) ctx.skip();
    await inRollback(async (tx, { termId, staffId }) => {
      const { a, b, departmentId, semester } = await setup(tx, termId);
      const regNos = async () => (await loadExamForms(termId, departmentId, semester, tx)).map((r) => r.regNo);
      const [sa] = await tx.select().from(student).where(eq(student.id, a.studentId));
      const [sb] = await tx.select().from(student).where(eq(student.id, b.studentId));
      expect(await regNos()).toEqual(expect.arrayContaining([sa.regNo, sb.regNo]));
      await tx.update(classMembership).set({ leftOn: sql`joined_on` }).where(eq(classMembership.id, a.membershipId));
      expect(await regNos()).not.toContain(sa.regNo);
      await giveExamFormInTx(tx, form(termId, a.studentId), { id: staffId });
      const row = (await loadExamForms(termId, departmentId, semester, tx)).find((r) => r.regNo === sa.regNo);
      expect(row?.form?.crn).toBe("AB123456");
    });
  });
});
