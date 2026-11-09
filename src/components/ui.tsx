/** Small, dependency-free UI primitives (DESIGN.md: the reservation chart). Server-safe (no hooks). */
import Image from "next/image";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const buttonClass = (variant: "primary" | "secondary" | "danger" | "ghost" = "primary", size: "sm" | "md" = "md") =>
  cx(
    "inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60",
    size === "sm" ? "h-9 px-3 text-sm" : "h-11 px-4 text-[0.9375rem] md:h-10 md:text-sm",
    variant === "primary" && "bg-blue-700 text-white hover:bg-blue-800 active:bg-blue-900",
    variant === "secondary" && "border border-slate-300 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50",
    variant === "danger" && "border border-red-300 bg-white text-red-700 hover:bg-red-50",
    variant === "ghost" && "text-blue-700 hover:bg-blue-50",
  );

export function LinkButton({ variant, size, className, ...props }: ComponentProps<typeof Link> & { variant?: Parameters<typeof buttonClass>[0]; size?: "sm" | "md" }) {
  return <Link className={cx(buttonClass(variant, size), className)} {...props} />;
}

/** College emblem + wordmark (cropped from the official logo, MEilogo.png). Size it with a h-* class. */
export function Logo({ className = "h-9" }: { className?: string }) {
  return <Image src="/mei-logo.png" width={498} height={200} alt="MEI Polytechnic" priority className={cx("w-auto", className)} />;
}

export const inputClass =
  "block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-900 placeholder:text-slate-500 hover:border-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:bg-slate-100 md:text-sm";

/**
 * The default full width and padding give way to what the caller asks for (both in one class list,
 * CSS order would decide: a compact h-8 py-1 filter kept py-2 and clipped its text).
 */
