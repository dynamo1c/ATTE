"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import type { NavItem } from "@/lib/auth/permissions";

const GROUPS: NavItem["group"][] = ["Daily", "Records", "College", "Admin"];
const GROUP_LABEL: Record<NavItem["group"], string> = { Daily: "Daily work", Records: "Records", College: "College", Admin: "Administration" };

/** The menu item that owns this path (the longest matching prefix), so detail pages light up their section. */
function current(items: NavItem[], pathname: string): NavItem | undefined {
  return items
    .filter((i) => (i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Desktop rail: grouped sections; the current item joins the page ground. */
export function SideNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const active = current(items, pathname);
  return (
    <nav aria-label="Main" className="space-y-5 py-2">
      {GROUPS.filter((g) => items.some((i) => i.group === g)).map((g) => (
        <div key={g}>
          <p className="code px-5 pb-1 text-xs uppercase text-blue-200">{GROUP_LABEL[g]}</p>
          <ul>
            {items
              .filter((i) => i.group === g)
              .map((i) => (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={i.href === active?.href ? "page" : undefined}
                    className={`ml-2 flex min-h-10 items-center rounded-l-md px-3 text-[0.9375rem] transition-colors duration-150 ${
                      i.href === active?.href ? "bg-ground font-semibold text-blue-900" : "text-blue-50 hover:bg-blue-800"
                    }`}
                  >
                    {i.label}
                  </Link>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Section names for pages a person can open without a menu item (e.g. the principal viewing Attendance). */
const SECTIONS: Record<string, string> = {
  attendance: "Attendance",
  marks: "Marks",
  leaves: "Leave & OD",
  classes: "Classes",
  students: "Students",
  courses: "Subjects",
  staff: "Staff",
  reports: "Reports",
  messages: "Messages",
  updates: "Updates",
  calendar: "Calendar",
  "staff-leave": "Staff leave",
  "my-class": "My class",
  "change-password": "Change password",
};

/** Phone: the page's section name in the top bar (pages that use PageHeader `section` rely on it). */
export function SectionTitle({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return <>{current(items, pathname)?.label ?? SECTIONS[pathname.split("/")[1]] ?? "MEI Attendance"}</>;
}

/**
 * Phone: Dashboard + three main tasks along the bottom, and "Menu" opening every section in a sheet.
 * The sheet is a modal <dialog> (Escape, focus kept inside) and closes when a page is picked.
 */
export function PhoneNav({ items, bottom, account }: { items: NavItem[]; bottom: NavItem[]; account: ReactNode }) {
  const pathname = usePathname();
  const active = current(items, pathname);
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  useEffect(() => dialog.current?.close(), [pathname]);

  const tab = "relative flex min-h-14 flex-1 flex-col items-center justify-center px-1 text-center text-[0.8125rem] leading-tight";
  return (
    <>
      <nav aria-label="Main tasks" className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-300 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        <ul className="flex">
          {bottom.map((i) => {
            const on = i.href === active?.href;
            return (
              <li key={i.href} className="flex flex-1">
                <Link href={i.href} aria-current={on ? "page" : undefined} className={`${tab} ${on ? "font-semibold text-blue-800" : "text-slate-600"}`}>
                  <span aria-hidden className={`absolute inset-x-3 top-0 h-[3px] rounded-b-sm ${on ? "bg-blue-700" : ""}`} />
                  {i.label}
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1">
            <button type="button" onClick={() => dialog.current?.showModal()} className={`${tab} ${active && !bottom.some((b) => b.href === active.href) ? "font-semibold text-blue-800" : "text-slate-600"}`}>
              <span aria-hidden className={`absolute inset-x-3 top-0 h-[3px] rounded-b-sm ${active && !bottom.some((b) => b.href === active.href) ? "bg-blue-700" : ""}`} />
              Menu
            </button>
          </li>
        </ul>
      </nav>

      <dialog
        ref={dialog}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-lg bg-white p-0 text-slate-900 backdrop:bg-slate-950/40 md:hidden"
      >
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2">
          <p className="font-semibold">Menu</p>
          <button type="button" onClick={close} className="min-h-11 px-3 text-sm font-medium text-blue-700">
            Close
          </button>
        </div>
        <div className="space-y-4 px-2 py-3">
          {GROUPS.filter((g) => items.some((i) => i.group === g)).map((g) => (
            <div key={g}>
              <p className="code px-3 pb-1 text-xs uppercase text-slate-500">{GROUP_LABEL[g]}</p>
              <ul className="grid grid-cols-2 gap-x-2">
                {items
                  .filter((i) => i.group === g)
                  .map((i) => (
                    <li key={i.href}>
                      <Link
                        href={i.href}
                        onClick={close}
                        aria-current={i.href === active?.href ? "page" : undefined}
                        className={`flex min-h-12 items-center rounded-md px-3 text-[0.9375rem] ${i.href === active?.href ? "bg-blue-50 font-semibold text-blue-800" : "text-slate-800 active:bg-slate-100"}`}
                      >
                        {i.label}
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-200 px-2 pb-[max(1rem,env(safe-area-inset-bottom))] pt-1">{account}</div>
      </dialog>
    </>
  );
}
