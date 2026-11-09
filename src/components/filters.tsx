"use client";

/**
 * The one filter bar every list uses. A plain GET form, so filters live in the URL and the page is
 * rendered on the server. A changed select applies at once and the search applies on Enter; without
 * JavaScript the "Show" button does both.
 */
import Link from "next/link";
import type { FormEvent, ReactNode } from "react";
import { buttonClass, cx, Input, Select } from "./ui";

/** A GET form that applies as soon as a select, checkbox or date changes. */
export function FilterForm({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <form method="get" className={cx("no-print", className)} onChange={autoSubmit}>
      {children}
    </form>
  );
}

function autoSubmit(e: FormEvent<HTMLFormElement>) {
  const t = e.target as HTMLElement;
  if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && (t.type === "checkbox" || t.type === "date"))) e.currentTarget.requestSubmit();
}

export function FilterBar({ children, clearHref, active, count, className }: { children: ReactNode; clearHref: string; active: boolean; count?: ReactNode; className?: string }) {
  return (
    <form
      method="get"
      role="search"
      className={cx("no-print mb-4", className)}
      onChange={autoSubmit}
    >
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        {children}
        <noscript>
          <button type="submit" className={buttonClass("secondary")}>
            Show
          </button>
        </noscript>
      </div>
      {(active || count !== undefined) && (
        <p className="mt-2 flex min-h-9 items-center gap-4 text-sm text-slate-600">
          {count}
          {active && (
            <Link href={clearHref} className="font-medium text-blue-700 hover:underline">
              Clear filters
            </Link>
          )}
        </p>
      )}
    </form>
  );
}

export function FilterSelect({ name, label, value, options, all }: { name: string; label: string; value: string; options: { value: string | number; label: string }[]; all: string }) {
  return (
    <Select name={name} aria-label={label} defaultValue={value} className={cx("w-full min-w-0 sm:w-auto", value && "border-blue-600 bg-blue-50 font-medium text-blue-900")}>
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}

export function FilterSearch({ name = "q", value, placeholder }: { name?: string; value: string; placeholder: string }) {
  return <Input type="search" name={name} defaultValue={value} placeholder={placeholder} aria-label={placeholder} enterKeyHint="search" className="col-span-2 w-full sm:w-64" />;
}

/** A yes/no filter (e.g. "No parent number"). */
export function FilterCheck({ name, label, checked }: { name: string; label: string; checked: boolean }) {
  return (
    <label className="col-span-2 flex min-h-11 items-center gap-2 text-sm text-slate-800 sm:col-span-1">
      <input type="checkbox" name={name} value="1" defaultChecked={checked} className="size-4" />
      {label}
    </label>
  );
}
