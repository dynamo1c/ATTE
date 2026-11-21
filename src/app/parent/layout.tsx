import Link from "next/link";
import { Logo } from "@/components/ui";
import { formatIndianMobile } from "@/lib/domain/phone";
import { parentLogoutAction } from "@/server/parent-actions";
import { getCurrentParent } from "@/server/parent-session";
import { ParentNav } from "./parent-nav";

export const metadata = { title: "Student & parent portal · MEI Polytechnic" };

export default async function ParentLayout({ children }: LayoutProps<"/parent">) {
  const me = await getCurrentParent();
  return (
    <div className="min-h-screen">
      <header className="bg-blue-700">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/parent" className="flex min-w-0 items-center gap-3">
            <span className="shrink-0 rounded-md bg-white px-1.5 py-1">
              <Logo className="h-8" />
            </span>
            <span className="min-w-0 text-white">
              <span className="block truncate font-semibold">{me?.kind === "STUDENT" ? "Student portal" : "Parent portal"}</span>
              <span className="block truncate text-sm text-blue-100">{me?.kind === "STUDENT" ? "ವಿದ್ಯಾರ್ಥಿ ಪೋರ್ಟಲ್" : "ಪೋಷಕರ ಪೋರ್ಟಲ್"}</span>
            </span>
          </Link>
          {me && (
            <div className="no-print flex shrink-0 items-center gap-3 text-sm">
              <span className="hidden text-blue-100 sm:inline">{me.phone ? formatIndianMobile(me.phone) : me.children[0]?.name}</span>
              {me.kind === "STUDENT" && !me.mustChangePassword && (
                <Link href="/parent/change-password" className="hidden min-h-10 items-center text-blue-100 hover:text-white sm:flex">
                  Password
                </Link>
              )}
              <form action={parentLogoutAction}>
                <button type="submit" className="min-h-10 rounded-md border border-blue-300 px-3 text-white hover:bg-blue-800">
                  Sign out
                </button>
              </form>
            </div>
          )}
        </div>
      </header>
      {me && me.children.length > 0 && !me.mustChangePassword && (
        <div className="border-b border-slate-300 bg-white">
          <div className="mx-auto max-w-4xl px-4">
            <ParentNav several={me.children.length > 1} student={me.kind === "STUDENT"} />
          </div>
        </div>
      )}
      <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
    </div>
  );
}
