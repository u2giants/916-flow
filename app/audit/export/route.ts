import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";

// Audit trail as CSV for the current house (newest first).
const cell = (v: unknown) => {
  const s = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function GET() {
  const project = await requireProject();
  const db = await getDb();
  const rows = await db.select().from(schema.auditLog)
    .where(and(eq(schema.auditLog.projectId, project.id)))
    .orderBy(desc(schema.auditLog.createdAt));
  const header = ["created_at", "actor", "action", "entity", "entity_id", "detail"];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push([r.createdAt.toISOString(), r.actor, r.action, r.entity, r.entityId, r.detail].map(cell).join(","));
  }
  return new Response(lines.join("\n") + "\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="audit-trail.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
