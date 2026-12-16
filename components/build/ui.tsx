import Link from "next/link";
import type { ReactNode } from "react";

/** Workspace tab strip used by Scope, Schedule, Field, Project Controls. */
export function Tabs({ items, active }: { items: { href: string; label: string }[]; active: string }) {
  return (
    <nav aria-label="Workspace views" className="workspace-tabs">
      {items.map((t) => (
        <Link key={t.href} href={t.href} className={`workspace-tab${t.href === active ? " active" : ""}`}
          aria-current={t.href === active ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** Empty state pointing the owner to the next step. */
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty-card"><p>{children}</p></div>;
}

export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <article className="metric-card">
      <span className="eyebrow">{label}</span>
      <strong>{value}</strong>
      {note ? <span className="muted">{note}</span> : null}
    </article>
  );
}

/** A select with an explicit empty option. Values equal labels unless given. */
export function Opts({ items, value }: { items: Array<string | { value: string; label: string }>; value?: string | null }) {
  return (
    <>
      {items.map((i) => {
        const v = typeof i === "string" ? i : i.value;
        const l = typeof i === "string" ? i : i.label;
        return <option key={v} value={v}>{l}</option>;
      })}
    </>
  );
}

/** Option list where the first entry means "no link / none". */
export function NoneOpts({ items, noneLabel }: { items: { id: string; label: string }[]; noneLabel: string }) {
  return (
    <>
      <option value="">{noneLabel}</option>
      {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
    </>
  );
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? "span-2" : undefined}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Pill({ children, tone }: { children: ReactNode; tone?: "danger" | "warning" | "success" | "info" }) {
  return <span className={`count-pill${tone ? ` ${tone}` : ""}`}>{children}</span>;
}

export const ROOM_LABEL = (r: { code: string | null; name: string }) => (r.code ? `${r.code} · ${r.name}` : r.name);

/** Tabs shared by the Schedule pages. */
export const SCHEDULE_TABS = [
  { href: "/schedule", label: "Plan" },
  { href: "/schedule/gantt", label: "Gantt" },
  { href: "/schedule/readiness", label: "Owner Deadlines" },
  { href: "/schedule/links", label: "Material Links" },
];


/** Tabs shared by the Project Controls (Decisions) pages. */
export const DECISION_TABS = [
  { href: "/decisions", label: "Attention" },
  { href: "/decisions/rfis", label: "RFIs" },
  { href: "/decisions/submittals", label: "Submittals" },
  { href: "/decisions/project-decisions", label: "Decisions" },
  { href: "/decisions/correspondence", label: "Correspondence" },
  { href: "/decisions/meetings", label: "Meetings" },
];
