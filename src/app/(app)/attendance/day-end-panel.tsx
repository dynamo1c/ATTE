import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { ActionForm, Field, SubmitButton } from "@/components/action-form";
import { Input, Select } from "@/components/ui";
import { canEndDay, canUndoDayEnd, type Actor } from "@/lib/auth/permissions";
import { defaultEndPeriod, endablePeriods, type PeriodTime } from "@/lib/domain/day-end";
import { endDayEarly, undoDayEnd } from "./day-end-actions";

/** Today's early ends for a department's classes, with who pressed it. */
async function todaysEnds(classIds: readonly number[], today: string) {
  if (classIds.length === 0) return [];
  const { rows } = await getDb().execute<{ id: number; classGroupId: number; fromPeriod: number; note: string | null; declaredBy: number; by: string; at: string }>(sql`
    SELECT e.id, e.class_group_id AS "classGroupId", e.from_period AS "fromPeriod", e.note, e.declared_by AS "declaredBy", s.name AS by,
           to_char(e.created_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') AS at
    FROM day_end e JOIN staff s ON s.id = e.declared_by
    WHERE e.date = ${today}::date AND e.class_group_id IN (${sql.join(
      classIds.map((id) => sql`${id}`),
      sql`, `,
    )})
    ORDER BY e.class_group_id`);
  return rows;
}

/**
 * "End the day early" on the department's day grid (today only): shows what was already ended, with undo,
 * and a form for the remaining classes. Hidden from people who can't use it.
 */
export async function DayEndPanel({
  actor,
  departmentId,
  classes,
  periods,
  now,
  today,
}: {
  actor: Actor;
  departmentId: number;
  classes: readonly { id: number; label: string }[];
  periods: readonly PeriodTime[];
  now: string;
  today: string;
}) {
  const ends = await todaysEnds(
    classes.map((c) => c.id),
    today,
  );
  const canEnd = canEndDay(actor, departmentId);
  if (!canEnd && ends.length === 0) return null;
  const label = new Map(classes.map((c) => [c.id, c.label]));
  const start = new Map(periods.map((p) => [p.ordinal, p.startsAt]));
  const open = endablePeriods(periods, now);
  const preselect = defaultEndPeriod(periods, now);
  const remaining = classes.filter((c) => !ends.some((e) => e.classGroupId === c.id));

  return (
    <div className="mb-3 space-y-2">
      {ends.map((e) => (
        <div key={e.id} role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>
            <span className="font-semibold">{label.get(e.classGroupId)}: no more classes today</span> from P{e.fromPeriod} ({start.get(e.fromPeriod)}){e.note ? ` · ${e.note}` : ""}. Ended by {e.by} at {e.at}.
          </span>
          {canUndoDayEnd(actor, departmentId, e.declaredBy) && (
            <ActionForm action={undoDayEnd} confirm={`Bring back today's remaining classes for ${label.get(e.classGroupId)}?`}>
              <input type="hidden" name="id" value={e.id} />
              <SubmitButton variant="secondary" size="sm">
                Undo
              </SubmitButton>
            </ActionForm>
          )}
        </div>
      ))}

      {canEnd && remaining.length > 0 && open.length > 0 && (
        <details className="rounded-md border border-slate-300 bg-white">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-slate-800">End the day early</summary>
          <ActionForm action={endDayEarly} confirm="Stop the rest of today's classes for the ticked classes? Classes already taken are kept." className="space-y-3 border-t border-slate-200 p-3">
            <input type="hidden" name="departmentId" value={departmentId} />
            <fieldset>
              <legend className="mb-1 text-sm font-medium text-slate-700">Classes</legend>
              <div className="flex flex-wrap gap-x-4">
                {remaining.map((c) => (
                  <label key={c.id} className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-800">
                    <input type="checkbox" name="classId" value={c.id} defaultChecked className="size-4" />
                    {c.label}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="No classes from" name="fromPeriod" hint="A period that has already started carries on.">
                <Select id="fromPeriod" name="fromPeriod" defaultValue={preselect ?? undefined}>
                  {open.map((p) => (
                    <option key={p.ordinal} value={p.ordinal}>
                      P{p.ordinal} ({p.startsAt}){p.startsAt < now ? " – running now" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Reason (optional)" name="note" hint="Shown to teachers, students and parents.">
                <Input id="note" name="note" maxLength={120} placeholder="e.g. Function in the auditorium" />
              </Field>
            </div>
            <SubmitButton variant="danger">End the day</SubmitButton>
          </ActionForm>
        </details>
      )}
    </div>
  );
}
