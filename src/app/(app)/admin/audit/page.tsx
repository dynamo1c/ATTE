import Link from "next/link";
import { ReportActions } from "@/components/report-actions";
import { FilterBar, FilterSelect } from "@/components/filters";
import { Card, Empty, Input, NoAccess, PageHeader, Table, Td, Th } from "@/components/ui";
import { changedFields } from "@/lib/audit-diff";
import { canViewAudit } from "@/lib/auth/permissions";
import { requireStaff } from "@/server/current";
import { listStaffNames } from "@/server/queries";
import { auditChoices, auditFilters, loadAudit } from "@/server/report-data";

export const metadata = { title: "Audit log · MEI Attendance" };

const PAGE = 100;

/** Screens to open for an audited thing, where one exists. */
const LINK: Record<string, (id: string) => string> = {
  student: (id) => `/students/${id}`,
  staff: (id) => `/staff/${id}`,
  course: (id) => `/courses/${id}`,
  class_session: (id) => `/attendance/${id}`,
};

export default async function AuditPage(props: PageProps<"/admin/audit">) {
  const me = await requireStaff();
  if (!canViewAudit(me.actor)) return <NoAccess what="the audit log" />;
  const sp = await props.searchParams;
  const f = auditFilters(sp);
  const [rows, choices, staff] = await Promise.all([loadAudit(f, PAGE + 1), auditChoices(), listStaffNames()]);
  const more = rows.length > PAGE;
  const shown = rows.slice(0, PAGE);
  const params = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ action: f.action, entity: f.entity, id: f.entityId, actor: f.actorId === null ? null : String(f.actorId), from: f.from, to: f.to, ...patch })) if (v) p.set(k, v);
    return p.toString();
  };

  return (
    <>
      <PageHeader
        section
        title="Audit log"
        subtitle="Every change, sign-in and download: who, when, what was there before and after. Rows can't be edited or deleted from the app."
        actions={<ReportActions excel={`/exports/audit?${params({})}`} print={false} />}
      />
      <FilterBar clearHref="/admin/audit" active={Boolean(f.action || f.entity || f.entityId || f.actorId !== null || f.from || f.to)}>
        <FilterSelect name="action" label="Action" value={f.action ?? ""} options={choices.actions.map((a) => ({ value: a, label: a }))} all="Any action" />
        <FilterSelect name="entity" label="Kind" value={f.entity ?? ""} options={choices.entities.map((e) => ({ value: e, label: e }))} all="Anything" />
        <FilterSelect name="actor" label="By" value={f.actorId === null ? "" : String(f.actorId)} options={[{ value: "none", label: "System / parent" }, ...staff.map((s) => ({ value: s.id, label: s.name }))]} all="Anyone" />
        <Input name="id" defaultValue={f.entityId ?? ""} placeholder="Record id" aria-label="Record id" inputMode="numeric" className="w-full sm:w-28" />
        <Input type="date" name="from" defaultValue={f.from ?? ""} aria-label="From" className="w-full sm:w-auto" />
        <Input type="date" name="to" defaultValue={f.to ?? ""} aria-label="To" className="w-full sm:w-auto" />
      </FilterBar>
      <Card>
        {shown.length === 0 ? (
          <Empty>No audit entry matches these filters.</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>Action</Th>
                <Th>What</Th>
                <Th>Change</Th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const changes = changedFields(r.before, r.after);
                const link = LINK[r.entity]?.(r.entity_id);
                return (
                  <tr key={r.id} className="align-top">
                    <Td className="whitespace-nowrap font-mono text-xs">{r.at}</Td>
                    <Td className="text-sm">{r.actor_name ?? <span className="text-slate-500">System / parent</span>}</Td>
                    <Td className="font-mono text-xs">{r.action}</Td>
                    <Td className="text-sm">
                      {r.entity}{" "}
                      {link ? (
                        <Link href={link} className="text-blue-700 hover:underline">
                          #{r.entity_id}
                        </Link>
                      ) : (
                        <span className="text-slate-500">#{r.entity_id}</span>
                      )}
                    </Td>
                    <Td className="max-w-xl text-xs">
                      {r.reason && <p className="mb-1 text-slate-800">Reason: {r.reason}</p>}
                      {changes.length > 0 && (
                        <ul className="space-y-0.5">
                          {changes.slice(0, 6).map((c) => (
                            <li key={c.field}>
                              <span className="text-slate-500">{c.field}:</span> <span className="text-red-800 line-through decoration-red-300">{c.before}</span> → <span className="text-green-800">{c.after}</span>
                            </li>
                          ))}
                          {changes.length > 6 && <li className="text-slate-500">…{changes.length - 6} more</li>}
                        </ul>
                      )}
                      {(r.before !== null || r.after !== null) && (
                        <details className="mt-1">
                          <summary className="cursor-pointer text-blue-700">Full record</summary>
                          <pre className="mt-1 max-h-64 overflow-auto rounded bg-slate-50 p-2 text-xs">{JSON.stringify({ before: r.before, after: r.after }, null, 1)}</pre>
                        </details>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
        {more && (
          <div className="mt-3 text-right">
            <Link href={`/admin/audit?${params({ before: String(shown[shown.length - 1].id) })}`} className="text-sm text-blue-700 hover:underline">
              Older entries
            </Link>
          </div>
        )}
      </Card>
    </>
  );
}
