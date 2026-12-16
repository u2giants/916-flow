import "server-only";
import ExcelJS from "exceljs";
import { getOwnerSnapshot, weekStartOf, addDays, notTracked } from "@/lib/queries/overview";
import { money, dateText, estText } from "@/components/overview/format";

type Project = { name: string; address: string | null; city: string | null; state: string | null };

async function snapshotFor(projectId: string) {
  const snap = await getOwnerSnapshot(projectId);
  const weekStart = weekStartOf(snap.today);
  return { ...snap, weekStart, weekEnd: addDays(weekStart, 6) };
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Print-friendly HTML for the weekly owner report. Use the browser's Print > Save as PDF to produce the PDF. */
export async function weeklyPrintHtml(project: Project, projectId: string) {
  const s = await snapshotFor(projectId);
  const m = s.metrics;
  const place = [project.address, project.city, project.state].filter(Boolean).join(", ");
  const rows = s.alerts.filter((a) => !a.snoozed)
    .map((a) => `<tr><td>${esc(a.severity)}</td><td>${esc(a.category)}</td><td>${esc(a.title)}<br><small>${esc(a.detail)}</small></td><td>${esc(a.disposition)}</td><td>${esc(dateText(a.dueDate))}</td><td>${a.amount != null ? esc(money(a.amount)) : "—"}</td></tr>`)
    .join("");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(project.name)} · Weekly owner report</title>
<style>
body{font-family:Arial,sans-serif;color:#111;margin:32px;font-size:12px}
h1{font-size:20px;margin:0}h2{font-size:14px;margin:20px 0 6px;border-bottom:1px solid #ccc;padding-bottom:4px}
table{width:100%;border-collapse:collapse;margin-top:6px}th,td{border:1px solid #ddd;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#f4f4f4}.muted{color:#555}
@media print{body{margin:12mm}a{color:inherit;text-decoration:none}}
</style></head><body>
<h1>${esc(project.name)}</h1>
<p class="muted">${esc(place)} · Week of ${esc(dateText(s.weekStart))} – ${esc(dateText(s.weekEnd))} · generated ${esc(estText(new Date()))}</p>
<h2>Financial position</h2>
<table><tr><th>Original budget</th><th>Revised budget</th><th>Forecast final cost</th><th>Forecast variance</th><th>Allowance exposure</th><th>GC estimate</th><th>Owner forecast vs GC</th></tr>
<tr><td>${esc(money(m.budget.original))}</td><td>${esc(money(m.budget.revised))}</td><td>${esc(money(m.budget.forecast))}</td><td>${esc(money(m.budget.variance))}</td><td>${esc(money(m.allowance.exposure))}</td><td>${esc(money(m.gc.estimateTotal))}</td><td>${esc(money(m.gc.ownerVsGc))}</td></tr></table>
<h2>Control readiness</h2>
<table><tr><th>Schedule date coverage</th><th>Procurement ready</th><th>Selections left</th><th>Room completeness</th></tr>
<tr><td>${m.schedule.dateCoverage}%</td><td>${m.procurement.ready} / ${m.procurement.total}</td><td>${m.finishes.selectionsLeft}</td><td>${m.rooms.completenessAvg}%</td></tr></table>
<h2>Actionable owner attention</h2>
<table><tr><th>Severity</th><th>Category</th><th>Alert</th><th>Status</th><th>Due</th><th>Amount</th></tr>${rows || `<tr><td colspan="6">No actionable alerts.</td></tr>`}</table>
</body></html>`;
}

/** Excel workbook for the weekly owner report: summary, financial figures and the attention register. */
export async function weeklyWorkbook(projectId: string, projectName: string) {
  const s = await snapshotFor(projectId);
  const m = s.metrics;
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const summary = wb.addWorksheet("Summary");
  summary.columns = [{ header: "Measure", key: "k", width: 34 }, { header: "Value", key: "v", width: 22 }];
  summary.addRows([
    { k: "Project", v: projectName },
    { k: "Week start", v: s.weekStart },
    { k: "Week end", v: s.weekEnd },
    { k: "Original budget", v: m.budget.original },
    { k: "Revised budget", v: m.budget.revised },
    { k: "Forecast final cost", v: m.budget.forecast },
    { k: "Forecast variance", v: m.budget.variance },
    { k: "Allowance exposure", v: m.allowance.exposure },
    { k: "GC estimate total", v: m.gc.estimateTotal },
    { k: "Owner forecast vs GC", v: m.gc.ownerVsGc },
    { k: "Schedule date coverage (%)", v: m.schedule.dateCoverage },
    { k: "Procurement ready", v: `${m.procurement.ready} of ${m.procurement.total}` },
    { k: "Selections left", v: m.finishes.selectionsLeft },
    { k: "Room completeness (%)", v: m.rooms.completenessAvg },
    { k: "Committed", v: m.untracked.committed.value },
    { k: "Invoiced", v: m.untracked.invoiced.value },
    { k: "Paid", v: m.untracked.paid.value },
    { k: "Pending changes", v: m.untracked.pendingChanges.note },
  ]);
  summary.getRow(1).font = { bold: true };
  summary.getColumn("v").numFmt = "#,##0.00";

  const reg = wb.addWorksheet("Attention");
  reg.columns = [
    { header: "Severity", key: "severity", width: 12 },
    { header: "Category", key: "category", width: 18 },
    { header: "Alert", key: "title", width: 46 },
    { header: "Detail", key: "detail", width: 46 },
    { header: "Status", key: "disposition", width: 16 },
    { header: "Due", key: "dueDate", width: 14 },
    { header: "Amount", key: "amount", width: 16 },
  ];
  reg.getRow(1).font = { bold: true };
  for (const a of s.alerts.filter((x) => !x.snoozed)) {
    reg.addRow({ severity: a.severity, category: a.category, title: a.title, detail: a.detail, disposition: a.disposition, dueDate: a.dueDate ?? "", amount: a.amount });
  }
  reg.getColumn("amount").numFmt = "#,##0.00";
  return wb;
}