const fieldClass = (className?: string) => {
  let c = inputClass;
  if (className && /(^|\s)w-/.test(className)) c = c.replace(" w-full", "");
  if (className && /(^|\s)py-/.test(className)) c = c.replace(" py-2", "");
  return c;
};

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(fieldClass(className), "min-h-11 md:min-h-10", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(fieldClass(className), "min-h-11 pr-8 md:min-h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(fieldClass(className), className)} rows={3} {...props} />;
}

/** `section`: the title is the section name already shown in the phone top bar, so phones skip it. */
export function PageHeader({ title, subtitle, actions, back, section }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; back?: { href: string; label: string }; section?: boolean }) {
  return (
    <div className={cx("mb-5", section && !subtitle && !actions && !back && "max-md:sr-only")}>
      {back && (
        <Link href={back.href} className="no-print -ml-1 inline-flex min-h-9 items-center gap-1 px-1 text-sm font-medium text-blue-700 hover:underline">
          <Chevron dir="left" /> {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h1 className={cx("text-2xl font-semibold leading-tight text-slate-900 [text-wrap:balance]", section && "max-md:sr-only")}>{title}</h1>
          {subtitle && <p className="mt-1 max-w-prose text-sm text-slate-600">{subtitle}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/** A white ruled sheet on the chart-paper ground. */
export function Card({ title, actions, children, className, flush, id }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean; id?: string }) {
  return (
    <section id={id} className={cx("scroll-mt-20 rounded-md border border-slate-300 bg-white", className)}>
      {(title || actions) && (
        <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-slate-200 px-4 py-2">
          {title && <h2 className="text-[0.9375rem] font-semibold text-slate-900">{title}</h2>}
          {actions}
        </header>
      )}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

const TONES = {
  slate: "bg-slate-100 text-slate-700",
  blue: "bg-blue-50 text-blue-800",
  green: "bg-green-50 text-green-800",
  amber: "bg-amber-50 text-amber-900",
  red: "bg-red-50 text-red-800",
  violet: "bg-violet-50 text-violet-800",
} as const;
export type Tone = keyof typeof TONES;
/** Pale status cells get an edge in their own hue, so a pale "Late" still reads as a box on white. */
const PALE_EDGE: Record<Tone, string> = { slate: "border-slate-300", blue: "border-blue-200", green: "border-green-300", amber: "border-amber-400", red: "border-red-300", violet: "border-violet-300" };

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: Tone }) {
  return <span className={cx("inline-flex items-center rounded-sm px-1.5 py-0.5 text-xs font-medium", TONES[tone])}>{children}</span>;
}

/**
 * The chart's status cell: one short word in a fixed-width box, the same place on every row.
 * `solid` is for alarms that need action (short, absent, to enter); all-clear stays pale; outline is not started.
 */
export function StatusCell({ children, tone = "slate", solid, outline, title, className }: { children: ReactNode; tone?: Tone; solid?: boolean; outline?: boolean; title?: string; className?: string }) {
  const solidTones: Record<Tone, string> = {
    slate: "bg-slate-600 text-white",
    blue: "bg-blue-700 text-white",
    green: "bg-green-700 text-white",
    amber: "bg-amber-500 text-amber-950",
    red: "bg-red-700 text-white",
    violet: "bg-violet-700 text-white",
  };
  return (
    <span
      title={title}
      className={cx(
        "code inline-flex h-7 min-w-14 items-center justify-center rounded-sm px-2 text-xs uppercase",
        outline ? "border border-slate-300 bg-white text-slate-500" : solid ? solidTones[tone] : cx("border", TONES[tone], PALE_EDGE[tone]),
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Table wrapper. On phones a `chart` table turns each row into a chart entry (globals.css); laptops get a ruled table. */
export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="-mx-4 overflow-x-auto max-md:first:-mt-4 max-md:last:-mb-4 sm:mx-0">
      <table className="chart w-full border-collapse text-sm [&_tr:last-child]:border-b-0">{children}</table>
    </div>
  );
}

export function Th({ children, className, ...props }: ComponentProps<"th">) {
  return (
    <th className={cx("border-b border-slate-300 px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500", className)} {...props}>
      {children}
    </th>
  );
}

/** `cell="status"` pins the cell right on phones; `cell="hide"` drops it there; `label` prefixes it there. */
export function Td({ children, className, cell, label, ...props }: ComponentProps<"td"> & { cell?: "status" | "hide"; label?: string }) {
  return (
    <td data-cell={cell} data-label={label} className={cx("border-b border-slate-200 px-3 py-2.5 align-top text-slate-800", className)} {...props}>
      {children}
    </td>
  );
}

export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-4 py-8 text-center text-sm text-slate-600">
      <p className="mx-auto max-w-prose">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function NoAccess({ what = "this page" }: { what?: string }) {
  return (
    <div className="rounded-md border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
      You don&apos;t have access to {what}. If you think this is wrong, contact the college admin.
    </div>
  );
}

/** A figure with its label, for report summaries. `tone` colours the number when it needs action. */
export function Stat({ label, value, hint, tone, href }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "red" | "amber"; href?: string }) {
  const body = (
    <>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className={cx("mt-0.5 text-3xl font-semibold leading-none tabular-nums", tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-800" : "text-slate-900")}>{value}</dd>
      {hint && <p className="mt-1.5 text-xs text-slate-600">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="block border-slate-200 bg-white p-4 hover:bg-blue-50">
      {body}
    </Link>
  ) : (
    <div className="bg-white p-4">{body}</div>
  );
}

/** Figures in one ruled strip (no separate boxes). */
export function Stats({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cx("grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-300 bg-slate-300 lg:auto-cols-fr lg:grid-flow-col [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1", className)}>{children}</dl>;
}

/** View switch: links that keep state in the URL. The current one is underlined in coach blue. */
export function Tabs({ items, className, aside }: { items: { href: string; label: ReactNode; active: boolean; count?: number }[]; className?: string; aside?: ReactNode }) {
  return (
    <nav aria-label="Views" className={cx("no-print -mx-4 mb-4 overflow-x-auto overflow-y-hidden border-b border-slate-300 px-4 sm:mx-0 sm:px-0", className)}>
      <ul className="flex items-center gap-1">
        {items.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.active ? "page" : undefined}
              className={cx(
                "-mb-px flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-sm",
                t.active ? "border-blue-700 font-semibold text-blue-800" : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
              )}
            >
              {t.label}
              {t.count ? <span className="code rounded-sm bg-amber-100 px-1.5 text-xs text-amber-900">{t.count}</span> : null}
            </Link>
          </li>
        ))}
        {aside && <li className="ml-auto shrink-0 pl-2">{aside}</li>}
      </ul>
    </nav>
  );
}

/** Row link arrow / back arrow, drawn (not a text glyph). */
export function Chevron({ dir = "right", className }: { dir?: "right" | "left" | "down"; className?: string }) {
  const d = dir === "right" ? "M6 3l5 5-5 5" : dir === "left" ? "M10 3L5 8l5 5" : "M3 6l5 5 5-5";
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cx("size-4 shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

/** A chart row that links somewhere: main text left, status cell right. */
export function RowLink({ href, children, status }: { href: string; children: ReactNode; status?: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center gap-3 border-b border-slate-200 px-4 py-2.5 last:border-b-0 hover:bg-blue-50">
      <span className="min-w-0 flex-1">{children}</span>
      {status}
      <Chevron className="text-slate-400" />
    </Link>
  );
}

/**
 * Phone form of a matrix row (tests of a subject, subjects of a student): one strip of equal cells,
 * code on top and the value under it. Put it in a `md:hidden` cell and give the desktop columns
 * `cell="hide"`, so the laptop keeps its ruled table and the phone never scrolls sideways.
 */
export function ValueStrip({ items }: { items: { key: string; code: ReactNode; value: ReactNode; tone?: "red" | "amber" | "muted"; title?: string }[] }) {
  return (
    <ul className="mt-1.5 grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1">
      {items.map((i) => (
        <li
          key={i.key}
          title={i.title}
          className={cx(
            "flex h-11 flex-col items-center justify-center rounded-sm border text-center",
            i.tone === "red" ? "border-red-300 bg-red-50 text-red-900" : i.tone === "amber" ? "border-amber-400 bg-amber-50 text-amber-950" : i.tone === "muted" ? "border-slate-200 bg-slate-50 text-slate-500" : "border-slate-300 bg-white text-slate-900",
          )}
        >
          <span className="code max-w-full truncate px-0.5 text-[0.6875rem] uppercase leading-none text-slate-600">{i.code}</span>
          <span className="mt-1 text-[0.8125rem] font-semibold leading-none tabular-nums">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}
