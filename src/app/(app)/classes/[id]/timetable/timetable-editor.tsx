"use client";

import { useEffect, useRef, useState } from "react";
import { ActionForm, Field, SubmitButton } from "@/components/action-form";
import { Input, Select, buttonClass, cx } from "@/components/ui";
import { dayBlocks } from "@/lib/domain/day-grid";
import { allowedComponents, freeScopes, type BatchScope, type CourseKind } from "@/lib/domain/timetable";
import type { SlotRow } from "@/server/class-data";
import { addSlot, deleteSlot } from "../../actions";

interface Offering {
  id: number;
  shortName: string;
  name: string;
  kind: CourseKind;
}

const DAYS = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_LONG = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SCOPE_LABEL: Record<BatchScope, string> = { ALL: "Whole class", B1: "B1", B2: "B2" };

/** `batch`: adding the other batch next to one already there; `lab`: that one is a lab. */
type Target = { mode: "add"; weekday: number; startsAt: string; endsAt: string; batch: BatchScope; lab: boolean } | { mode: "view"; slotId: number } | null;

/** "HH:MM" plus minutes, capped at 23:59. */
function later(t: string, minutes: number) {
  const m = Math.min(Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) + minutes, 23 * 60 + 59);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/**
 * Timetable editor: each day lists its classes in time order (P1, P2 … is just that order). "+ Add" puts a
 * class at the times the teacher types; tap a class to see or remove it. Laptop: the week, one row per day.
 * Phone: one day at a time. The server refuses the same students or the same teacher twice at once.
 */
