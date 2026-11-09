import { sql } from "drizzle-orm";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getDb } from "@/db/client";
import { Card, Chevron, Empty, LinkButton, PageHeader, RowLink, StatusCell, Table, Td, Th } from "@/components/ui";
import { canPublishUpdates, canViewMarksAndLeave, hodDepartmentIds, isOffice, overseesCollege, seesWholeCollege } from "@/lib/auth/permissions";
import { formatDateLong, formatDateShort, todayIn } from "@/lib/domain/dates";
import { formatIndianMobile } from "@/lib/domain/phone";
import { DAY_PART, STAFF_LEAVE_TYPE, type StaffLeaveType } from "@/lib/domain/staff-leave";
import { requireStaff } from "@/server/current";
import { generateSessions } from "@/server/generate-sessions";
import { countPendingSessions, markableClassIds } from "@/server/attendance-data";
import { attentionFor, departmentOverview, staffOnLeaveToday, type DepartmentSummary } from "@/server/overview";
import { getCurrentTerm, getSettings, listVisibleClasses } from "@/server/queries";
import { loadShortage } from "@/server/report-data";

export const metadata = { title: "Dashboard · MEI Attendance" };

/** Current time in college time as "HH:MM", to tell a class that is due from one that hasn't started. */
const nowHHMM = () => new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false });

/**
 * What each person needs first, on a phone:
 * - teacher / class teacher: today's own classes to take, then anything waiting;
 * - HOD: decisions waiting, then the department's figures, then own classes;
 * - principal / admin / office: what needs action, then every department side by side.
 */
