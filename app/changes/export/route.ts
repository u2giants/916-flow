import { getCurrentProject } from "@/lib/project";
import { loadBase, roomName, codeName } from "@/lib/queries/money";
import { num } from "@/components/money/options";

function csv(v: unknown): string {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Downloads the change log as CSV for the current house. */
export async function GET() {
  const project = await getCurrentProject();
  if (!project) return new Response("No house selected.", { status: 404 });
  const base = await loadBase(project.id);
  const header = [
    "CO No", "Title", "Status", "Source", "Requested by", "Cost impact", "Requested", "Pricing due", "Decision due",
    "Room", "Cost code", "Budget line", "Accepted amount", "Applied amount", "Schedule impact days", "Schedule note",
    "Reason", "Scope", "Notes",
  ];
  const rows = base.cos.map((co) => [
    co.changeNo, co.title, co.status, co.sourceType, co.requestedBy, co.costImpactStatus,
    co.requestedDate, co.pricingDueDate, co.decisionDueDate,
    roomName(base, co.roomId), codeName(base, co.costCodeId),
    base.lines.find((l) => l.id === co.budgetLineId)?.description ?? null,
    co.amount === null ? null : num(co.amount), co.appliedAmount === null ? null : num(co.appliedAmount),
    co.scheduleImpactDays, co.scheduleImpactNote, co.reason, co.scopeDescription, co.notes,
  ]);
  const body = [header, ...rows].map((r) => r.map(csv).join(",")).join("\r\n");
  const safe = project.id.replace(/[^0-9a-f-]/gi, "");
  return new Response(`\uFEFF${body}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="change-log-${safe}.csv"`,
    },
  });
}
