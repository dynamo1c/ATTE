import Link from "next/link";
import { Badge, Card, Empty } from "@/components/ui";
import { formatDateLong, formatDateShort, todayIn } from "@/lib/domain/dates";
import { stopsSession } from "@/lib/domain/day-end";
import type { SlotRow } from "@/server/class-data";
import { requireParent } from "@/server/parent-session";
import { portalTimetable } from "@/server/portal-timetable";

export const metadata = { title: "Timetable · MEI Polytechnic" };

const DAYS = ["", "Monday · ಸೋಮವಾರ", "Tuesday · ಮಂಗಳವಾರ", "Wednesday · ಬುಧವಾರ", "Thursday · ಗುರುವಾರ", "Friday · ಶುಕ್ರವಾರ", "Saturday · ಶನಿವಾರ"];

export default async function PortalTimetablePage(props: PageProps<"/parent/timetable">) {
  const me = await requireParent();
  const sp = await props.searchParams;
  const inClass = me.children.filter((c) => c.classId !== null && c.departmentId !== null);
  const child = inClass.find((c) => String(c.id) === sp.child) ?? inClass[0];
  const today = todayIn();

  if (!child) {
    return (
      <Card>
        <Empty>{me.kind === "STUDENT" ? "You are not in a class this term." : "Your child is not in a class this term."}</Empty>
      </Card>
    );
  }
  const tt = await portalTimetable({ id: child.id, classId: child.classId!, departmentId: child.departmentId! }, today);
  const time = (s: SlotRow) => `${tt.periods.find((p) => p.ordinal === s.startPeriod)?.startsAt ?? ""}–${tt.periods.find((p) => p.ordinal === s.endPeriod)?.endsAt ?? ""}`;
  const todays = tt.today.weekday ? tt.week[tt.today.weekday] : [];

  /** What happens to one of today's classes, if it isn't simply on. */
  const todayState = (s: SlotRow): string | null => {
    if (stopsSession(tt.today.endedEarly?.fromPeriod, s.startPeriod)) return "Cancelled · day ended early";
    const st = tt.today.status[s.id];
    return st ? (st.status === "NOT_HELD" ? "Not held" : "Cancelled") : null;
  };

  return (
    <>
      <div className="mb-4">
        <h1 className="text-xl font-semibold text-slate-900">Timetable · ವೇಳಾಪಟ್ಟಿ</h1>
        <p className="text-sm text-slate-600">
          {child.name} · {child.className}
          {tt.batch ? ` · lab batch ${tt.batch}` : ""}
        </p>
        {inClass.length > 1 && (
          <p className="mt-2 flex flex-wrap gap-3 text-sm">
            {inClass.map((c) => (
              <Link key={c.id} href={`/parent/timetable?child=${c.id}`} aria-current={c.id === child.id ? "page" : undefined} className={c.id === child.id ? "font-semibold text-slate-900" : "text-blue-700 hover:underline"}>
                {c.name}
              </Link>
            ))}
          </p>
        )}
      </div>

      {!tt.effectiveFrom ? (
        <Card>
          <Empty>The timetable for this class is not ready yet. Check again soon.</Empty>
        </Card>
      ) : (
        <div className="space-y-4">
          <Card title={`Today · ${formatDateLong(today)}`}>
            {!tt.today.classesRun ? (
              <p className="px-4 py-3 text-sm text-slate-700">No classes today{tt.today.note ? `: ${tt.today.note}` : "."}</p>
            ) : (
              <>
                {tt.today.endedEarly && (
                  <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                    Classes end early today: no classes from {tt.periods.find((p) => p.ordinal === tt.today.endedEarly!.fromPeriod)?.startsAt}
                    {tt.today.endedEarly.note ? ` (${tt.today.endedEarly.note})` : ""}.
                  </p>
                )}
                {todays.length === 0 ? <Empty>No classes for you today.</Empty> : <Periods slots={todays} time={time} state={todayState} />}
              </>
            )}
          </Card>

          <Card title="This week">
            {[1, 2, 3, 4, 5, 6].map((d) => (
              <section key={d} className="border-b border-slate-200 last:border-b-0">
                <h3 className={`px-4 pt-3 text-sm font-semibold ${d === tt.today.weekday ? "text-blue-700" : "text-slate-900"}`}>{DAYS[d]}</h3>
                {tt.week[d].length === 0 ? <p className="px-4 pb-3 pt-1 text-sm text-slate-500">No classes</p> : <Periods slots={tt.week[d]} time={time} />}
              </section>
            ))}
          </Card>
          <p className="text-xs text-slate-500">
            Timetable in force since {formatDateShort(tt.effectiveFrom)}.{tt.nextFrom ? ` A new timetable starts on ${formatDateShort(tt.nextFrom)}.` : ""} Lab periods show only your batch.
          </p>
        </div>
      )}
    </>
  );
}

function Periods({ slots, time, state }: { slots: SlotRow[]; time: (s: SlotRow) => string; state?: (s: SlotRow) => string | null }) {
  return (
    <ul>
      {slots.map((s) => {
        const off = state?.(s) ?? null;
        return (
          <li key={s.id} className="flex items-start gap-3 px-4 py-2.5">
            <span className="w-[6.5rem] shrink-0 pt-0.5 text-sm tabular-nums text-slate-600">{time(s)}</span>
            <span className="min-w-0 flex-1">
              <span className={off ? "text-slate-400 line-through" : ""}>
                {s.kind === "ACTIVITY" ? (
                  <span className="font-medium text-slate-900">Activity period</span>
                ) : (
                  <>
                    <span className={`font-medium ${off ? "text-slate-500" : "text-slate-900"}`}>{s.subjectName ?? s.subject}</span>
                    {s.component === "PRACTICAL" && <span className="ml-1.5 rounded bg-violet-100 px-1 text-xs text-violet-900">Lab{s.batchScope !== "ALL" ? ` ${s.batchScope}` : ""}</span>}
                    <span className="block text-xs text-slate-500">{[s.teachers, s.room].filter(Boolean).join(" · ")}</span>
                  </>
                )}
              </span>
              {off && (
                <span className="mt-1 block">
                  <Badge tone="amber">{off}</Badge>
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
