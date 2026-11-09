import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { ActionForm, Field, SubmitButton } from "@/components/action-form";
import { FilterBar, FilterSearch, FilterSelect } from "@/components/filters";
import { Badge, Card, Empty, Input, NoAccess, PageHeader, Select, StatusCell, Table, Tabs, Td, Textarea, Th } from "@/components/ui";
import { canApproveForClass, canViewMarksAndLeave, canRecordLeave, classTeacherClassIds, seesWholeCollege, visibleDepartmentIds } from "@/lib/auth/permissions";
import { formatDateShort, todayIn } from "@/lib/domain/dates";
import { getLeavePolicy } from "@/server/attendance-report";
import { requireStaff } from "@/server/current";
import { getCurrentTerm, listClasses } from "@/server/queries";
import { createLeave, decideLeave, withdrawLeave } from "./actions";

export const metadata = { title: "Leave & OD · MEI Attendance" };

const TYPE = {
  MEDICAL: "Medical",
  ON_DUTY: "On duty (OD)",
  PERSONAL: "Personal",
  OTHER: "Other",
} as const;
const COUNTS = {
  PRESENT: "Present",
  EXCUSED: "Excused",
  ABSENT: "Absent",
} as const;
const COUNTS_HINT = {
  PRESENT: "counts as attended",
  EXCUSED: "left out of the %",
  ABSENT: "stays absent, reason shown",
} as const;
const COUNTS_TONE = {
  PRESENT: "green",
  EXCUSED: "blue",
  ABSENT: "slate",
} as const;

/** Present / Excused / Absent picker; `suggested` comes from the leave rules in Settings for the type. */
function CountsAsSelect({ id, suggested }: { id: string; suggested?: keyof typeof COUNTS }) {
  return (
    <Select id={id} name="countsAs" defaultValue={suggested ?? ""} aria-label="Counts as" className="w-full sm:w-auto">
      {!suggested && (
        <option value="" disabled>
          Counts as…
        </option>
      )}
      {Object.entries(COUNTS).map(([v, l]) => (
        <option key={v} value={v}>
          {l} ({COUNTS_HINT[v as keyof typeof COUNTS]})
        </option>
      ))}
    </Select>
  );
}

