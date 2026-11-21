/**
 * First-time setup of a REAL database (docs/PLAN.md §13 phase 10). Run once, after db:migrate:
 *
 *   npm run db:setup -- "THE information/setup.json"
 *
 * Creates college settings (demo_data = false), the period grid, leave policy, the academic year,
 * one term with its classes, departments, the marks schemes and the first admin, then prints the
 * admin's temporary password once. Staff, subjects and students come next with db:import.
 * Refuses to run on a database that already has a college. The config file holds real phone
 * numbers: keep it out of git (THE information/ is ignored).
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { createDb, createPool } from "./client";
import * as t from "./schema";
import { SCHEME_DEFS } from "./schemes";
import { generateTempPassword, hashPassword } from "@/lib/auth/password";
import { normalizeIndianMobile } from "@/lib/domain/phone";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
const hhmm = z.string().regex(/^\d{2}:\d{2}$/, "use HH:MM");
const deptCode = z.string().regex(/^[A-Z]{2}$/);

const Config = z.object({
  collegeCode: z.string().regex(/^\d{3}$/),
  collegeName: z.string().min(3),
  attendanceMinPct: z.number().min(0).max(100),
  attendanceWarnPct: z.number().min(0).max(100),
  periods: z.array(z.object({ label: z.string().min(1), startsAt: hhmm, endsAt: hhmm })).min(1),
  academicYear: z.object({ label: z.string().regex(/^\d{4}-\d{2}$/), startsOn: isoDate, endsOn: isoDate }),
  term: z.object({ kind: z.enum(["ODD", "EVEN"]), startsOn: isoDate, endsOn: isoDate }),
  departments: z.array(z.object({ code: deptCode, name: z.string().min(2) })).min(1),
  classes: z.array(z.object({ department: deptCode, semester: z.number().int().min(1).max(6) })).min(1),
  admin: z.object({ name: z.string().min(2), phone: z.string() }),
});

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Usage: npm run db:setup -- "path/to/setup.json"');
  const cfg = Config.parse(JSON.parse(readFileSync(file, "utf8")));
  const phone = normalizeIndianMobile(cfg.admin.phone);
  if (!phone.ok) throw new Error(`admin.phone: ${phone.error}`);
  const codes = new Set(cfg.departments.map((d) => d.code));
  for (const c of cfg.classes) if (!codes.has(c.department)) throw new Error(`Class ${c.department} ${c.semester}: department not in "departments".`);

  const password = generateTempPassword();
  const passwordHash = await hashPassword(password);
  const pool = createPool();
  try {
    const db = createDb(pool);
    await db.transaction(async (tx) => {
      const existing = await tx.select({ id: t.collegeSettings.id }).from(t.collegeSettings);
      if (existing.length) throw new Error("This database is already set up (college settings exist). Nothing changed.");

      await tx.insert(t.collegeSettings).values({
        id: 1,
        collegeCode: cfg.collegeCode,
        name: cfg.collegeName,
        attendanceMinPct: cfg.attendanceMinPct,
        attendanceWarnPct: cfg.attendanceWarnPct,
        demoData: false,
      });
      await tx.insert(t.period).values(cfg.periods.map((p, i) => ({ ordinal: i + 1, ...p })));
      await tx.insert(t.leavePolicy).values([
        { type: "MEDICAL", countsAs: "ABSENT" },
        { type: "ON_DUTY", countsAs: "PRESENT" },
        { type: "PERSONAL", countsAs: "ABSENT" },
        { type: "OTHER", countsAs: "ABSENT" },
      ]);
      const [year] = await tx.insert(t.academicYear).values(cfg.academicYear).returning();
      const [term] = await tx.insert(t.term).values({ academicYearId: year.id, ...cfg.term }).returning();
      const depts = await tx.insert(t.department).values(cfg.departments).returning();
      const deptId = new Map(depts.map((d) => [d.code, d.id]));
      await tx.insert(t.classGroup).values(cfg.classes.map((c) => ({ departmentId: deptId.get(c.department)!, termId: term.id, semester: c.semester })));

      for (const def of Object.values(SCHEME_DEFS)) {
        const [scheme] = await tx.insert(t.assessmentScheme).values({ name: def.name, formula: def.formula, note: def.note }).returning();
        await tx.insert(t.schemeComponent).values(def.parts.map((c, i) => ({ schemeId: scheme.id, ordinal: i + 1, ...c })));
      }

      const [admin] = await tx.insert(t.staff).values({ name: cfg.admin.name, phone: phone.value, designation: "Admin", passwordHash, mustChangePassword: true }).returning();
      await tx.insert(t.roleGrant).values({ staffId: admin.id, role: "ADMIN" });
      await tx.insert(t.auditLog).values({ actorStaffId: admin.id, action: "CREATE", entity: "setup", entityId: "1", after: { college: cfg.collegeName, term: `${cfg.academicYear.label} ${cfg.term.kind}`, classes: cfg.classes.length }, reason: "db:setup" });
      console.log(`Set up ${cfg.collegeName}: term ${cfg.academicYear.label} ${cfg.term.kind} (id ${term.id}), ${cfg.classes.length} classes, ${depts.length} departments.`);
    });
    console.log(`Admin sign-in: ${phone.value}  temporary password: ${password}  (shown once; change it at first sign-in)`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e instanceof z.ZodError ? z.prettifyError(e) : e instanceof Error ? e.message : e);
  process.exit(1);
});
