import { sql } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/db/client";
import { FilterBar, FilterCheck, FilterSearch, FilterSelect } from "@/components/filters";
import { Card, Empty, LinkButton, NoAccess, PageHeader, Table, Td, Th } from "@/components/ui";
import { ROLE_LABEL, canAddStaff, canViewStaffList, type Role } from "@/lib/auth/permissions";
import { formatIndianMobile } from "@/lib/domain/phone";
import { requireStaff } from "@/server/current";
import { listDepartments } from "@/server/queries";

export const metadata = { title: "Staff · MEI Attendance" };

export default async function StaffPage(props: PageProps<"/staff">) {
  const me = await requireStaff();
  if (!canViewStaffList(me.actor)) return <NoAccess what="the staff list" />;
  const sp = await props.searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const deptParam = typeof sp.dept === "string" ? sp.dept : "";
  const showInactive = sp.inactive === "1";

  const departments = await listDepartments();
  const deptFilter = deptParam === "common" ? "common" : departments.find((d) => String(d.id) === deptParam)?.id ?? null;

  const conds = [sql`true`];
  if (deptFilter === "common") conds.push(sql`s.department_id IS NULL`);
  else if (deptFilter) conds.push(sql`s.department_id = ${deptFilter}`);
  if (!showInactive) conds.push(sql`s.active`);
  if (q) {
    const digits = q.replace(/\D/g, "");
    conds.push(digits.length >= 4 ? sql`(s.name ILIKE ${`%${q}%`} OR s.phone LIKE ${`%${digits}%`})` : sql`s.name ILIKE ${`%${q}%`}`);
  }

  const { rows } = await getDb().execute<{ id: number; name: string; phone: string; designation: string | null; dept: string | null; active: boolean; roles: Role[] | null }>(sql`
    SELECT s.id, s.name, s.phone, s.designation, d.code AS dept, s.active,
           -- ::text[] because node-postgres can't parse arrays of custom enum types.
           (SELECT array_agg(DISTINCT g.role::text ORDER BY g.role::text) FROM role_grant g WHERE g.staff_id = s.id)::text[] AS roles
    FROM staff s LEFT JOIN department d ON d.id = s.department_id
    WHERE ${sql.join(conds, sql` AND `)}
    ORDER BY d.code NULLS LAST, s.name
    LIMIT 500
  `);

  const active = Boolean(q || deptParam || showInactive);
  const deptOptions = [...departments.map((d) => ({ value: String(d.id), label: d.code })), { value: "common", label: "Common pool" }];

  return (
    <>
      <PageHeader section title="Staff" actions={canAddStaff(me.actor) && <LinkButton href="/staff/new">Add staff</LinkButton>} />
      <FilterBar clearHref="/staff" active={active} count={`${rows.length} staff`}>
        <FilterSearch value={q} placeholder="Name or phone" />
        <FilterSelect name="dept" label="Department" value={deptParam} options={deptOptions} all="All departments" />
        <FilterCheck name="inactive" label="Include inactive" checked={showInactive} />
      </FilterBar>
      <Card>
        {rows.length === 0 ? (
          <Empty>{active ? "No staff match these filters." : "No staff yet."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Mobile</Th>
                <Th>Dept</Th>
                <Th>Designation</Th>
                <Th>Roles</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <Td>
                    <Link href={`/staff/${s.id}`} className={`font-medium hover:underline ${s.active ? "text-blue-700" : "text-slate-500 line-through"}`}>
                      {s.name}
                    </Link>
                    {!s.active && <span className="ml-2 text-sm text-slate-600">inactive</span>}
                  </Td>
                  <Td className="tabular-nums">
                    <a href={`tel:${s.phone}`} className="text-slate-800 hover:underline">
                      {formatIndianMobile(s.phone)}
                    </a>
                  </Td>
                  <Td cell="status">
                    <span className="code text-slate-700">{s.dept ?? "Common"}</span>
                  </Td>
                  <Td>{s.designation}</Td>
                  <Td>{(s.roles ?? []).map((r) => ROLE_LABEL[r]).join(" · ")}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
