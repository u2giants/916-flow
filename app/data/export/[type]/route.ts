import { eq } from "drizzle-orm";
import Papa from "papaparse";
import { getDb, schema } from "@/lib/db/client";
import { TEMPLATES, type ImportType } from "@/lib/import/templates";
import { buildWorkbook } from "@/lib/import/engine";
import { getCurrentProject } from "@/lib/project";

const TABLE = {
  rooms: schema.rooms, vendors: schema.vendors, budget: schema.budgetLines, gc_estimate: schema.estimateLines,
  finish_schedule: schema.finishItems, procurement: schema.procurementItems, schedule: schema.scheduleTasks,
} as const;
const camel = (s: string) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!(type in TEMPLATES)) return new Response("Unknown module", { status: 404 });
  const project = await getCurrentProject();
  if (!project) return new Response("No house selected", { status: 400 });
  const t = type as ImportType;
  const db = await getDb();
  const table = TABLE[t];
  const [records, rooms, codes, vendors] = await Promise.all([
    db.select().from(table).where(eq(table.projectId, project.id)),
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, project.id)),
    db.select().from(schema.costCodes).where(eq(schema.costCodes.projectId, project.id)),
    db.select().from(schema.vendors).where(eq(schema.vendors.projectId, project.id)),
  ]);
  const roomName = new Map(rooms.map((r) => [r.id, r.code || r.name]));
  const codeName = new Map(codes.map((c) => [c.id, c.code]));
  const vendorName = new Map(vendors.map((v) => [v.id, v.name]));

  const rows = (records as Record<string, unknown>[]).map((r) => {
    const o: Record<string, unknown> = {};
    for (const f of TEMPLATES[t].fields) {
      if (f.key === "homebuild_id") o[f.key] = r.id;
      else if (f.type === "room") o[f.key] = roomName.get(r.roomId as string) ?? null;
      else if (f.type === "cost_code") o[f.key] = codeName.get(r.costCodeId as string) ?? null;
      else if (f.type === "vendor") o[f.key] = vendorName.get(r.vendorId as string) ?? null;
      else {
        const v = r[camel(f.key)];
        o[f.key] = f.type === "number" && v != null ? Number(v) : v ?? null;
      }
    }
    return o;
  });

  const fmt = new URL(req.url).searchParams.get("format");
  if (fmt === "csv") {
    const csv = Papa.unparse({
      fields: TEMPLATES[t].fields.map((f) => f.header),
      data: rows.map((r) => TEMPLATES[t].fields.map((f) => r[f.key] ?? "")),
    });
    return new Response(csv, { headers: { "content-type": "text/csv", "content-disposition": `attachment; filename="${t}-export.csv"` } });
  }
  const buf = await buildWorkbook(t, project.name, rows);
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="${t}-export.xlsx"`,
    },
  });
}
