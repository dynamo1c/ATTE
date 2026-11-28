import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Badge, Card, Empty, LinkButton, NoAccess, PageHeader, RowLink, StatusCell, Table, Td, Th } from "@/components/ui";
import { canManageOffice, canViewOffice, officeDepartmentScope } from "@/lib/auth/permissions";
import { CATEGORY_LABEL, DOC_LABEL, ENTRY_ROUTE_LABEL, type DocKey } from "@/lib/domain/admission";
import { requireStaff } from "@/server/current";
import { loadAdmissions, loadAdmissionYears, loadOfficeDepartments, type AdmissionRow } from "@/server/office-data";
import { parseId } from "@/server/queries";
import { setAdmissionItem, undoAdmission } from "./actions";

export const metadata = { title: "Admissions · MEI Attendance" };

const DOCS = Object.keys(DOC_LABEL) as DocKey[];

export default async function AdmissionsPage(props: PageProps<"/office/admissions">) {
  const me = await requireStaff();
  const scope = officeDepartmentScope(me.actor);
  const departments = await loadOfficeDepartments(scope);
  if (departments.length === 0) return <NoAccess what="admissions" />;
  const sp = await props.searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const canManage = canManageOffice(me.actor);
  const newButton = canManage && (
    <LinkButton href="/office/admissions/new" size="sm">
      New admission
    </LinkButton>
  );

  // Step 1: department. A person with one department goes straight in.
  const deptId = parseId(one("dept")) ?? (departments.length === 1 ? departments[0].id : null);
  const dept = departments.find((d) => d.id === deptId);
  if (!dept) {
    return (
      <>
        <PageHeader title="Admissions" back={{ href: "/office", label: "Office" }} actions={newButton} />
        <Card flush>
          {departments.map((d) => (
            <RowLink key={d.id} href={`/office/admissions?dept=${d.id}`}>
              <span className="font-medium">{d.code}</span> <span className="text-slate-600">{d.name}</span>
            </RowLink>
          ))}
        </Card>
      </>
    );
  }
  if (!canViewOffice(me.actor, dept.id)) return <NoAccess what="this department's admissions" />;

  // Step 2: admission year.
  const year = parseId(one("year"));
  if (!year) {
    const years = await loadAdmissionYears(dept.id);
    return (
      <>
        <PageHeader title={`${dept.code} admissions`} back={departments.length > 1 ? { href: "/office/admissions", label: "Departments" } : { href: "/office", label: "Office" }} actions={newButton} />
        <Card flush>
          {years.length === 0 && <Empty>No students admitted to {dept.code} yet.</Empty>}
          {years.map((y) => (
            <RowLink
              key={y.year}
              href={`/office/admissions?dept=${dept.id}&year=${y.year}`}
              status={y.total === 0 ? <StatusCell>None</StatusCell> : <StatusCell tone={y.complete === y.total ? "green" : "amber"}>{y.total - y.complete === 0 ? "Done" : `${y.total - y.complete} left`}</StatusCell>}
            >
              <span className="font-medium">
                {dept.code} {y.year}
              </span>
              <span className="text-slate-600">
                {" "}
                · {y.complete} of {y.total} complete{y.without > 0 && `, ${y.without} without details`}
              </span>
            </RowLink>
          ))}
        </Card>
      </>
    );
  }

  // Step 3: the year's students.
  const pendingOnly = one("pending") === "1";
  const all = await loadAdmissions(scope, dept.id, year);
  const withDetails = all.filter((r) => r.route !== null);
  const complete = withDetails.filter((r) => r.pending.length === 0).length;
  const without = all.length - withDetails.length;
  const rows = pendingOnly ? all.filter((r) => r.pending.length > 0) : all;
  const base = `/office/admissions?dept=${dept.id}&year=${year}`;

  return (
    <>
      <PageHeader
        title={`${dept.code} ${year}`}
        subtitle={`${complete} of ${withDetails.length} complete${without > 0 ? `, ${without} without details` : ""}`}
        back={{ href: `/office/admissions?dept=${dept.id}`, label: `${dept.code} years` }}
        actions={
          <>
            <LinkButton href={pendingOnly ? base : `${base}&pending=1`} variant="secondary" size="sm">
              {pendingOnly ? "Show everyone" : "Pending only"}
            </LinkButton>
            {newButton}
          </>
        }
      />
      <Card flush>
        {rows.length === 0 ? (
          <Empty>{pendingOnly ? "Nothing pending. Every admission is complete." : "No students admitted this year."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Joined as</Th>
                {DOCS.map((k) => (
                  <Th key={k}>{DOC_LABEL[k]}</Th>
                ))}
                <Th>Fee</Th>
                {canManage && <Th>
                  <span className="sr-only">Undo</span>
                </Th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                r.route === null ? (
                  <tr key={r.studentId}>
                    <Td colSpan={canManage ? 9 : 8}>
                      <Link href={`/students/${r.studentId}`} className="font-medium text-blue-700 hover:underline">
                        {r.name}
                      </Link>
                      <span className="ml-2 font-mono text-xs text-slate-600">{r.regNo}</span>
                      <span className="ml-2"><Badge>No details yet</Badge></span>
                      {canManage && (
                        <Link href={`/students/${r.studentId}`} className="ml-3 text-sm font-medium text-blue-700 hover:underline">
                          Fill in details
                        </Link>
                      )}
                    </Td>
                  </tr>
                ) : (
                <tr key={r.studentId}>
                  <Td>
                    <Link href={`/students/${r.studentId}`} className="font-medium text-blue-700 hover:underline">
                      {r.name}
                    </Link>
                    <div className="font-mono text-xs text-slate-600">{r.regNo}</div>
                  </Td>
                  <Td>{`${ENTRY_ROUTE_LABEL[r.route]} · ${CATEGORY_LABEL[r.category!]}`}</Td>
                  {DOCS.map((k) => (
                    <Td key={k} label={DOC_LABEL[k]}>
                      {r.docs[k] == null ? <span className="text-slate-500">Not needed</span> : <Toggle row={r} field={k} canManage={canManage} />}
                    </Td>
                  ))}
                  <Td label="Fee"><Toggle row={r} field="feePaid" canManage={canManage} /></Td>
                  {canManage && (
                    <Td>
                      <ActionForm action={undoAdmission} confirm={r.admittedHere ? `Undo the admission of ${r.name} (${r.regNo})? The student is removed completely.` : `Remove the admission details of ${r.name} (${r.regNo})? Only the admission details are removed; the student stays.`}>
                        <input type="hidden" name="studentId" value={r.studentId} />
                        <SubmitButton size="sm" variant="danger">
                          {r.admittedHere ? "Undo admission" : "Remove details"}
                        </SubmitButton>
                      </ActionForm>
                    </Td>
                  )}
                </tr>
                )
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}

/** One document (or the fee) as Given / Pending. The office taps it to flip it. */
function Toggle({ row, field, canManage }: { row: AdmissionRow; field: DocKey | "feePaid"; canManage: boolean }) {
  const given = (k: DocKey | "feePaid") => (k === "feePaid" ? row.feePaid : row.docs[k] === "GIVEN");
  const now = given(field);
  const label = field === "feePaid" ? (now ? "Paid" : "Pending") : now ? "Given" : "Pending";
  if (!canManage) return <StatusCell tone={now ? "green" : "amber"}>{label}</StatusCell>;
  // Posts only this one item, so two quick taps on different items cannot undo each other.
  return (
    <ActionForm action={setAdmissionItem}>
      <input type="hidden" name="studentId" value={row.studentId} />
      <input type="hidden" name="field" value={field} />
      {!now && <input type="hidden" name="given" value="on" />}
      <SubmitButton size="sm" variant={now ? "secondary" : "danger"} title={now ? "Tap to mark pending" : "Tap to mark given"}>
        {label}
      </SubmitButton>
    </ActionForm>
  );
}
