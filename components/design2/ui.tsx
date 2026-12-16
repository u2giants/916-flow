import Link from "next/link";
import type { ReactNode } from "react";

/** Unknown money stays "Unknown"; a number is never substituted for an unknown value. */
export function money(v: string | number | null | undefined, currency = "USD") {
  if (v === null || v === undefined || v === "") return "Unknown";
  const n = Number(v);
  if (!Number.isFinite(n)) return "Unknown";
  return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 2 }).format(n);
}

export function PageHead({ eyebrow, title, children, actions }: { eyebrow?: string; title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="panel">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div>
          <h1>{title}</h1>
          {children ? <p className="muted">{children}</p> : null}
        </div>
        {actions ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div> : null}
      </div>
    </section>
  );
}

export function EmptyCard({ title, children, href, label }: { title: string; children?: ReactNode; href?: string; label?: string }) {
  return (
    <div className="empty-card">
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
      {href && label ? <Link className="small-button" href={href}>{label}</Link> : null}
    </div>
  );
}

export function Metric({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <article className="metric-card">
      <span className="eyebrow">{label}</span>
      <strong>{value}</strong>
      {note ? <small className="muted">{note}</small> : null}
    </article>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label>{label}{children}</label>;
}

export function Option({ value, children }: { value: string; children: ReactNode }) {
  return <option value={value}>{children}</option>;
}

