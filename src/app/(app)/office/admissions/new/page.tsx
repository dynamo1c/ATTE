import { Card, NoAccess, PageHeader } from "@/components/ui";
import { canManageOffice } from "@/lib/auth/permissions";
import { todayIn } from "@/lib/domain/dates";
import { requireStaff } from "@/server/current";
import { loadOfficeDepartments } from "@/server/office-data";
import { AdmissionForm } from "../admission-form";

export const metadata = { title: "New admission · MEI Attendance" };

export default async function NewAdmissionPage() {
  const me = await requireStaff();
  if (!canManageOffice(me.actor)) return <NoAccess what="new admissions" />;
  const departments = await loadOfficeDepartments("ALL");

  return (
    <>
      <PageHeader title="New admission" back={{ href: "/office/admissions", label: "Admissions" }} subtitle="The student joins the department's first-year class (Sem 1), or Sem 3 for lateral entry." />
      <Card>
        <AdmissionForm departments={departments.map((d) => ({ code: d.code, name: d.name }))} today={todayIn()} />
      </Card>
    </>
  );
}