export function TimetableEditor({ versionId, editable, slots, offerings }: { versionId: number; editable: boolean; slots: SlotRow[]; offerings: Offering[] }) {
  const [target, setTarget] = useState<Target>(null);
  const [day, setDay] = useState(1);
  const dialog = useRef<HTMLDialogElement>(null);

  const viewing = target?.mode === "view" ? slots.find((s) => s.id === target.slotId) : undefined;
  // A class that was just removed (here or by someone else) closes its dialog instead of leaving it empty.
  const open = target?.mode === "add" || viewing !== undefined;
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  /** One day's classes, grouped by overlapping time (B1 and B2 side by side), then "+ Add". */
  const dayView = (d: number, vertical: boolean) => {
    const blocks = dayBlocks(slots.filter((s) => s.weekday === d));
    const next = blocks.at(-1)?.to ?? "09:00";
    return (
      <div className={cx("flex gap-2", vertical ? "flex-col" : "flex-wrap")}>
        {blocks.map((b, i) => {
          const free = freeScopes(b.sessions, d, { startsAt: b.from, endsAt: b.to });
          return (
            <div key={b.from} className={cx("rounded-md border border-slate-200 p-1.5", !vertical && "w-44")}>
              <p className="mb-1 flex justify-between px-0.5 text-xs tabular-nums text-slate-500">
                <span className="font-medium text-slate-700">P{i + 1}</span>
                {b.from}–{b.to}
              </p>
              <div className="flex flex-col gap-1">
                {b.sessions.map((s) => (
                  <Block key={s.id} slot={s} own={s.startsAt !== b.from || s.endsAt !== b.to} onClick={() => setTarget({ mode: "view", slotId: s.id })} />
                ))}
                {editable && free.length > 0 && free.length < 3 && (
                  <button
                    type="button"
                    onClick={() => setTarget({ mode: "add", weekday: d, startsAt: b.from, endsAt: b.to, batch: free.length === 1 ? free[0] : "ALL", lab: b.sessions.some((x) => x.component === "PRACTICAL") })}
                    className="min-h-9 rounded border border-dashed border-slate-300 px-2 text-left text-xs text-slate-600 hover:border-blue-400 hover:text-blue-700"
                  >
                    + {free.map((x) => SCOPE_LABEL[x]).join(" / ")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {editable && (
          <button
            type="button"
            onClick={() => setTarget({ mode: "add", weekday: d, startsAt: next, endsAt: later(next, 60), batch: "ALL", lab: false })}
            aria-label={`Add a class on ${DAY_LONG[d]}`}
            className={cx("rounded-md border border-dashed border-slate-300 px-3 text-sm text-slate-600 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700", vertical ? "min-h-11 text-left" : "min-h-20 w-28")}
          >
            + Add
          </button>
        )}
        {!editable && blocks.length === 0 && <p className="py-1 text-sm text-slate-400">No classes</p>}
      </div>
    );
  };

  return (
    <>
      {/* Laptop: the week, one row per day */}
      <div className="hidden divide-y divide-slate-200 md:block">
        {[1, 2, 3, 4, 5, 6].map((d) => (
          <div key={d} className="flex gap-3 py-2">
            <div className="w-12 shrink-0 pt-1 text-sm font-medium text-slate-700">{DAYS[d]}</div>
            <div className="min-w-0 flex-1">{dayView(d, false)}</div>
          </div>
        ))}
      </div>

      {/* Phone: one day */}
      <div className="md:hidden">
        <div role="tablist" aria-label="Day" className="mb-2 grid grid-cols-6 gap-1">
          {[1, 2, 3, 4, 5, 6].map((d) => (
            <button
              key={d}
              type="button"
              role="tab"
              aria-selected={d === day}
              onClick={() => setDay(d)}
              className={cx("min-h-11 rounded-md text-sm font-medium", d === day ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700")}
            >
              {DAYS[d]}
            </button>
          ))}
        </div>
        {dayView(day, true)}
      </div>

      <dialog
        ref={dialog}
        onClose={() => setTarget(null)}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-lg border border-slate-300 bg-white p-0 shadow-xl backdrop:bg-slate-900/40"
      >
        {target?.mode === "add" && (
          <AddForm key={`${target.weekday}-${target.startsAt}-${target.batch}`} versionId={versionId} target={target} offerings={offerings} onDone={() => setTarget(null)} />
        )}
        {viewing && (
          <div className="p-4">
            <h2 className="text-base font-semibold text-slate-900">{viewing.kind === "ACTIVITY" ? viewing.activity || "Activity period" : (viewing.subjectName ?? viewing.subject)}</h2>
            <dl className="mt-2 grid grid-cols-[6rem_1fr] gap-y-1 text-sm">
              <dt className="text-slate-500">When</dt>
              <dd>
                {DAY_LONG[viewing.weekday]} · {viewing.startsAt}–{viewing.endsAt}
              </dd>
              {viewing.kind === "CLASS" && (
                <>
                  <dt className="text-slate-500">Part</dt>
                  <dd>{viewing.component === "PRACTICAL" ? "Lab" : "Theory"}</dd>
                  <dt className="text-slate-500">Who</dt>
                  <dd>{SCOPE_LABEL[viewing.batchScope]}</dd>
                  <dt className="text-slate-500">Teacher</dt>
                  <dd>{viewing.teachers ?? <span className="text-amber-800">No teacher assigned yet (class page)</span>}</dd>
                </>
              )}
              {viewing.room && (
                <>
                  <dt className="text-slate-500">Room</dt>
                  <dd>{viewing.room}</dd>
                </>
              )}
            </dl>
            <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
              {editable && (
                <ActionForm action={deleteSlot} confirm="Remove this from the timetable?" onSuccess={() => setTarget(null)} className="mr-auto">
                  <input type="hidden" name="slotId" value={viewing.id} />
                  <SubmitButton variant="danger" size="sm">
                    Remove
                  </SubmitButton>
                </ActionForm>
              )}
              <button type="button" onClick={() => setTarget(null)} className={buttonClass("secondary", "sm")}>
                Close
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

function AddForm({ versionId, target, offerings, onDone }: { versionId: number; target: Extract<Target, { mode: "add" }>; offerings: Offering[]; onDone: () => void }) {
  const labSubjects = offerings.filter((o) => allowedComponents(o.kind).includes("PRACTICAL"));
  const [kind, setKind] = useState<"CLASS" | "LABS" | "ACTIVITY">(offerings.length ? "CLASS" : "ACTIVITY");
  const [offeringId, setOfferingId] = useState((target.lab ? labSubjects[0] : undefined)?.id ?? offerings[0]?.id ?? 0);
  const parts = allowedComponents(offerings.find((o) => o.id === offeringId)?.kind ?? "INTEGRATED");
  const [component, setComponent] = useState<"THEORY" | "PRACTICAL">(target.lab ? "PRACTICAL" : parts[0]);
  const part = parts.includes(component) ? component : parts[0];
  const labOptions = (
    <>
      <option value="">— none —</option>
      {labSubjects.map((o) => (
        <option key={o.id} value={o.id}>
          {o.shortName} – {o.name}
        </option>
      ))}
    </>
  );

  return (
    <ActionForm action={addSlot} onSuccess={onDone} className="space-y-3 p-4">
      <h2 className="text-base font-semibold text-slate-900">Add to {DAY_LONG[target.weekday]}</h2>
      <input type="hidden" name="versionId" value={versionId} />
      <input type="hidden" name="weekday" value={target.weekday} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts" name="startsAt">
          <Input id="startsAt" name="startsAt" type="time" defaultValue={target.startsAt} required />
        </Field>
        <Field label="Ends" name="endsAt">
          <Input id="endsAt" name="endsAt" type="time" defaultValue={target.endsAt} required />
        </Field>
      </div>
      <Field label="Type" name="kind">
        <Select id="kind" name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {offerings.length > 0 && <option value="CLASS">Class</option>}
          {labSubjects.length > 0 && <option value="LABS">Lab – B1 and B2 (each its own lab)</option>}
          <option value="ACTIVITY">Activity</option>
        </Select>
      </Field>

      {kind === "CLASS" && (
        <>
          <Field label="Subject" name="offeringId">
            <Select id="offeringId" name="offeringId" value={offeringId} onChange={(e) => setOfferingId(Number(e.target.value))}>
              {offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.shortName} – {o.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Part" name="component">
              <Select id="component" name="component" value={part} onChange={(e) => setComponent(e.target.value as "THEORY" | "PRACTICAL")}>
                {parts.map((c) => (
                  <option key={c} value={c}>
                    {c === "PRACTICAL" ? "Lab" : "Theory"}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Who" name="batchScope">
              <Select id="batchScope" name="batchScope" defaultValue={target.batch}>
                {(["ALL", "B1", "B2"] as const).map((b) => (
                  <option key={b} value={b}>
                    {SCOPE_LABEL[b]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Room (optional)" name="room">
            <Input id="room" name="room" maxLength={40} placeholder="e.g. Room 12" />
          </Field>
        </>
      )}

      {kind === "LABS" && (
        <>
          <input type="hidden" name="component" value="PRACTICAL" />
          <input type="hidden" name="batchScope" value="ALL" />
          {(["b1", "b2"] as const).map((b) => (
            <div key={b} className="grid grid-cols-[1fr_8rem] gap-3">
              <Field label={`${b.toUpperCase()} lab`} name={`${b}OfferingId`}>
                <Select id={`${b}OfferingId`} name={`${b}OfferingId`} defaultValue="">
                  {labOptions}
                </Select>
              </Field>
              <Field label="Room" name={`${b}Room`}>
                <Input id={`${b}Room`} name={`${b}Room`} maxLength={40} placeholder={b === "b1" ? "CS Lab 1" : "CS Lab 2"} />
              </Field>
            </div>
          ))}
          <p className="text-xs text-slate-500">Leave one batch at “none” to add only the other.</p>
        </>
      )}

      {kind === "ACTIVITY" && (
        <>
          <input type="hidden" name="component" value="THEORY" />
          <input type="hidden" name="batchScope" value="ALL" />
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <Field label="Which activity" name="activity">
              <Input id="activity" name="activity" maxLength={60} placeholder="e.g. Sports, Library, Seminar" />
            </Field>
            <Field label="Room" name="room">
              <Input id="room" name="room" maxLength={40} placeholder="Optional" />
            </Field>
          </div>
        </>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className={buttonClass("secondary")}>
          Cancel
        </button>
        <SubmitButton>Add</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** `own`: show the class's times (it doesn't fill its whole group). */
function Block({ slot: s, own, onClick }: { slot: SlotRow; own: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "min-h-11 w-full rounded border px-2 py-1 text-left text-xs",
        s.kind === "ACTIVITY" ? "border-slate-200 bg-slate-100 text-slate-600" : s.component === "PRACTICAL" ? "border-violet-200 bg-violet-50" : "border-blue-200 bg-blue-50",
      )}
    >
      <span className="block font-medium text-slate-900">
        {s.kind === "ACTIVITY" ? s.activity || "Activity" : s.subject}
        {s.component === "PRACTICAL" && " Lab"}
        {s.batchScope !== "ALL" && <span className="ml-1 rounded bg-white px-1 text-[0.6875rem] text-slate-700">{s.batchScope}</span>}
      </span>
      {own && <span className="block tabular-nums text-slate-600">{s.startsAt}–{s.endsAt}</span>}
      {s.teachers && <span className="block truncate text-slate-500">{s.teachers}</span>}
      {!s.teachers && s.kind === "CLASS" && <span className="block text-amber-800">No teacher</span>}
      {s.room && <span className="block text-slate-500">{s.room}</span>}
    </button>
  );
}
