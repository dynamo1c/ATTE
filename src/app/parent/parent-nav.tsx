"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "@/components/ui";

/** Parent portal sections, English with Kannada under it. */
export function ParentNav({ several, student }: { several: boolean; student: boolean }) {
  const pathname = usePathname();
  const home = pathname === "/parent" || /^\/parent\/\d/.test(pathname);
  const items = [
    student
      ? { href: "/parent", en: "My page", kn: "ನನ್ನ ಪುಟ", active: home }
      : { href: "/parent", en: several ? "Children" : "My child", kn: several ? "ಮಕ್ಕಳು" : "ನನ್ನ ಮಗು", active: home },
    { href: "/parent/timetable", en: "Timetable", kn: "ವೇಳಾಪಟ್ಟಿ", active: pathname.startsWith("/parent/timetable") },
    { href: "/parent/updates", en: "Updates", kn: "ಪ್ರಕಟಣೆಗಳು", active: pathname.startsWith("/parent/updates") },
    { href: "/parent/calendar", en: "Calendar", kn: "ಕ್ಯಾಲೆಂಡರ್", active: pathname.startsWith("/parent/calendar") },
  ];
  return (
    <Tabs
      className="mb-0 border-b-0"
      items={items.map((i) => ({
        href: i.href,
        active: i.active,
        label: (
          <span className="flex flex-col py-1 leading-tight">
            {i.en}
            <span className="text-xs font-normal">{i.kn}</span>
          </span>
        ),
      }))}
    />
  );
}
