import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";

/** Reference lists every build form needs, scoped to one house. */
export async function buildLookups(projectId: string) {
  const db = await getDb();
  const [rooms, vendors, costCodes, budgetLines, tasks, estimates] = await Promise.all([
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId))
      .orderBy(asc(schema.rooms.sortOrder), asc(schema.rooms.name)),
    db.select().from(schema.vendors).where(eq(schema.vendors.projectId, projectId)).orderBy(asc(schema.vendors.name)),
    db.select().from(schema.costCodes).where(eq(schema.costCodes.projectId, projectId)).orderBy(asc(schema.costCodes.code)),
    db.select().from(schema.budgetLines).where(eq(schema.budgetLines.projectId, projectId))
      .orderBy(asc(schema.budgetLines.lineNo)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, projectId))
      .orderBy(asc(schema.scheduleTasks.taskCode), asc(schema.scheduleTasks.name)),
    db.select().from(schema.estimates).where(eq(schema.estimates.projectId, projectId))
      .orderBy(desc(schema.estimates.createdAt)),
  ]);
  return { rooms, vendors, costCodes, budgetLines, tasks, estimates };
}

export type Lookups = Awaited<ReturnType<typeof buildLookups>>;

/** Floors used by field forms. Plain labels; not a table in this module. */
export const FLOORS = ["Cellar", "First Floor", "Second Floor", "Third Floor", "Roof", "Site / Exterior"];

/** Room lookup map for display in lists. */
export async function roomsById(projectId: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId));
  return new Map(rows.map((r) => [r.id, r]));
}

export async function vendorsById(projectId: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.vendors).where(eq(schema.vendors.projectId, projectId));
  return new Map(rows.map((v) => [v.id, v]));
}

export async function tasksById(projectId: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, projectId));
  return new Map(rows.map((t) => [t.id, t]));
}

/** Money in dollars for display. Blank values read as unpriced, not zero. */
export function fmtMoney(v: string | number | null | undefined) {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  if (Number.isNaN(n)) return "—";
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export function sumMoney(values: Array<string | number | null | undefined>) {
  return values.reduce<number>((acc, v) => acc + (v === null || v === undefined || v === "" ? 0 : Number(v)), 0);
}

export function fmtDate(v: string | Date | null | undefined) {
  if (!v) return "—";
  const d = typeof v === "string" ? new Date(v.length === 10 ? `${v}T12:00:00` : v) : v;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

/** Today's date (YYYY-MM-DD) in New York time. */
export function todayNY() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function isOverdue(due: string | null | undefined, closed: boolean) {
  return !closed && !!due && due < todayNY();
}
