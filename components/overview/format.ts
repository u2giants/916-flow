// Display helpers for the overview module. No house-specific values.

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const money = (n: number | null | undefined) => (n == null ? "—" : usd.format(n));
export const count = (n: number) => new Intl.NumberFormat("en-US").format(n);
export const pctText = (n: number) => `${n}%`;

/** "2026-12-16" -> "12/16/2026". */
export function dateText(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return y && m && d ? `${m}/${d}/${y}` : iso;
}

/** Timestamp shown in Eastern time with its zone name. */
export function estText(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const date = typeof d === "string" ? new Date(d) : d;
  const s = date.toLocaleString("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "2-digit", second: "2-digit", timeZoneName: "short",
  });
  return s;
}

export const severityClass = (s: string) => s.toLowerCase();
