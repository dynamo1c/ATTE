import { redirect } from "next/navigation";

/** Classes not yet entered now live only in the Attendance tab (teachers and the department's HOD). */
export default function ComplianceReport() {
  redirect("/attendance?view=pending&scope=department");
}
