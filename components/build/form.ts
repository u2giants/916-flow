import { getDb, schema } from "@/lib/db/client";

/** Read a trimmed text field; blank means null. */
export function s(form: FormData, key: string): string | null {
  const v = String(form.get(key) ?? "").trim();
  return v === "" ? null : v;
}

/** Read a required text field. */
export function req(form: FormData, key: string, message: string): string {
  const v = s(form, key);
  if (!v) throw new Error(message);
  return v;
}

/** Numeric field as a string for numeric/money columns; strips $ and commas. */
export function n(form: FormData, key: string): string | null {
  const v = s(form, key);
  if (v === null) return null;
  const cleaned = v.replace(/[$,\s]/g, "");
  const parsed = Number(cleaned);
  if (Number.isNaN(parsed)) throw new Error(`"${v}" is not a number.`);
  return String(parsed);
}

/** Integer field; blank is null. */
export function int(form: FormData, key: string): number | null {
  const v = n(form, key);
  return v === null ? null : Math.round(Number(v));
}

/** Checkbox: present with "on" means true. */
export function bool(form: FormData, key: string): boolean {
  return form.get(key) === "on";
}

/** Date-only field (YYYY-MM-DD) or null. */
export function date(form: FormData, key: string): string | null {
  return s(form, key);
}

/**
 * Converts a New York wall-clock value (from a datetime-local input) to a Date.
 * Keeps the owner's meeting time right regardless of the server's time zone.
 */
export function nyLocalToDate(value: string | null): Date | null {
  if (!value) return null;
  const guess = new Date(`${value}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hour12: false, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(guess);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return new Date(guess.getTime() - (asUtc - guess.getTime()));
}

/** Writes one audit row for a meaningful change, actor "Owner". */
export async function audit(projectId: string, action: string, entity: string, entityId: string | null, detail?: Record<string, unknown>) {
  const db = await getDb();
  await db.insert(schema.auditLog).values({ projectId, actor: "Owner", action, entity, entityId, detail: detail ?? null });
}
