import { Tabs } from "@/components/ui";

/** `showMarks` is false for the principal (no marks screens). */
export function ReportTabs({ active, showMarks = true }: { active: "attendance" | "marks"; showMarks?: boolean }) {
  const tabs = [
    { key: "attendance", href: "/reports/attendance", label: "Shortage" },
    ...(showMarks ? [{ key: "marks", href: "/reports/marks", label: "Low marks" }] : []),
  ];
  return <Tabs items={tabs.map((t) => ({ href: t.href, label: t.label, active: t.key === active }))} />;
}
