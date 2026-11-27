import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, Field, SubmitButton } from "@/components/action-form";
import { Badge, Card, Input, NoAccess, PageHeader, Select } from "@/components/ui";
import { canEditTimetable, canViewClass } from "@/lib/auth/permissions";
import { addDays, formatDateShort, todayIn } from "@/lib/domain/dates";
import { activeVersion, isVersionEditable } from "@/lib/domain/timetable";
import { listOfferings, listSlots, listVersions } from "@/server/class-data";
import { requireStaff } from "@/server/current";
import { getClass, parseId } from "@/server/queries";
import { createVersion, deleteVersion } from "../../actions";
import { TimetableEditor } from "./timetable-editor";

export default async function TimetablePage(props: PageProps<"/classes/[id]/timetable">) {
  const me = await requireStaff();
  const id = parseId((await props.params).id);
  const cls = id ? await getClass(id) : null;
  if (!cls) notFound();
  if (!canViewClass(me.actor, cls)) return <NoAccess what="this timetable" />;
  const canManage = canEditTimetable(me.actor, cls);
  const today = todayIn();

  const [versions, offerings] = await Promise.all([listVersions(cls.id), listOfferings(cls.id)]);
  const vParam = parseId(String((await props.searchParams).v ?? ""));
  const current = activeVersion(versions, today);
  const selected = versions.find((v) => v.id === vParam) ?? current ?? versions[0] ?? null;
  const slots = selected ? await listSlots(selected.id) : [];
  const editable = Boolean(selected && canManage && isVersionEditable(selected, today, selected.sessions));

  return (
    <>
      <PageHeader title={`Timetable · ${cls.departmentCode} Sem ${cls.semester}`} back={{ href: `/classes/${cls.id}`, label: `${cls.departmentCode} Sem ${cls.semester}` }} />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-slate-500">Versions:</span>
        {versions.map((v) => (
          <Link
            key={v.id}
            href={`/classes/${cls.id}/timetable?v=${v.id}`}
            className={`rounded-md border px-2 py-1 ${v.id === selected?.id ? "border-blue-600 bg-blue-50 text-blue-800" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}
          >
            From {formatDateShort(v.effectiveFrom)}
            {v.id === current?.id && " · in use"}
            {v.effectiveFrom > today && " · upcoming"}
          </Link>
        ))}
      </div>

      {selected ? (
        <Card
          title={
            <>
              From {formatDateShort(selected.effectiveFrom)} {editable ? <Badge tone="green">Editable</Badge> : <Badge>Locked — classes recorded</Badge>}
            </>
          }
          actions={
            editable && versions.length > 1 ? (
              <ActionForm action={deleteVersion} confirm="Delete this timetable version and all its periods?">
                <input type="hidden" name="versionId" value={selected.id} />
                <SubmitButton variant="danger" size="sm">
                  Delete version
                </SubmitButton>
              </ActionForm>
            ) : null
          }
        >
          {selected.note && <p className="mb-3 text-sm text-slate-500">{selected.note}</p>}
          <TimetableEditor
            versionId={selected.id}
            editable={editable}
            slots={slots}
            offerings={offerings.map((o) => ({ id: o.id, shortName: o.shortName, name: o.name, kind: o.kind }))}
          />
          <p className="mt-3 text-xs text-slate-500">
            {editable ? "“+ Add” puts a class at the times you type; tap a class to see or remove it. P1, P2 … is the order of the day's classes. " : ""}Each block is one attendance session.{" "}
            <span className="rounded bg-violet-100 px-1">Lab</span> <span className="rounded bg-slate-200 px-1">Activity</span>
          </p>
        </Card>
      ) : (
        <Card>
          <p className="text-sm text-slate-600">No timetable yet.</p>
        </Card>
      )}

      {canManage && (
        <Card title="Change the timetable from a date" className="mt-6">
          <p className="mb-3 text-sm text-slate-600">
            Classes already recorded keep their old timetable. A new version starts on the date you choose; copy the current one and then edit it.
          </p>
          <ActionForm action={createVersion} className="grid gap-3 sm:grid-cols-3 sm:items-end">
            <input type="hidden" name="classId" value={cls.id} />
            <Field label="Starts on" name="effectiveFrom">
              <Input id="effectiveFrom" name="effectiveFrom" type="date" min={addDays(today, 1)} defaultValue={addDays(today, 1)} />
            </Field>
            <Field label="Copy periods from" name="copyFrom">
              <Select id="copyFrom" name="copyFrom" defaultValue={current?.id ?? ""}>
                <option value="">Start empty</option>
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Version from {formatDateShort(v.effectiveFrom)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Note (optional)" name="note">
              <Input id="note" name="note" placeholder="Revised after HOD meeting" />
            </Field>
            <SubmitButton variant="secondary">Create new version</SubmitButton>
          </ActionForm>
        </Card>
      )}
    </>
  );
}

