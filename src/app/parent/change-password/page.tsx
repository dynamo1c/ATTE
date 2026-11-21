import { redirect } from "next/navigation";
import { requireParent } from "@/server/parent-session";
import { StudentPasswordForm } from "../login/forms";

export const metadata = { title: "Set your password · MEI Polytechnic" };

export default async function StudentPasswordPage() {
  const me = await requireParent({ allowPasswordChange: true });
  if (me.kind !== "STUDENT") redirect("/parent");
  return (
    <div className="mx-auto max-w-sm">
      <h1 className="mb-1 text-xl font-semibold text-slate-900">{me.mustChangePassword ? "Set your own password" : "Change your password"}</h1>
      <p className="mb-4 text-sm text-slate-600">
        {me.mustChangePassword ? "Everyone starts with the same first password, so choose your own before you continue." : "Saving signs you out on your other devices."}
      </p>
      <div className="rounded-md border border-slate-300 bg-white p-6">
        <StudentPasswordForm />
      </div>
    </div>
  );
}