export default async function Dashboard() {
  const me = await requireStaff();
  const currentTerm = await getCurrentTerm();
  const today = todayIn();
  const db = getDb();
  // Today's classes must exist before counting/listing them (the nightly job may not have run).
  const classIds = seesWholeCollege(me.actor) ? null : await markableClassIds(me.actor);
  await generateSessions(db, { classIds: classIds ?? undefined, until: today, reuse: true });

  const college = seesWholeCollege(me.actor);
  const hod = hodDepartmentIds(me.actor).length > 0;
  const scopeLabel = college ? "Whole college" : hod ? "Your department" : "Your classes";


  const { rows: myToday } = await db.execute<{
    id: number;
    short_name: string;
    component: string;
    batch_scope: string;
    status: string;
    dept: string;
    semester: number;
    starts_at: string;
  }>(sql`
    SELECT cs.id, c.short_name, cs.component, cs.batch_scope, cs.status,
           d.code AS dept, cg.semester, to_char(p.starts_at, 'HH24:MI') AS starts_at
    FROM class_session cs
    JOIN course_offering o ON o.id = cs.offering_id
    JOIN course c ON c.id = o.course_id
    JOIN class_group cg ON cg.id = o.class_group_id
    JOIN department d ON d.id = cg.department_id
    JOIN period p ON p.ordinal = cs.start_period
    WHERE cs.date = ${today}
      AND EXISTS (SELECT 1 FROM teaching_assignment ta WHERE ta.offering_id = cs.offering_id AND ta.component = cs.component AND ta.staff_id = ${me.id})
    ORDER BY cs.start_period
  `);

  // Same query as the Attendance "Not entered" list each figure opens, so the two always agree.
  const pendingFrom = currentTerm?.startsOn ?? today;
  const [pendingMine, pendingDept] = await Promise.all([
    college || hod ? Promise.resolve(0) : countPendingSessions(me.actor, { from: pendingFrom, to: today, scope: "mine" }),
    hod && !college ? countPendingSessions(me.actor, { from: pendingFrom, to: today, scope: "department" }) : Promise.resolve(0),
  ]);

  const teaches = me.actor.teachingClassIds.length > 0 || me.actor.grants.some((g) => g.role === "FACULTY");
  const settings = await getSettings();
  const [attention, onLeave, allDepartments] = await Promise.all([
    attentionFor(me.actor, currentTerm?.id ?? null),
    staffOnLeaveToday(me.actor, today),
    (college || hod) && currentTerm ? departmentOverview(currentTerm.id, today) : Promise.resolve([] as DepartmentSummary[]),
  ]);
  const departments = college ? allDepartments : allDepartments.filter((d) => hodDepartmentIds(me.actor).includes(d.id));
  const now = nowHHMM();

  const sections: { key: string; node: ReactNode }[] = [];

  const actionCard =
    attention.length > 0 ? (
      <Card title="Waiting for you" flush>
        {attention.map((x) => (
          <RowLink key={x.href + x.label} href={x.href} status={<StatusCell tone="amber">{x.count}</StatusCell>}>
            {x.label}
          </RowLink>
        ))}
      </Card>
    ) : overseesCollege(me.actor) || isOffice(me.actor) ? null : (
      <p className="rounded-md border border-slate-300 bg-white px-4 py-3 text-sm text-slate-600">Nothing is waiting for your decision.</p>
    );

  const classesCard = teaches && (
    <Card
      title="Your classes today"
      flush
      actions={
        <Link href="/attendance" className="flex min-h-9 items-center gap-0.5 text-sm font-medium text-blue-700 hover:underline">
          Timetable <Chevron />
        </Link>
      }
    >
      {myToday.length === 0 ? (
        <Empty>No classes for you today.</Empty>
      ) : (
        myToday.map((s) => {
          const later = s.status === "SCHEDULED" && s.starts_at > now;
          const status =
            s.status === "HELD" ? (
              <StatusCell tone="green">Done</StatusCell>
            ) : s.status === "NOT_HELD" ? (
              <StatusCell outline>Not held</StatusCell>
            ) : s.status === "CANCELLED" ? (
              <StatusCell outline>Cancelled</StatusCell>
            ) : later ? (
              <StatusCell outline>Later</StatusCell>
            ) : (
              <StatusCell tone="amber" solid>
                Take
              </StatusCell>
            );
          return (
            <RowLink key={s.id} href={`/attendance/${s.id}`} status={status}>
              <span className="flex items-baseline gap-3">
                <span className="w-11 shrink-0 tabular-nums text-slate-600">{s.starts_at}</span>
                <span className={s.status === "CANCELLED" || s.status === "NOT_HELD" ? "text-slate-500 line-through" : ""}>
                  <span className="font-semibold text-slate-900">{s.short_name}</span>
                  {s.component === "PRACTICAL" && " Lab"}
                  <span className="block text-sm text-slate-600">
                    {s.dept} Sem {s.semester}
                    {s.batch_scope !== "ALL" && ` · batch ${s.batch_scope}`}
                  </span>
                </span>
              </span>
            </RowLink>
          );
        })
      )}
    </Card>
  );

  // One headline figure (the thing that most often needs chasing), not a row of tiles.
  const headline = (href: string, scopeWord: string, pending: number) => (
    <Link href={href} className="flex items-baseline gap-3 rounded-md border border-slate-300 bg-white px-4 py-3 hover:bg-blue-50">
      <span className={`text-4xl font-semibold leading-none tabular-nums ${pending ? "text-amber-800" : "text-green-800"}`}>{pending.toLocaleString("en-IN")}</span>
      <span className="flex-1 text-[0.9375rem] text-slate-700">
        class period{pending === 1 ? "" : "s"} not entered yet{scopeWord}
      </span>
      <span className="flex items-center gap-0.5 text-sm font-medium text-blue-700">
        Open list <Chevron />
      </span>
    </Link>
  );
  // Shortage uses the report's own calculation (every subject, leave rules applied), so the figure always equals the list it
  // opens. It is slower than the rest, so it streams in after the page has shown.
  const shortage = departments.length > 0 && currentTerm ? shortageCounts(me.actor, currentTerm.id) : null;
  const marksOpen = departments.reduce((n, d) => n + d.marksWaiting, 0);
  const oversight = departments.length > 0 && (
    <Card title={college ? "College at a glance" : "Department at a glance"} flush>
      {shortage && (
        <Suspense fallback={<ShortageRow total={null} minPct={settings.attendanceMinPct} />}>
          <ShortageRowLoaded shortage={shortage} minPct={settings.attendanceMinPct} />
        </Suspense>
      )}
      {canViewMarksAndLeave(me.actor) && (
        <RowLink
          href="/marks?status=entering"
          status={
            <StatusCell tone={marksOpen ? "amber" : "green"} solid={marksOpen > 0}>
              {marksOpen ? "Open" : "OK"}
            </StatusCell>
          }
        >
          <span className="font-semibold tabular-nums">{marksOpen}</span> subjects with marks being entered, not shown to parents yet
        </RowLink>
      )}
      <RowLink
        href={onLeave.length ? "#on-leave-today" : "/staff-leave"}
        status={
          <StatusCell tone={onLeave.length ? "amber" : "green"} solid={onLeave.length > 0}>
            {onLeave.length ? "Away" : "OK"}
          </StatusCell>
        }
      >
        <span className="font-semibold tabular-nums">{onLeave.length}</span> staff on leave today
      </RowLink>
    </Card>
  );

  if (college || hod) {
    if (actionCard) sections.push({ key: "act", node: actionCard });
    if (isOffice(me.actor)) sections.push({ key: "quick", node: <QuickActions office /> });
    // Classes not entered are the department's own business: the HOD sees them, college-wide roles do not.
    if (hod && !college) sections.push({ key: "fig", node: headline("/attendance?view=pending&scope=department", ", your department", pendingDept) });
    if (oversight) sections.push({ key: "glance", node: oversight });
    if (departments.length > 1)
      sections.push({
        key: "dept",
        node: (
          <Suspense fallback={<DepartmentStrip departments={departments} short={null} minPct={settings.attendanceMinPct} compare={college} showMarks={canViewMarksAndLeave(me.actor)} />}>
            <DepartmentStripLoaded shortage={shortage!} departments={departments} minPct={settings.attendanceMinPct} compare={college} showMarks={canViewMarksAndLeave(me.actor)} />
          </Suspense>
        ),
      });
    if (!isOffice(me.actor) && canPublishUpdates(me.actor)) sections.push({ key: "quick", node: <QuickActions office={false} /> });
    if (classesCard && myToday.length > 0) sections.push({ key: "cls", node: classesCard });
  } else {
    if (classesCard) sections.push({ key: "cls", node: classesCard });
    if (actionCard) sections.push({ key: "act", node: actionCard });
    sections.push({ key: "fig", node: headline("/attendance?view=pending", " in your classes", pendingMine) });
  }

  if (onLeave.length > 0)
    sections.push({
      key: "leave",
      node: (
        <Card
          id="on-leave-today"
          title={`Staff on leave today · ${onLeave.length}`}
          flush
          actions={
            <Link href="/staff-leave" className="flex min-h-9 items-center gap-0.5 text-sm font-medium text-blue-700 hover:underline">
              Substitutes <Chevron />
            </Link>
          }
        >
          <ul>
            {onLeave.map((l, i) => (
              <li key={i} className="border-b border-slate-200 px-4 py-2.5 last:border-b-0">
                <span className="font-medium text-slate-900">{l.name}</span>
                <span className="block text-sm text-slate-600">
                  {l.dept ?? "Office"} · {STAFF_LEAVE_TYPE[l.type as StaffLeaveType]}
                  {l.part !== "FULL" ? ` · ${DAY_PART[l.part].toLowerCase()}` : l.to_date !== today ? ` · until ${formatDateShort(l.to_date)}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      ),
    });

  return (
    <>
      <PageHeader title={formatDateLong(today)} subtitle={`${me.name} · ${scopeLabel}`} />
      {!currentTerm && (
        <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          No term is set up yet.{" "}
          <Link href="/admin/settings" className="font-medium underline">
            Open settings
          </Link>
          .
        </p>
      )}
      <div className="space-y-5">
        {sections.map((s) => (
          <div key={s.key}>{s.node}</div>
        ))}
      </div>
    </>
  );
}

type ShortageCounts = { total: number; byDepartment: Map<number, number> };

/** Students short of attendance (below the minimum in a subject), in total and per department: the Shortage report's numbers. */
async function shortageCounts(a: Parameters<typeof listVisibleClasses>[0], termId: number): Promise<ShortageCounts> {
  const { rows, shortCount } = await loadShortage(await listVisibleClasses(a, termId), { deptId: null, sem: null, level: "shortage" });
  const byDepartment = new Map<number, number>();
  for (const r of rows) byDepartment.set(r.cls.departmentId, (byDepartment.get(r.cls.departmentId) ?? 0) + 1);
  return { total: shortCount, byDepartment };
}

function ShortageRow({ total, minPct }: { total: number | null; minPct: number }) {
  return (
    <RowLink
      href="/reports/attendance"
      status={
        total === null ? (
          <StatusCell outline>…</StatusCell>
        ) : (
          <StatusCell tone={total ? "red" : "green"} solid={total > 0}>
            {total ? "Short" : "OK"}
          </StatusCell>
        )
      }
    >
      <span className="font-semibold tabular-nums">{total ?? "…"}</span> students below {minPct}% in a subject
    </RowLink>
  );
}

async function ShortageRowLoaded({ shortage, minPct }: { shortage: Promise<ShortageCounts>; minPct: number }) {
  return <ShortageRow total={(await shortage).total} minPct={minPct} />;
}

async function DepartmentStripLoaded({ shortage, ...rest }: { shortage: Promise<ShortageCounts> } & Omit<Parameters<typeof DepartmentStrip>[0], "short">) {
  return <DepartmentStrip {...rest} short={(await shortage).byDepartment} />;
}

/**
 * Departments side by side, like the coach strip on a platform: code, attendance %, and the students
 * short of attendance in red (null while they load). On a laptop a full comparison table follows.
 */
function DepartmentStrip({ departments, short, minPct, compare, showMarks }: { departments: DepartmentSummary[]; short: Map<number, number> | null; minPct: number; compare: boolean; showMarks: boolean }) {
  return (
    <Card title={departments.length > 1 ? "Departments" : `${departments[0].code} · ${departments[0].name}`} flush>
      <ul className="grid border-b border-slate-200" style={{ gridTemplateColumns: `repeat(${Math.min(departments.length, 7)}, minmax(0, 1fr))` }}>
        {departments.map((d) => (
          <li key={d.id} className="border-l border-slate-200 first:border-l-0">
            <Link href={`/reports/attendance?dept=${d.id}`} className="flex flex-col items-center gap-1 px-1 py-3 hover:bg-blue-50" title={d.name}>
              <span className="code text-base text-slate-900">{d.code}</span>
              <span className="text-sm tabular-nums text-slate-600">{d.attendancePct === null ? "—" : `${d.attendancePct.toFixed(1)}%`}</span>
              <span className={`code min-w-8 rounded-sm px-1 text-center text-sm ${short === null ? "bg-slate-100 text-slate-500" : short.get(d.id) ? "bg-red-700 text-white" : "bg-green-50 text-green-800"}`}>{short === null ? "…" : (short.get(d.id) ?? 0)}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="px-4 py-2 text-xs text-slate-600">Attendance: present or late, of classes marked this term, before leave rules. Red: students below {minPct}% in a subject (the Shortage report).</p>
      {compare && (
        <div className="border-t border-slate-200 px-4 pb-4 pt-4 md:pb-2 md:pt-2">
          <Table>
            <thead>
              <tr>
                <Th>Department</Th>
                <Th>HOD</Th>
                <Th className="text-right">Students</Th>
                <Th className="text-right">Short</Th>
                {showMarks && <Th className="text-right">Marks being entered</Th>}
                <Th className="text-right">Staff leave</Th>
              </tr>
            </thead>
            <tbody>
              {departments.map((d) => (
                <tr key={d.id}>
                  <Td>
                    <span className="code text-slate-900">{d.code}</span> <span className="text-slate-600">{d.name}</span>
                  </Td>
                  <Td>
                    {d.hodName ?? <span className="text-slate-500">No HOD</span>}
                    {d.hodPhone && (
                      <span className="flex gap-3 text-sm">
                        <a href={`tel:${d.hodPhone}`} className="text-blue-700 hover:underline">
                          {formatIndianMobile(d.hodPhone)}
                        </a>
                        <a href={`https://wa.me/${d.hodPhone.replace("+", "")}`} target="_blank" rel="noreferrer" className="text-green-800 hover:underline">
                          WhatsApp
                        </a>
                      </span>
                    )}
                  </Td>
                  <Td label="Students" cell="hide" className="text-right tabular-nums">
                    {d.students.toLocaleString("en-IN")}
                  </Td>
                  <Td cell="status" className={`text-right tabular-nums ${short?.get(d.id) ? "font-semibold text-red-800" : ""}`}>
                    <span className="max-md:hidden">{short === null ? "…" : (short.get(d.id) ?? 0)}</span>
                    <span className="flex flex-col items-end gap-1 md:hidden">
                      <StatusCell tone={short?.get(d.id) ? "red" : "green"} solid={Boolean(short?.get(d.id))} className="w-28">
                        {short === null ? "…" : short.get(d.id) ? `${short.get(d.id)} short` : "None short"}
                      </StatusCell>
                      {d.staffLeavePending > 0 && (
                        <StatusCell tone="amber" className="w-28">
                          {d.staffLeavePending} leave wait
                        </StatusCell>
                      )}
                    </span>
                  </Td>
                  {showMarks && (
                    <Td label="Marks being entered" cell="hide" className="text-right tabular-nums">
                      {d.marksWaiting}
                    </Td>
                  )}
                  <Td cell="hide" className="text-right tabular-nums">
                    {d.staffLeavePending ? (
                      <StatusCell tone="amber" title={`${d.staffLeavePending} staff leave applications waiting for the HOD`}>
                        {d.staffLeavePending} wait
                      </StatusCell>
                    ) : d.staffOnLeaveToday ? (
                      `${d.staffOnLeaveToday} on leave today`
                    ) : (
                      "none"
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </Card>
  );
}

function QuickActions({ office }: { office: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {office && (
        <LinkButton href="/leaves" variant="secondary">
          Record leave / OD
        </LinkButton>
      )}
      <LinkButton href="/updates" variant="secondary">
        Publish an update
      </LinkButton>
      {office && (
        <LinkButton href="/calendar" variant="secondary">
          College calendar
        </LinkButton>
      )}
    </div>
  );
}