export default async function LeavesPage(props: PageProps<"/leaves">) {
  const me = await requireStaff();
  if (!canViewMarksAndLeave(me.actor)) return <NoAccess what="student leave and on-duty" />;
  const term = await getCurrentTerm();
  if (!term) return <NoAccess what="leave notices (no term set up)" />;
  const sp = await props.searchParams;
  const show = sp.show === "all" ? "all" : "pending";
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).trim().slice(0, 60) : "");
  const q = str("q");
  const classParam = str("class");

  const all = await listClasses(term.id);
  const depts = visibleDepartmentIds(me.actor);
  const own = new Set([...classTeacherClassIds(me.actor), ...me.actor.teachingClassIds]);
  const classes = seesWholeCollege(me.actor) ? all : all.filter((c) => depts?.includes(c.departmentId) || own.has(c.id));
  if (classes.length === 0) return <NoAccess what="leave notices" />;
  const canRecord = classes.some((c) => canRecordLeave(me.actor, c));
  const approvesSome = classes.some((c) => canApproveForClass(me.actor, c));
  const policy = await getLeavePolicy();
  const classById = new Map(classes.map((c) => [c.id, c]));

  const { rows } = await getDb().execute<{
    id: number;
    type: keyof typeof TYPE;
    from_date: string;
    to_date: string;
    reason: string | null;
    status: "PENDING" | "APPROVED" | "REJECTED";
    counts_as: keyof typeof COUNTS | null;
    decision_note: string | null;
    reg_no: string;
    name: string;
    student_id: number;
    class_id: number;
    created_by: string;
    created_by_id: number;
    approved_by: string | null;
  }>(sql`
    SELECT ln.id, ln.type, to_char(ln.from_date, 'YYYY-MM-DD') AS from_date, to_char(ln.to_date, 'YYYY-MM-DD') AS to_date, ln.reason, ln.status, ln.counts_as::text AS counts_as, ln.decision_note,
           s.reg_no, s.name, s.id AS student_id, m.class_group_id AS class_id, cb.name AS created_by, cb.id AS created_by_id, ab.name AS approved_by
    FROM leave_notice ln
    JOIN student s ON s.id = ln.student_id
    JOIN class_membership m ON m.student_id = s.id AND m.term_id = ${term.id}
    JOIN staff cb ON cb.id = ln.created_by
    LEFT JOIN staff ab ON ab.id = ln.approved_by
    WHERE m.class_group_id IN (${sql.join(
      classes.map((c) => sql`${c.id}`),
      sql`, `,
    )})
      ${show === "pending" ? sql`AND ln.status = 'PENDING'` : sql``}
      ${classById.has(Number(classParam)) ? sql`AND m.class_group_id = ${Number(classParam)}` : sql``}
      ${q ? sql`AND (s.reg_no ILIKE ${`%${q.replace(/\s+/g, "")}%`} OR s.name ILIKE ${`%${q}%`})` : sql``}
    ORDER BY (ln.status = 'PENDING') DESC, ln.from_date DESC
    LIMIT 300`);

  const recordCard = canRecord && (
    <Card title="Record a notice" className="my-5 max-w-4xl">
      <ActionForm action={createLeave} resetOnSuccess className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Register number" name="regNo">
            <Input id="regNo" name="regNo" placeholder="204CS25012" className="font-mono uppercase" autoComplete="off" />
          </Field>
          <Field label="Type" name="type">
            <Select id="type" name="type">
              {Object.entries(TYPE).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="From" name="fromDate">
            <Input id="fromDate" name="fromDate" type="date" defaultValue={todayIn()} />
          </Field>
          <Field label="To" name="toDate">
            <Input id="toDate" name="toDate" type="date" defaultValue={todayIn()} />
          </Field>
        </div>
        <Field label="Reason" name="reason">
          <Textarea id="reason" name="reason" rows={2} placeholder="Inter-polytechnic sports meet / fever, certificate submitted" />
        </Field>
        {approvesSome && (
          <Field label="As HOD you approve it now: the classes count as" name="countsAs" hint="On duty is usually present, medical excused, personal absent.">
            <CountsAsSelect id="countsAs" />
          </Field>
        )}
        <SubmitButton>{approvesSome ? "Record and approve" : "Record (goes to the HOD)"}</SubmitButton>
      </ActionForm>
    </Card>
  );

  return (
    <>
      <PageHeader
        section
        title="Leave & on-duty"
        subtitle="Record a notice up to 30 days after the day. The HOD approves it and decides how its classes count: present, excused (left out of the %) or absent with the reason shown."
      />

      {!approvesSome && recordCard}
      <Tabs
        items={[
          {
            href: "/leaves",
            label: "Waiting for approval",
            active: show === "pending",
          },
          {
            href: "/leaves?show=all",
            label: "All this term",
            active: show === "all",
          },
        ]}
      />
      <FilterBar clearHref={show === "all" ? "/leaves?show=all" : "/leaves"} active={Boolean(q || classParam)}>
        {show === "all" && <input type="hidden" name="show" value="all" />}
        <FilterSearch value={q} placeholder="Register no. or name" />
        {classes.length > 1 && (
          <FilterSelect
            name="class"
            label="Class"
            value={classById.has(Number(classParam)) ? classParam : ""}
            options={classes.map((c) => ({
              value: c.id,
              label: `${c.departmentCode} Sem ${c.semester}`,
            }))}
            all="All classes"
          />
        )}
      </FilterBar>
      <Card>
        {rows.length === 0 ? (
          <Empty>{q || classParam ? "No notice matches these filters." : show === "pending" ? "No notice is waiting for approval." : "No notices this term yet."}</Empty>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Student</Th>
                <Th>Class</Th>
                <Th>Type</Th>
                <Th>Dates</Th>
                <Th>Reason</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const c = classById.get(r.class_id)!;
                const approver = canApproveForClass(me.actor, c);
                const canWithdraw = approver || (r.created_by_id === me.id && r.status === "PENDING");
                return (
                  <tr key={r.id}>
                    <Td>
                      <Link href={`/students/${r.student_id}`} className="text-blue-700 hover:underline">
                        {r.name}
                      </Link>
                      <div className="text-sm text-slate-600">
                        {r.reg_no} · {c.departmentCode} Sem {c.semester}
                      </div>
                    </Td>
                    <Td cell="hide">
                      {c.departmentCode} Sem {c.semester}
                    </Td>
                    <Td>{TYPE[r.type]}</Td>
                    <Td className="whitespace-nowrap">
                      {formatDateShort(r.from_date)}
                      {r.to_date !== r.from_date && ` – ${formatDateShort(r.to_date)}`}
                    </Td>
                    <Td className="max-w-64 text-slate-600">{r.reason}</Td>
                    <Td>
                      {r.status === "PENDING" ? (
                        <StatusCell tone="amber">Waiting</StatusCell>
                      ) : r.status === "APPROVED" ? (
                        <StatusCell tone="green" solid>
                          Approved
                        </StatusCell>
                      ) : (
                        <StatusCell tone="red">Rejected</StatusCell>
                      )}
                      {r.status === "APPROVED" && r.counts_as && (
                        <div className="mt-1">
                          <Badge tone={COUNTS_TONE[r.counts_as]}>Counts as {COUNTS[r.counts_as].toLowerCase()}</Badge>
                        </div>
                      )}
                      <div className="text-xs text-slate-500">by {r.approved_by ?? r.created_by}</div>
                      {r.decision_note && <div className="text-xs text-slate-500">“{r.decision_note}”</div>}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        {approver && r.status === "PENDING" && (
                          <>
                            <ActionForm action={decideLeave} className="flex w-full flex-wrap items-start gap-2 sm:w-auto">
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="decision" value="APPROVED" />
                              <CountsAsSelect id={`countsAs-${r.id}`} suggested={policy[r.type]} />
                              <Input name="note" aria-label="Note (optional)" placeholder="Note (optional)" maxLength={200} className="w-full sm:w-40" />
                              <SubmitButton size="sm">Approve</SubmitButton>
                            </ActionForm>
                            <ActionForm action={decideLeave} confirm="Reject this notice?">
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="decision" value="REJECTED" />
                              <SubmitButton size="sm" variant="danger">
                                Reject
                              </SubmitButton>
                            </ActionForm>
                          </>
                        )}
                        {canWithdraw && (
                          <ActionForm action={withdrawLeave} confirm="Remove this notice? Attendance % will no longer apply it.">
                            <input type="hidden" name="id" value={r.id} />
                            <SubmitButton size="sm" variant="ghost">
                              Remove
                            </SubmitButton>
                          </ActionForm>
                        )}
                      </div>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
      {approvesSome && recordCard}
    </>
  );
}
