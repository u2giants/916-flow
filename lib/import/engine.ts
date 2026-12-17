import "server-only";
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { and, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/lib/db/client";
import { TEMPLATES, type Field, type ImportType } from "./templates";

type Row = Record<string, unknown>;
export type ImportResult = { inserted: number; updated: number; skipped: number; errors: string[] };

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const norm = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** Read the first sheet named "Import" (or the first sheet) of an .xlsx, or a .csv. */
export async function readRows(fileName: string, buf: ArrayBuffer): Promise<Row[]> {
  if (/\.csv$/i.test(fileName)) {
    const parsed = Papa.parse<Row>(new TextDecoder().decode(buf), { header: true, skipEmptyLines: true });
    return parsed.data;
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.getWorksheet("Import") ?? wb.worksheets[0];
  if (!ws) return [];
  const headers: string[] = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { headers[i] = String(c.text ?? "").trim(); });
  const rows: Row[] = [];
  ws.eachRow((r, n) => {
    if (n === 1) return;
    const o: Row = {};
    let any = false;
    r.eachCell({ includeEmpty: false }, (c, i) => {
      const h = headers[i];
      if (!h) return;
      let v: unknown = c.value;
      if (v && typeof v === "object" && "result" in (v as object)) v = (v as { result: unknown }).result;
      if (v && typeof v === "object" && "text" in (v as object)) v = (v as { text: unknown }).text;
      if (v && typeof v === "object" && "richText" in (v as object))
        v = (v as { richText: { text: string }[] }).richText.map((t) => t.text).join("");
      o[h] = v;
      if (v !== null && v !== undefined && String(v).trim() !== "") any = true;
    });
    if (any) rows.push(o);
  });
  return rows;
}

function coerce(f: Field, raw: unknown): { ok: true; value: unknown } | { ok: false; msg: string } {
  if (raw === null || raw === undefined || String(raw).trim() === "") return { ok: true, value: null };
  const s = String(raw).trim();
  switch (f.type) {
    case "number": {
      const n = typeof raw === "number" ? raw : Number(s.replace(/[$,%\s]/g, "").replace(/^\((.*)\)$/, "-$1"));
      return Number.isFinite(n) ? { ok: true, value: String(n) } : { ok: false, msg: `${f.header}: "${s}" is not a number` };
    }
    case "integer": {
      const n = typeof raw === "number" ? raw : Number(s.replace(/[,\s]/g, ""));
      return Number.isFinite(n) ? { ok: true, value: Math.round(n) } : { ok: false, msg: `${f.header}: "${s}" is not a whole number` };
    }
    case "boolean":
      if (typeof raw === "boolean") return { ok: true, value: raw };
      if (/^(y|yes|true|1|x)$/i.test(s)) return { ok: true, value: true };
      if (/^(n|no|false|0)$/i.test(s)) return { ok: true, value: false };
      return { ok: false, msg: `${f.header}: "${s}" should be Yes or No` };
    case "date": {
      const d = raw instanceof Date ? raw : new Date(s);
      return isNaN(d.getTime()) ? { ok: false, msg: `${f.header}: "${s}" is not a date` } : { ok: true, value: d.toISOString().slice(0, 10) };
    }
    default:
      return { ok: true, value: s };
  }
}

/** Finds a room / cost code / vendor by name or code, creating it when missing. */
class Lookups {
  private rooms?: Map<string, string>;
  private codes?: Map<string, string>;
  private vendors?: Map<string, string>;
  constructor(private db: DB, private projectId: string) {}

  async room(v: string) {
    const { rooms } = schema;
    if (!this.rooms) {
      this.rooms = new Map();
      for (const r of await this.db.select().from(rooms).where(eq(rooms.projectId, this.projectId))) {
        this.rooms.set(norm(r.name), r.id);
        if (r.code) this.rooms.set(norm(r.code), r.id);
        if (r.code) this.rooms.set(norm(`${r.code} · ${r.name}`), r.id);
      }
    }
    const hit = this.rooms.get(norm(v));
    if (hit) return hit;
    const [r] = await this.db.insert(rooms).values({ projectId: this.projectId, name: v.trim() }).returning();
    this.rooms.set(norm(v), r.id);
    return r.id;
  }
  async costCode(v: string) {
    const { costCodes } = schema;
    if (!this.codes) {
      this.codes = new Map();
      for (const c of await this.db.select().from(costCodes).where(eq(costCodes.projectId, this.projectId))) {
        this.codes.set(norm(c.code), c.id);
        this.codes.set(norm(c.name), c.id);
      }
    }
    const hit = this.codes.get(norm(v));
    if (hit) return hit;
    const m = v.trim().match(/^([\d.\-A-Z]+)\s*[-–·:]?\s*(.*)$/i);
    const code = m && /\d/.test(m[1]) ? m[1] : v.trim();
    const name = m && /\d/.test(m[1]) && m[2] ? m[2] : v.trim();
    const [c] = await this.db.insert(costCodes).values({ projectId: this.projectId, code, name }).returning();
    this.codes.set(norm(v), c.id);
    return c.id;
  }
  async vendor(v: string) {
    const { vendors } = schema;
    if (!this.vendors) {
      this.vendors = new Map();
      for (const x of await this.db.select().from(vendors).where(eq(vendors.projectId, this.projectId))) this.vendors.set(norm(x.name), x.id);
    }
    const hit = this.vendors.get(norm(v));
    if (hit) return hit;
    const [x] = await this.db.insert(vendors).values({ projectId: this.projectId, name: v.trim() }).returning();
    this.vendors.set(norm(v), x.id);
    return x.id;
  }
}

const TABLE = {
  rooms: schema.rooms,
  vendors: schema.vendors,
  budget: schema.budgetLines,
  gc_estimate: schema.estimateLines,
  finish_schedule: schema.finishItems,
  procurement: schema.procurementItems,
  schedule: schema.scheduleTasks,
} as const;

/** Natural key used to spot a repeated row that has no 916Flow ID. */
function naturalKey(type: ImportType, r: Row): string {
  const k = (...xs: unknown[]) => xs.map(norm).join("|");
  switch (type) {
    case "rooms": return k(r.name);
    case "vendors": return k(r.name);
    case "budget": return k(r.lineNo, r.description);
    case "gc_estimate": return k(r.lineNo, r.description);
    case "finish_schedule": return k(r.roomId, r.category, r.itemCode || r.itemName);
    case "procurement": return k(r.itemName, r.roomId);
    case "schedule": return k(r.taskCode || r.name);
  }
}

export async function runImport(opts: {
  projectId: string; type: ImportType; fileName: string; rows: Row[]; estimateName?: string;
}): Promise<ImportResult> {
  const { projectId, type, rows } = opts;
  const spec = TEMPLATES[type];
  const db = await getDb();
  const look = new Lookups(db, projectId);
  const table = TABLE[type];
  const res: ImportResult = { inserted: 0, updated: 0, skipped: 0, errors: [] };

  // Headers are matched case-insensitively.
  const headerOf = new Map(spec.fields.map((f) => [norm(f.header), f]));
  // Workbooks exported before the rename still say "HomeBuild ID".
  const idField = spec.fields.find((f) => f.key === "homebuild_id");
  if (idField) headerOf.set(norm("HomeBuild ID"), idField);
  const unknownHeaders = new Set<string>();

  let estimateId: string | undefined;
  if (type === "gc_estimate") {
    const name = opts.estimateName?.trim() || `GC Estimate ${new Date().toISOString().slice(0, 10)}`;
    const [found] = await db.select().from(schema.estimates)
      .where(and(eq(schema.estimates.projectId, projectId), eq(schema.estimates.name, name))).limit(1);
    estimateId = found?.id ?? (await db.insert(schema.estimates).values({ projectId, name }).returning())[0].id;
  }

  // Existing records: by id and by natural key.
  const existing = (await db.select().from(table).where(
    type === "gc_estimate" ? and(eq(schema.estimateLines.projectId, projectId), eq(schema.estimateLines.estimateId, estimateId!))
      : eq(table.projectId, projectId),
  )) as Row[];
  const byId = new Set(existing.map((e) => String(e.id)));
  const byKey = new Set(existing.map((e) => naturalKey(type, e)));

  for (const [i, raw] of rows.entries()) {
    const line = i + 2;
    const rec: Row = {};
    let homebuildId: string | null = null;
    let bad = false;
    for (const [h, v] of Object.entries(raw)) {
      const f = headerOf.get(norm(h));
      if (!f) { if (h && !h.startsWith("__")) unknownHeaders.add(h); continue; }
      const c = coerce(f, v);
      if (!c.ok) { res.errors.push(`Row ${line}: ${c.msg}`); bad = true; continue; }
      if (c.value === null) continue;
      if (f.key === "homebuild_id") { homebuildId = String(c.value); continue; }
      if (f.type === "room") rec.roomId = await look.room(String(c.value));
      else if (f.type === "cost_code") rec.costCodeId = await look.costCode(String(c.value));
      else if (f.type === "vendor") rec.vendorId = await look.vendor(String(c.value));
      else rec[camel(f.key)] = c.value;
    }
    for (const f of spec.fields.filter((x) => x.required)) {
      const k = f.type === "room" ? "roomId" : camel(f.key);
      if (rec[k] === undefined) { res.errors.push(`Row ${line}: ${f.header} is required`); bad = true; }
    }
    if (bad) { res.skipped++; continue; }

    if (homebuildId) {
      if (!byId.has(homebuildId)) {
        res.errors.push(`Row ${line}: 916Flow ID ${homebuildId} does not belong to this house`);
        res.skipped++; continue;
      }
      await db.update(table).set(rec).where(eq(table.id, homebuildId));
      res.updated++;
      continue;
    }
    const key = naturalKey(type, rec);
    if (byKey.has(key)) { res.skipped++; continue; }
    byKey.add(key);
    await db.insert(table).values({ ...rec, projectId, ...(estimateId ? { estimateId } : {}) } as never);
    res.inserted++;
  }
  if (unknownHeaders.size) res.errors.unshift(`Ignored unknown columns: ${[...unknownHeaders].join(", ")}`);

  await db.insert(schema.importRuns).values({
    projectId, importType: type, fileName: opts.fileName,
    inserted: res.inserted, updated: res.updated, skipped: res.skipped, errors: res.errors.slice(0, 200),
  });
  await db.insert(schema.auditLog).values({
    projectId, actor: "Owner", action: "import", entity: type,
    detail: { file: opts.fileName, inserted: res.inserted, updated: res.updated, skipped: res.skipped },
  });
  return res;
}

/** Builds a workbook in the template layout; with rows it is a round-trip export. */
export async function buildWorkbook(type: ImportType, projectName: string, rows: Row[] = []) {
  const spec = TEMPLATES[type];
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Import");
  ws.addRow(spec.fields.map((f) => f.header)).font = { bold: true };
  for (const r of rows) ws.addRow(spec.fields.map((f) => r[f.key] ?? null));
  ws.columns.forEach((c) => { c.width = 18; });
  const ins = wb.addWorksheet("Instructions");
  ins.addRow(["916Flow Spreadsheet Import Template"]).font = { bold: true, size: 14 };
  ins.addRow(["Project", projectName]);
  ins.addRow(["Import type", spec.title]);
  ins.addRow(["Purpose", spec.purpose]);
  ins.addRow([]);
  ins.addRow(["Field", "Required", "Type", "Canonical key"]).font = { bold: true };
  for (const f of spec.fields) ins.addRow([f.header, f.required ? "Yes" : "No", f.type, f.key]);
  const meta = wb.addWorksheet("_916Flow", { state: "hidden" });
  meta.addRow(["916flow_roundtrip_version", "1"]);
  meta.addRow(["import_type", type]);
  meta.addRow(["generated_at", new Date().toISOString()]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
