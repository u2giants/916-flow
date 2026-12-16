import Link from "next/link";

// Small server-rendered form primitives used by the money pages.

export function Notice({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <div className="notice" role="status">{msg}</div>;
}

export function Empty({ title, text, href = "/data", action = "Open Data Bridge" }: { title: string; text: string; href?: string; action?: string }) {
  return (
    <div className="empty-card">
      <strong>{title}</strong>
      <p>{text}</p>
      <Link className="small-button" href={href}>{action}</Link>
    </div>
  );
}

type Opt = { value: string; label: string };

export function Sel({ name, label, options, value, blank }: {
  name: string; label: string; options: readonly (string | Opt)[]; value?: string | null; blank?: string;
}) {
  const list: Opt[] = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <label>
      {label}
      <select name={name} defaultValue={value ?? ""}>
        {blank !== undefined && <option value="">{blank}</option>}
        {list.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Txt({ name, label, value, placeholder, type = "text", step, required }: {
  name: string; label: string; value?: string | number | null; placeholder?: string; type?: string; step?: string; required?: boolean;
}) {
  return (
    <label>
      {label}
      <input name={name} type={type} step={step} defaultValue={value ?? ""} placeholder={placeholder} required={required} />
    </label>
  );
}

export function Area({ name, label, value, placeholder }: { name: string; label: string; value?: string | null; placeholder?: string }) {
  return (
    <label>
      {label}
      <textarea name={name} defaultValue={value ?? ""} placeholder={placeholder} rows={2} />
    </label>
  );
}

export function Check({ name, label, checked }: { name: string; label: string; checked?: boolean }) {
  return (
    <label className="check-field">
      <input name={name} type="checkbox" defaultChecked={checked} />
      {label}
    </label>
  );
}

/** Turns a stored value into the text shown in tables. */
export function dash(v: string | null | undefined): string {
  return v && v.trim() ? v : "—";
}
