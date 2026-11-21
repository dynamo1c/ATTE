import Link from "next/link";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { DayTimetable } from "@/components/day-timetable";
import { FilterForm } from "@/components/filters";
import { Badge, Card, Empty, Input, PageHeader, Select, Table, Tabs, Td, Th, buttonClass, Chevron, StatusCell } from "@/components/ui";
import { coverDepartmentIds, hodDepartmentIds, isAdmin } from "@/lib/auth/permissions";
import { addDays, formatDateLong, formatDateShort, isIsoDate, timeIn, todayIn } from "@/lib/domain/dates";
import { lockState } from "@/lib/domain/marking";
import { generateSessions } from "@/server/generate-sessions";
import { listSessions, markableClassIds, SESSION_LIST_LIMIT } from "@/server/attendance-data";
import { requireStaff } from "@/server/current";
import { listPeriods } from "@/server/class-data";
import { departmentDay } from "@/server/department-day";
import { getCurrentTerm, getSettings, listClasses, listDepartments } from "@/server/queries";
import { DayEndPanel } from "./day-end-panel";

export const metadata = { title: "Attendance · MEI Attendance" };

const VIEWS = { timetable: "Day grid", today: "Today", pending: "Not entered", date: "Pick a day" } as const;


export default async function AttendancePage(props: PageProps<"/attendance">) {
  const me = await requireStaff();
  const sp = await props.searchParams;
  const today = todayIn();
  // Faculty and HODs see their department's whole timetable first; staff with no department (common pool) their own classes.
  const cover = coverDepartmentIds(me.actor);
  const hasGrid = cover === null || cover.length > 0;
  const requested = typeof sp.view === "string" && sp.view in VIEWS ? (sp.view as keyof typeof VIEWS) : null;
  const view: keyof typeof VIEWS = requested === "timetable" && !hasGrid ? "today" : (requested ?? (hasGrid ? "timetable" : "today"));
  const canSeeDept = isAdmin(me.actor) || hodDepartmentIds(me.actor).length > 0;
  const scope = canSeeDept && sp.scope === "department" ? "department" : "mine";
  const day = isIsoDate(sp.day) && sp.day <= today ? sp.day : today;

  // Make sure today's (and any missed) sessions exist before listing them.
  const classIds = await markableClassIds(me.actor);
  await generateSessions(getDb(), { classIds: classIds ?? undefined, until: today, reuse: true });

  const settings = await getSettings();
  const now = timeIn();
  // Not entered: everything this term, so nothing older quietly drops off the list (the dashboard counts the same).
  const term = await getCurrentTerm();
  const range = view === "pending" ? { from: term?.startsOn ?? addDays(today, -45), to: today } : view === "date" ? { from: day, to: day } : { from: today, to: today };
  const rows = view === "timetable" ? [] : await listSessions(me.actor, { ...range, scope, onlyPending: view === "pending" });
  const grid = view === "timetable" ? await loadGrid(me.actor, me.id, day, typeof sp.dept === "string" ? sp.dept : undefined) : null;

  const {
    rows: [pendingRequests],
  } = await getDb().execute<{ n: number }>(sql`
    SELECT count(*)::int AS n FROM attendance_edit_request r
    JOIN class_session cs ON cs.id = r.session_id JOIN course_offering o ON o.id = cs.offering_id JOIN class_group cg ON cg.id = o.class_group_id
    WHERE r.status = 'PENDING' AND ${
      isAdmin(me.actor)
        ? sql`true`
        : hodDepartmentIds(me.actor).length
          ? sql`cg.department_id IN (${sql.join(
              hodDepartmentIds(me.actor).map((d) => sql`${d}`),
              sql`, `,
            )})`
          : sql`r.requested_by = ${me.id}`
    }`);

  const link = (patch: Record<string, string>) => {
    const q = new URLSearchParams({ view, scope, ...(view === "date" || view === "timetable" ? { day } : {}), ...(grid?.dept ? { dept: String(grid.dept.id) } : {}), ...patch });
    return `/attendance?${q}`;
  };

  return (
    <>
      <PageHeader section title="Attendance" />

      <Tabs
        items={(Object.keys(VIEWS) as (keyof typeof VIEWS)[])
          .filter((v) => (v === "timetable" ? hasGrid : v === "date" ? !hasGrid : true))
          .map((v) => ({ href: link({ view: v }), label: VIEWS[v], active: v === view }))}
        aside={
          <Link href="/attendance/requests" className="flex min-h-11 items-center gap-1.5 whitespace-nowrap text-sm font-medium text-blue-700 hover:underline">
            Changes {pendingRequests.n > 0 && <Badge tone="amber">{pendingRequests.n}</Badge>}
          </Link>
        }
      />
      {canSeeDept && view !== "timetable" && (
        <Tabs
          className="border-b-0"
          items={[
            { href: link({ scope: "mine" }), label: "My classes", active: scope === "mine" },
            { href: link({ scope: "department" }), label: isAdmin(me.actor) ? "All departments" : "Whole department", active: scope === "department" },
          ]}
        />
      )}

      {view === "date" && (
        <form method="get" className="mb-4 flex items-end gap-2">
          <input type="hidden" name="view" value="date" />
          <input type="hidden" name="scope" value={scope} />
          <Input type="date" name="day" defaultValue={day} max={today} className="max-w-44" />
          <button className={buttonClass("secondary")}>Show</button>
        </form>
      )}

      {grid && (
        <>
          <FilterForm className="mb-3 flex flex-wrap items-center gap-2">
            <input type="hidden" name="view" value="timetable" />
            {grid.departments.length > 1 && (
              <Select name="dept" defaultValue={grid.dept?.id} aria-label="Department" className="w-auto">
                {grid.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </Select>
            )}
            <Link href={link({ day: addDays(day, -1) })} className={buttonClass("secondary", "sm")} aria-label="Previous day">
              <Chevron dir="left" />
            </Link>
            <Input type="date" name="day" defaultValue={day} max={today} aria-label="Day" className="w-40" />
            <noscript>
              <button className={buttonClass("secondary", "sm")}>Show</button>
            </noscript>
            {day < today && (
              <Link href={link({ day: addDays(day, 1) })} className={buttonClass("secondary", "sm")} aria-label="Next day">
                <Chevron />
              </Link>
            )}
            {day < today && (
              <Link href={link({ day: today })} className="flex min-h-9 items-center px-2 text-sm font-medium text-blue-700 hover:underline">
                Today
              </Link>
            )}
            <p className="basis-full text-[0.9375rem] font-semibold text-slate-900">
              {grid.dept?.code} · {day === today ? "Today, " : ""}
              {formatDateLong(day)}
            </p>
          </FilterForm>
          <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3.5 rounded-sm border border-amber-400 bg-amber-100" aria-hidden />
              Not taken yet: any teacher of the department can take it
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3.5 rounded-sm border border-green-300 bg-green-50" aria-hidden />
              Done, with who saved it
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-3.5 rounded-sm ring-2 ring-blue-500" aria-hidden />
              Your subject
            </span>
          </p>
          {grid.dept && grid.classes.length > 0 && day === today && (
            <DayEndPanel actor={me.actor} departmentId={grid.dept.id} classes={grid.classes} periods={grid.periods} now={now} today={today} />
          )}
          {!grid.dept || grid.classes.length === 0 ? (
            <Card>
              <Empty>No classes in this department this term.</Empty>
            </Card>
          ) : grid.sessions.length === 0 ? (
            <Card>
              <Empty>No classes on this day (holiday, exam day or Sunday).</Empty>
            </Card>
          ) : (
            <DayTimetable
              classes={grid.classes}
              periods={grid.periods}
              sessions={grid.sessions}
              now={day === today ? now : "24:00"}
              lock={lockState(day, today, settings.attendanceLockDays)}
              viewerId={me.id}
              past={day < today}
            />
          )}
        </>
      )}

      {!grid && (
        <Card>
          {rows.length === 0 ? (
            <Empty>{view === "pending" ? "Every class is entered. Nothing is pending." : view === "today" ? "No classes for you today." : "No classes on this day."}</Empty>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Subject</Th>
                  <Th>Class</Th>
                  <Th>Date</Th>
                  <Th>Time</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const lock = lockState(r.date, today, settings.attendanceLockDays);
                  const date = r.date === today ? "Today" : formatDateShort(r.date);
                  return (
                    <tr key={r.id}>
                      <Td>
                        <span className="font-semibold">
                          {r.subject}
                          {r.component === "PRACTICAL" && " Lab"}
                        </span>
                        {r.batch_scope !== "ALL" && <span className="ml-1 text-sm text-slate-600">{r.batch_scope}</span>}
                        {scope === "department" && !r.mine && <span className="ml-1 text-sm text-slate-500">(not yours)</span>}
                        <span className="block text-sm text-slate-600 tabular-nums md:hidden">
                          {r.class_name} · {date} · {r.starts_at}
                        </span>
                      </Td>
                      <Td cell="hide">{r.class_name}</Td>
                      <Td cell="hide" className="whitespace-nowrap">
                        {date}
                      </Td>
                      <Td cell="hide" className="tabular-nums">
                        {r.starts_at}
                      </Td>
                      <Td cell="status">
                        {r.status === "HELD" ? (
                          <StatusCell tone="green">Done</StatusCell>
                        ) : r.status === "SCHEDULED" && r.date === today && r.starts_at > now ? (
                          <StatusCell outline>Later</StatusCell>
                        ) : r.status === "SCHEDULED" ? (
                          lock === "LOCKED" ? (
                            <StatusCell tone="red" solid title="Late: the HOD has to approve entering it now">
                              Locked
                            </StatusCell>
                          ) : (
                            <StatusCell tone="amber" solid>
                              Not taken
                            </StatusCell>
                          )
                        ) : (
                          <StatusCell outline>{r.status === "NOT_HELD" ? "Not held" : "Cancelled"}</StatusCell>
                        )}
                      </Td>
                      <Td className="max-md:pt-2">
                        <Link href={`/attendance/${r.id}`} className={buttonClass(r.status === "SCHEDULED" ? "primary" : "secondary", "sm")}>
                          {r.status === "SCHEDULED" ? "Take attendance" : "Open"}
                        </Link>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
          {rows.length >= SESSION_LIST_LIMIT && <p className="mt-3 text-sm text-slate-600">Showing the newest {SESSION_LIST_LIMIT}. Older ones appear as these are entered.</p>}
        </Card>
      )}
      <p className="mt-4 text-sm text-slate-600">
        Teachers can change attendance for {settings.attendanceLockDays} day{settings.attendanceLockDays === 1 ? "" : "s"} after a class; after that the HOD approves changes.
      </p>
    </>
  );
}

/** The day grid for one department this person covers (the first one unless `deptParam` picks another). */
async function loadGrid(actor: Parameters<typeof coverDepartmentIds>[0], viewerId: number, day: string, deptParam: string | undefined) {
  const cover = coverDepartmentIds(actor);
  const term = await getCurrentTerm();
  const departments = (await listDepartments()).filter((d) => cover === null || cover.includes(d.id));
  const dept = departments.find((d) => String(d.id) === deptParam) ?? departments[0];
  if (!term || !dept) return { departments, dept: null, classes: [], periods: [], sessions: [] };
  const [classRows, periodRows] = await Promise.all([listClasses(term.id, { departmentIds: [dept.id] }), listPeriods()]);
  const sessions = await departmentDay(term.id, day, [dept.id], viewerId);
  return {
    departments,
    dept,
    classes: classRows.map((c) => ({ id: c.id, label: `Sem ${c.semester}`, classTeacher: c.classTeacher })),
    periods: periodRows.map((p) => ({ ordinal: p.ordinal, startsAt: p.startsAt.slice(0, 5), endsAt: p.endsAt.slice(0, 5) })),
    sessions,
  };
}
