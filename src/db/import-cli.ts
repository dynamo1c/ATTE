/**
 * Import a staff / subjects / students / timetable sheet from the command line, with the same checks
 * as the import screen (src/server/import/run.ts). Acts as the first admin.
 *
 *   npm run db:import -- staff    "THE information/staff.csv"
 *   npm run db:import -- students "THE information/students.csv" --joined 2026-08-17
 *   npm run db:import -- timetable file.xlsx --from 2027-01-04
 *   ...add --apply to save (without it nothing is written). --term <id> picks a term (default: latest).
 *
 * Staff passwords for new accounts are printed once on apply.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { sql } from "drizzle-orm";
import { getDb } from "./client";
import { isImportKind, runImport } from "@/server/import/run";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const [kind, file] = process.argv.slice(2);
  if (!kind || !isImportKind(kind) || !file) throw new Error("Usage: npm run db:import -- <staff|subjects|students|timetable> <file> [--joined YYYY-MM-DD] [--from YYYY-MM-DD] [--term id] [--apply]");
  const db = getDb();

  const [admin] = (await db.execute<{ id: number; name: string; phone: string; designation: string | null; departmentId: number | null }>(sql`
    SELECT s.id, s.name, s.phone, s.designation, s.department_id AS "departmentId"
    FROM staff s JOIN role_grant g ON g.staff_id = s.id AND g.role = 'ADMIN' WHERE s.active ORDER BY s.id LIMIT 1`)).rows;
  if (!admin) throw new Error("No active admin. Run db:setup first.");
  const [term] = (await db.execute<{ id: number }>(arg("term") ? sql`SELECT id FROM term WHERE id = ${Number(arg("term"))}` : sql`SELECT id FROM term ORDER BY starts_on DESC LIMIT 1`)).rows;
  if (!term) throw new Error("Term not found.");
  const me = { ...admin, mustChangePassword: false, actor: { staffId: admin.id, grants: [{ role: "ADMIN" as const, departmentId: null, classGroupId: null }], teachingClassIds: [] } };

  const base = { kind, file: { name: basename(file), bytes: new Uint8Array(readFileSync(file)) }, termId: term.id, joinedOn: arg("joined"), effectiveFrom: arg("from") };
  const check = await runImport(me, { ...base, mode: "check" });
  if (!check.ok) throw new Error(check.error);
  for (const e of check.errors) console.log(`ERROR   line ${e.line}: ${e.message}`);
  for (const w of check.warnings) console.log(`warning line ${w.line}: ${w.message}`);
  for (const i of check.items.filter((x) => x.action !== "same")) console.log(`${i.action.padEnd(7)} line ${i.line}: ${i.label}${i.changes.length ? ` (${i.changes.join("; ")})` : ""}`);
  const c = check.counts;
  console.log(`\nCheck: ${c.create} new, ${c.update} changed, ${c.same} unchanged, ${check.errors.length} errors, ${check.warnings.length} warnings.`);
  if (check.errors.length) process.exit(1);
  if (!process.argv.includes("--apply")) return console.log("Nothing saved. Add --apply to save.");

  const done = await runImport(me, { ...base, mode: "apply", checked: { fingerprint: check.fingerprint, counts: `${c.create}/${c.update}/${c.same}` } });
  if (!done.ok) throw new Error(done.error);
  console.log(`Saved: ${done.counts.create} new, ${done.counts.update} changed.`);
  for (const p of done.passwords ?? []) console.log(`  ${p.name.padEnd(28)} ${p.phone}  temporary password: ${p.password}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
