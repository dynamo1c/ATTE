import Link from "next/link";
import { Card, NoAccess, PageHeader } from "@/components/ui";
import { officeDepartmentScope } from "@/lib/auth/permissions";
import { requireStaff } from "@/server/current";
import { countPendingAdmissions, loadExamCounts } from "@/server/office-data";
import { getCurrentTerm } from "@/server/queries";

export const metadata = { title: "Office · MEI Attendance" };

export default async function OfficePage() {
  const me = await requireStaff();
  const scope = officeDepartmentScope(me.actor);
  if (scope !== "ALL" && scope.length === 0) return <NoAccess what="the office" />;
  const pending = await countPendingAdmissions(scope);
  const term = await getCurrentTerm();
  const examCounts = term ? (await loadExamCounts(term.id)).filter((c) => scope === "ALL" || scope.includes(c.departmentId)) : [];
  const examTotal = examCounts.reduce((n, c) => n + c.total, 0);
  const examGiven = examCounts.reduce((n, c) => n + c.given, 0);

  return (
    <>
      <PageHeader section title="Office" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/office/admissions" className="block hover:opacity-90">
          <Card title="Admissions">
            <p className="text-sm text-slate-600">Who was admitted, and which documents and fees are still pending.</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">
              {pending} <span className="text-sm font-normal text-slate-600">{pending === 1 ? "student with items pending" : "students with items pending"}</span>
            </p>
          </Card>
        </Link>
        <Link href="/office/exam-forms" className="block hover:opacity-90">
          <Card title="Exam forms">
            <p className="text-sm text-slate-600">Exam forms handed in each term, and back papers.</p>
            <p className="mt-3 text-2xl font-semibold tabular-nums text-slate-900">
              {examGiven} <span className="text-sm font-normal text-slate-600">of {examTotal} given</span>
            </p>
          </Card>
        </Link>
      </div>
    </>
  );
}
