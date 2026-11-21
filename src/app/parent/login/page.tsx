import Link from "next/link";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { parentOtp } from "@/db/schema";
import { CODE_TTL_MINUTES, maskPhone, MAX_CODE_TRIES, sha256 } from "@/lib/auth/otp";
import { startOverAction } from "@/server/parent-actions";
import { CHALLENGE_COOKIE, DEMO_COOKIE, getCurrentParent } from "@/server/parent-session";
import { DemoFill } from "@/components/demo-fill";
import { demoParentLogin, localStudentLogins } from "@/server/demo";
import { RequestCodeForm, StudentLoginForm, VerifyCodeForm } from "./forms";

export const metadata = { title: "Student & parent sign in · MEI Polytechnic" };

export default async function ParentLoginPage(props: PageProps<"/parent/login">) {
  if (await getCurrentParent()) redirect("/parent");
  const asStudent = (await props.searchParams).who === "student";
  const jar = await cookies();
  const challenge = jar.get(CHALLENGE_COOKIE)?.value;
  // A live challenge → step 2. The row only tells us the phone to show (masked), never whether it matched.
  const [pending] = challenge
    ? await getDb()
        .select({ phone: parentOtp.phone })
        .from(parentOtp)
        .where(and(eq(parentOtp.challengeHash, sha256(challenge)), isNull(parentOtp.usedAt), gt(parentOtp.expiresAt, new Date()), lt(parentOtp.tries, MAX_CODE_TRIES)))
        .limit(1)
    : [];
  const demoCode = pending ? jar.get(DEMO_COOKIE)?.value : undefined;
  const demoParent = pending || asStudent ? null : await demoParentLogin();
  const localStudents = asStudent && !pending ? await localStudentLogins() : null;
  const tab = (active: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center rounded-md text-sm font-medium ${active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"}`;

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-5 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">{asStudent ? "Student sign in" : "Parent sign in"}</h1>
        <p className="mt-1 text-sm text-slate-500">{asStudent ? "Your timetable, attendance and marks" : "See your child's attendance and marks"} · ಹಾಜರಾತಿ ಮತ್ತು ಅಂಕಗಳು</p>
      </div>
      {!pending && (
        <nav aria-label="Who is signing in" className="mb-3 flex gap-1 rounded-lg bg-slate-200 p-1">
          <Link href="/parent/login?who=student" aria-current={asStudent ? "page" : undefined} className={tab(asStudent)}>
            Student
          </Link>
          <Link href="/parent/login" aria-current={asStudent ? undefined : "page"} className={tab(!asStudent)}>
            Parent
          </Link>
        </nav>
      )}
      <div className="rounded-md border border-slate-300 bg-white p-6">
        {asStudent && !pending ? (
          <StudentLoginForm />
        ) : pending ? (
          <>
            <p className="mb-4 text-sm text-slate-700">
              If the register number and mobile number match our records, a code has been sent on WhatsApp (or SMS) to <span className="font-medium">{maskPhone(pending.phone)}</span>. It is valid for {CODE_TTL_MINUTES} minutes.
            </p>
            {demoCode && (
              <p className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Demo mode, nothing is really sent. Your code: <code className="select-all font-mono text-base font-semibold">{demoCode}</code>
              </p>
            )}
            <VerifyCodeForm />
            <form action={startOverAction} className="mt-4 text-center">
              <button type="submit" className="text-sm text-blue-700 hover:underline">
                No code? Check the details and try again
              </button>
            </form>
          </>
        ) : (
          <RequestCodeForm />
        )}
      </div>
      {localStudents && localStudents.logins.length > 0 && (
        <DemoFill
          title="Test student logins (this laptop only)"
          note={
            localStudents.ready
              ? `Tap a student to fill the form. First password: ${localStudents.password}. Only students who haven't set their own password are listed.`
              : `Set Settings → Student sign-in to "${localStudents.password}" first, or these won't sign in.`
          }
          rows={localStudents.logins.map((s) => ({ label: s.name, detail: `${s.className} · ${s.regNo}`, values: { regNo: s.regNo, password: localStudents.password } }))}
        />
      )}
      {demoParent && (
        <DemoFill
          title="Demo parent (dummy data)"
          note="One guardian number linked to two children. Tap to fill; the code shows on screen."
          rows={demoParent.regNos.map((r) => ({ label: r, detail: demoParent.phone, values: { regNo: r, phone: demoParent.phone } }))}
        />
      )}
      <p className="mt-4 text-center text-xs text-slate-500">
        {asStudent ? "Forgot your password? Ask your class teacher to reset it." : "Only numbers registered with the college can sign in. To add or change your number, contact the class teacher."}
      </p>
      <p className="mt-2 text-center text-xs text-slate-500">
        College staff? <a href="/login" className="text-blue-700 hover:underline">Staff sign in</a>
      </p>
    </div>
  );
}
