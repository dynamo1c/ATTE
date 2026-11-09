import Link from "next/link";
import { ROLE_LABEL, bottomNavFor, navFor, type Role } from "@/lib/auth/permissions";
import { logoutAction } from "@/server/auth-actions";
import { requireStaff } from "@/server/current";
import { Logo } from "@/components/ui";
import { PhoneNav, SectionTitle, SideNav } from "./nav-links";

/**
 * Staff shell. Laptop: coach-blue rail with grouped sections. Phone: blue top bar with the section
 * name, Dashboard + three main tasks along the bottom, everything else under "Menu".
 */
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await requireStaff();
  const nav = navFor(me.actor);
  const roles = [...new Set(me.actor.grants.map((g) => g.role))] as Role[];

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <header className="app-bar sticky top-0 z-20 flex h-14 items-center gap-3 bg-blue-700 px-4 md:hidden">
        <Link href="/" className="rounded-md bg-white px-1.5 py-1" aria-label="Dashboard">
          <Logo className="h-7" />
        </Link>
        <p className="min-w-0 flex-1 truncate text-[1.0625rem] font-semibold text-white">
          <SectionTitle items={nav} />
        </p>
      </header>

      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto bg-blue-700 md:flex">
        <Link href="/" className="mx-4 mb-3 mt-4 block rounded-md bg-white px-3 py-2.5">
          <Logo className="h-11" />
          <span className="code mt-1 block text-xs uppercase text-slate-600">Attendance &amp; Marks</span>
        </Link>
        <div className="flex-1">
          <SideNav items={nav} />
        </div>
        <div className="border-t border-blue-600 px-2 py-3 text-blue-50">
          <Account name={me.name} roles={roles} tone="dark" />
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-10 md:pt-8 lg:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>

      <PhoneNav items={nav} bottom={bottomNavFor(me.actor, nav)} account={<Account name={me.name} roles={roles} tone="light" />} />
    </div>
  );
}

function Account({ name, roles, tone }: { name: string; roles: Role[]; tone: "dark" | "light" }) {
  const link = tone === "dark" ? "text-white hover:underline" : "text-blue-700 hover:underline";
  return (
    <div className="px-3 pt-2">
      <p className={`truncate font-semibold ${tone === "dark" ? "text-white" : "text-slate-900"}`}>{name}</p>
      <p className={`truncate text-sm ${tone === "dark" ? "text-blue-200" : "text-slate-600"}`}>{roles.map((r) => ROLE_LABEL[r]).join(" · ")}</p>
      <div className="mt-1 flex gap-5 text-sm">
        <Link href="/change-password" className={`flex min-h-11 items-center ${link}`}>
          Change password
        </Link>
        <form action={logoutAction}>
          <button type="submit" className={`min-h-11 ${link}`}>
            Sign out
          </button>
        </form>
      </div>
    </div>
  );
}
