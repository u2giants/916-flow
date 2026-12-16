import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { loadBase as loadMoneyBase, calcInvoices, calcBudget, totals as moneyTotalsOf } from "@/lib/queries/money";

// Overview module: computed owner summaries (dashboard, attention, reports, budget summary,
// health checks). Every figure is derived from the current house's rows; nothing is hard-coded.

export type Severity = "Critical" | "High" | "Medium" | "Low";
export type Disposition = "Open" | "Acknowledged" | "Watching";
export const SEVERITY_RANK: Record<Severity, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };

export type Alert = {
  key: string;
  severity: Severity;
  category: string;
  title: string;
  detail: string;
  dueDate: string | null;
  amount: number | null;
  href: string;
};

export type AttentionRow = Alert & {
  disposition: Disposition;
  assignedTo: string | null;
  snoozedUntil: string | null;
  ownerNote: string | null;
  snoozed: boolean;
};

export const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Monday of the week containing the given date (the owner report week). */
export function weekStartOf(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * Figures owned by modules that are not built yet (invoices, payments, RFIs, punch items,
 * change orders, field carry-forward). They show as zero until those modules add their tables.
 * TODO(payments): invoiced / paid / committed / upcoming payments come from the Vendor Payments module.
 * TODO(decisions): open RFIs, submittal approvals and pending approvals come from the Project Controls module.
 * TODO(field): open punch and field carry-forward come from the Field module.
 * TODO(changes): pending change orders come from the Change Orders module.
 */
export function notTracked(module: "payments" | "decisions" | "field" | "changes") {
  return { value: 0, tracked: false as boolean, module, note: "Not tracked yet" };
}
const tracked = (module: "payments" | "decisions" | "field" | "changes", value: number, note: string) =>
  ({ value, tracked: true as boolean, module, note });

export const isPriced = (s: string | null | undefined) => /^(priced|final|fixed|complete|approved)/i.test(s ?? "");
const isDone = (s: string | null | undefined) => /complete|delivered|received|installed|approved|selected/i.test(s ?? "");

export async function loadHouseData(projectId: string) {
  const db = await getDb();
  const [budget, estimateLines, estimates, finishItems, procurement, tasks, links, rooms, followups, users, costCodes] = await Promise.all([
    db.select().from(schema.budgetLines).where(eq(schema.budgetLines.projectId, projectId)),
    db.select().from(schema.estimateLines).where(eq(schema.estimateLines.projectId, projectId)),
    db.select().from(schema.estimates).where(eq(schema.estimates.projectId, projectId)),
    db.select().from(schema.finishItems).where(eq(schema.finishItems.projectId, projectId)),
    db.select().from(schema.procurementItems).where(eq(schema.procurementItems.projectId, projectId)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, projectId)),
    db.select().from(schema.scheduleLinks).where(eq(schema.scheduleLinks.projectId, projectId)),
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)),
    db.select().from(schema.attentionFollowups).where(eq(schema.attentionFollowups.projectId, projectId)),
    db.select().from(schema.projectUsers).where(eq(schema.projectUsers.projectId, projectId)),
    db.select().from(schema.costCodes).where(eq(schema.costCodes.projectId, projectId)),
  ]);
  const [moneyBase, changeOrders, rfis, submittals, punch, dailyLogs] = await Promise.all([
    loadMoneyBase(projectId),
    db.select().from(schema.changeOrders).where(eq(schema.changeOrders.projectId, projectId)),
    db.select().from(schema.rfis).where(eq(schema.rfis.projectId, projectId)),
    db.select().from(schema.submittals).where(eq(schema.submittals.projectId, projectId)),
    db.select().from(schema.punchItems).where(eq(schema.punchItems.projectId, projectId)),
    db.select().from(schema.dailyLogs).where(eq(schema.dailyLogs.projectId, projectId)),
  ]);
  const invoiceCalcs = calcInvoices(moneyBase);
  const moneyTotals = moneyTotalsOf(calcBudget(moneyBase, invoiceCalcs));
  return { budget, estimateLines, estimates, finishItems, procurement, tasks, links, rooms, followups, users, costCodes,
    invoiceCalcs, moneyTotals, changeOrders, rfis, submittals, punch, dailyLogs };
}
export type HouseData = Awaited<ReturnType<typeof loadHouseData>>;

/** Five checks per room: plan linkage, finish coverage, selections resolved, pricing, quantities. */
export function roomCompleteness(room: { id: string }, d: HouseData) {
  const items = d.finishItems.filter((f) => f.roomId === room.id);
  const checks = [
    d.budget.some((b) => b.roomId === room.id),
    items.length > 0,
    items.length > 0 && items.every((f) => isDone(f.status) || isDone(f.approvalStatus)),
    items.length > 0 && items.every((f) => f.unitCost != null),
    items.length > 0 && items.every((f) => f.baseQuantity != null),
  ];
  return { passed: checks.filter(Boolean).length, score: pct(checks.filter(Boolean).length, 5) };
}

export function computeMetrics(d: HouseData, today: string) {
  const lines = d.budget.filter((b) => b.active);
  const original = sum(lines.map((b) => num(b.originalBudget)));
  const approvedChanges = sum(lines.map((b) => num(b.approvedChanges)));
  const revised = original + approvedChanges;
  const forecast = sum(lines.map((b) => (b.forecastOverride != null ? num(b.forecastOverride) : num(b.originalBudget) + num(b.approvedChanges))));
  const unpricedAllowances = lines.filter((b) => num(b.allowanceAmount) > 0 && !isPriced(b.pricingStatus));
  const allowanceExposure = sum(unpricedAllowances.map((b) => num(b.allowanceAmount)));
  const gcTotal = sum(d.estimateLines.map((l) => num(l.amount)));
  const scopeExposure = d.estimateLines.filter((l) => l.hasOwnerExposure);
  const scopeNotFound = d.estimateLines.filter((l) => /not found/i.test(l.scopeClassification ?? ""));

  const activeTasks = d.tasks.filter((t) => !/complete/i.test(t.status ?? ""));
  const datedTasks = activeTasks.filter((t) => t.startDate && t.finishDate);
  const criticalLate = activeTasks.filter((t) => t.critical && t.finishDate && t.finishDate < today && num(t.percentComplete) < 100);
  const decisionsOverdue = activeTasks.filter((t) => t.ownerDecisionRequired && t.ownerDecisionDeadline && t.ownerDecisionDeadline < today);
  const lookaheadEnd = addDays(today, 21);
  const lookahead = activeTasks.filter((t) => t.startDate && t.startDate >= today && t.startDate <= lookaheadEnd);

  const lateDeliveries = d.procurement.filter((p) => p.expectedDeliveryDate && p.expectedDeliveryDate < today && !isDone(p.status));
  const procurementReady = d.procurement.filter((p) => p.installReady).length;
  const selectionRisks = d.procurement.filter((p) => p.requiredOnSiteDate && p.requiredOnSiteDate < today && !p.installReady);
  const selectionsLeft = d.finishItems.filter((f) => f.active && !isDone(f.status) && !isDone(f.approvalStatus));
  const unpricedFinishes = d.finishItems.filter((f) => f.active && f.unitCost == null);

  const selectedTarget = sum(d.finishItems.filter((f) => isDone(f.status) || isDone(f.approvalStatus)).map((f) => num(f.budgetAllowance)));
  const finishTarget = sum(d.finishItems.map((f) => num(f.budgetAllowance)));
  const overTarget = d.finishItems.filter((f) => f.budgetAllowance != null && f.unitCost != null && num(f.unitCost) > num(f.budgetAllowance)).length;

  const roomScores = d.rooms.filter((r) => r.active).map((r) => roomCompleteness(r, d).score);
  const roomCompletenessAvg = roomScores.length ? Math.round(sum(roomScores) / roomScores.length) : 0;

  return {
    budget: { original, approvedChanges, revised, forecast, variance: forecast - revised, lineCount: lines.length },
    gc: { estimateTotal: gcTotal, estimateCount: d.estimates.length, ownerVsGc: forecast - gcTotal },
    allowance: { exposure: allowanceExposure, unpricedLines: unpricedAllowances.length },
    scope: { exposure: scopeExposure.length, notFound: scopeNotFound.length },
    schedule: {
      activeCount: activeTasks.length,
      datedCount: datedTasks.length,
      dateCoverage: pct(datedTasks.length, activeTasks.length),
      criticalLate: criticalLate.length,
      decisionsOverdue: decisionsOverdue.length,
      lookahead: lookahead.length,
    },
    procurement: {
      total: d.procurement.length,
      ready: procurementReady,
      readyPct: pct(procurementReady, d.procurement.length),
      lateDeliveries: lateDeliveries.length,
      selectionRisks: selectionRisks.length,
    },
    finishes: { selectionsLeft: selectionsLeft.length, unpriced: unpricedFinishes.length, selectedTarget, finishTarget, overTarget },
    rooms: { count: roomScores.length, completenessAvg: roomCompletenessAvg },
    untracked: (() => {
      const in14 = addDays(today, 14);
      const openInv = d.invoiceCalcs.filter((i) => i.isApproved && i.open > 0.005);
      const upcoming = openInv.filter((i) => !i.dueDate || i.dueDate <= in14);
      const openRfis = d.rfis.filter((r) => !/closed|answered|void/i.test(r.status));
      const pendingSubs = d.submittals.filter((x) => !/closed|approved|void|draft/i.test(x.status));
      const pendingInv = d.invoiceCalcs.filter((i) => i.approvalStatus === "Pending" && i.status !== "Void");
      const openPunch = d.punch.filter((p) => !/closed|complete|void/i.test(p.status));
      const pendingCo = d.changeOrders.filter((c) => /potential|priced/i.test(c.status));
      const todayLog = d.dailyLogs.some((l) => l.logDate === today);
      const t = d.moneyTotals;
      return {
        invoiced: tracked("payments", t.invoiced, `${d.invoiceCalcs.filter((i) => i.isApproved).length} approved invoices`),
        paid: tracked("payments", t.paid, "Payments recorded"),
        committed: tracked("payments", t.committed, "Approved commitments"),
        upcomingPayments: tracked("payments", upcoming.reduce((s, i) => s + i.open, 0), `${upcoming.length} due within 14 days`),
        openRfis: tracked("decisions", openRfis.length, `${openRfis.filter((r) => r.dueDate && r.dueDate < today).length} overdue`),
        pendingApprovals: tracked("decisions", pendingSubs.length + pendingInv.length, `${pendingSubs.length} submittals · ${pendingInv.length} invoices`),
        openPunch: tracked("field", openPunch.length, `${openPunch.filter((p) => p.dueDate && p.dueDate < today).length} overdue`),
        fieldCarry: tracked("field", openPunch.filter((p) => p.dueDate && p.dueDate < today).length, todayLog ? "Today's log started" : "Today not started"),
        pendingChanges: tracked("changes", pendingCo.length, `$${Math.round(pendingCo.reduce((s, c) => s + num(c.amount), 0)).toLocaleString("en-US")} pending`),
      };
    })(),
  };
}

export function buildAlerts(d: HouseData, today: string): Alert[] {
  const out: Alert[] = [];
  for (const b of d.budget) {
    if (!b.active || num(b.allowanceAmount) <= 0 || isPriced(b.pricingStatus)) continue;
    out.push({
      key: `allowance:${b.id}`, severity: "High", category: "Allowance", title: b.description,
      detail: `Allowance not priced${b.responsibility ? " · " + b.responsibility : ""}`,
      dueDate: null, amount: num(b.allowanceAmount), href: `/budget/${b.id}`,
    });
  }
  for (const l of d.estimateLines) {
    if (!l.hasOwnerExposure) continue;
    out.push({
      key: `scope:${l.id}`, severity: /not found/i.test(l.scopeClassification ?? "") ? "Critical" : "High",
      category: "Scope", title: l.itemName || l.description,
      detail: `Scope gap${l.scopeClassification ? " · " + l.scopeClassification : ""}${l.responsibility ? " · " + l.responsibility : ""}`,
      dueDate: null, amount: l.amount != null ? num(l.amount) : null, href: "/scope",
    });
  }
  for (const p of d.procurement) {
    if (!p.expectedDeliveryDate || p.expectedDeliveryDate >= today || isDone(p.status)) continue;
    out.push({
      key: `procure:${p.id}`, severity: "High", category: "Procurement", title: p.itemName,
      detail: "Delivery date passed and not received", dueDate: p.expectedDeliveryDate,
      amount: p.orderedAmount != null ? num(p.orderedAmount) : null, href: "/procurement",
    });
  }
  for (const t of d.tasks) {
    if (/complete/i.test(t.status ?? "")) continue;
    if (t.critical && t.finishDate && t.finishDate < today && num(t.percentComplete) < 100) {
      out.push({ key: `schedule:${t.id}`, severity: "Critical", category: "Schedule", title: t.name,
        detail: "Critical activity past its finish date", dueDate: t.finishDate, amount: null, href: "/schedule" });
    }
    if (t.ownerDecisionRequired && t.ownerDecisionDeadline && t.ownerDecisionDeadline < today) {
      out.push({ key: `decision:${t.id}`, severity: "Critical", category: "Schedule", title: t.name,
        detail: "Owner decision overdue", dueDate: t.ownerDecisionDeadline, amount: null, href: "/schedule" });
    }
  }
  const undated = d.tasks.filter((t) => !/complete/i.test(t.status ?? "") && (!t.startDate || !t.finishDate)).length;
  if (undated > 0) {
    out.push({ key: "readiness:schedule-dates", severity: "Medium", category: "Data Readiness",
      title: "Schedule activities missing dates", detail: `${undated} active activities have no start or finish date`,
      dueDate: null, amount: null, href: "/schedule" });
  }
  const unpriced = d.finishItems.filter((f) => f.active && f.unitCost == null).length;
  if (unpriced > 0) {
    out.push({ key: "readiness:finish-pricing", severity: "Medium", category: "Data Readiness",
      title: "Finish items not priced", detail: `${unpriced} finish items have no unit cost`,
      dueDate: null, amount: null, href: "/finishes" });
  }
  return out;
}

export function mergeFollowups(alerts: Alert[], followups: HouseData["followups"], today: string): AttentionRow[] {
  const byKey = new Map(followups.map((f) => [f.alertKey, f]));
  return alerts
    .map((a) => {
      const f = byKey.get(a.key);
      return {
        ...a,
        disposition: (f?.disposition ?? "Open") as Disposition,
        assignedTo: f?.assignedTo ?? null,
        snoozedUntil: f?.snoozedUntil ?? null,
        ownerNote: f?.ownerNote ?? null,
        snoozed: !!f?.snoozedUntil && f.snoozedUntil > today,
      };
    })
    .sort((x, y) => SEVERITY_RANK[x.severity] - SEVERITY_RANK[y.severity] || (x.dueDate ?? "9999").localeCompare(y.dueDate ?? "9999"));
}

export type AttentionFilter = { q?: string; severity?: string; category?: string; state?: string };

export function filterAttention(rows: AttentionRow[], f: AttentionFilter, assigneeName: (id: string | null) => string) {
  const q = (f.q ?? "").trim().toLowerCase();
  return rows.filter((r) => {
    if (f.severity && f.severity !== "all" && r.severity !== f.severity) return false;
    if (f.category && f.category !== "all" && r.category !== f.category) return false;
    switch (f.state) {
      case "Unassigned": if (r.assignedTo) return false; break;
      case "Acknowledged": if (r.disposition !== "Acknowledged") return false; break;
      case "Watching": if (r.disposition !== "Watching") return false; break;
      case "Snoozed": if (!r.snoozed) return false; break;
      case "All": break;
      default: if (r.snoozed) return false; // Actionable
    }
    if (q) {
      const hay = `${r.title} ${r.detail} ${r.ownerNote ?? ""} ${assigneeName(r.assignedTo)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export async function getOwnerSnapshot(projectId: string) {
  const d = await loadHouseData(projectId);
  const today = todayIso();
  const metrics = computeMetrics(d, today);
  const alerts = mergeFollowups(buildAlerts(d, today), d.followups, today);
  const counts = {
    total: alerts.length,
    unassigned: alerts.filter((a) => !a.assignedTo).length,
    snoozed: alerts.filter((a) => a.snoozed).length,
    critical: alerts.filter((a) => a.severity === "Critical").length,
    high: alerts.filter((a) => a.severity === "High").length,
    medium: alerts.filter((a) => a.severity === "Medium").length,
  };
  return { d, today, metrics, alerts, counts };
}

/** Frozen payload stored with a weekly snapshot. Keys of alerts are kept so later weeks can show new/cleared items. */
export function snapshotPayload(snap: Awaited<ReturnType<typeof getOwnerSnapshot>>) {
  const { metrics, alerts, counts } = snap;
  return {
    metrics,
    counts,
    alertKeys: alerts.map((a) => a.key),
    alerts: alerts.map((a) => ({ key: a.key, severity: a.severity, category: a.category, title: a.title, detail: a.detail, dueDate: a.dueDate, amount: a.amount, assignedTo: a.assignedTo, snoozed: a.snoozed })),
  };
}

export async function listSnapshots(projectId: string) {
  const db = await getDb();
  return db.select().from(schema.weeklySnapshots)
    .where(eq(schema.weeklySnapshots.projectId, projectId))
    .orderBy(desc(schema.weeklySnapshots.weekStart));
}

export async function getSnapshot(projectId: string, snapshotId: string) {
  const db = await getDb();
  const [row] = await db.select().from(schema.weeklySnapshots)
    .where(and(eq(schema.weeklySnapshots.projectId, projectId), eq(schema.weeklySnapshots.id, snapshotId)))
    .limit(1);
  return row ?? null;
}

/** Owner-side budget summary grouped by budget bucket and by contractor estimate. */
export async function getBudgetSummary(projectId: string) {
  const d = await loadHouseData(projectId);
  const lines = d.budget.filter((b) => b.active);
  const buckets = new Map<string, { name: string; original: number; revised: number; forecast: number; allowance: number; lines: number }>();
  for (const b of lines) {
    const name = b.budgetBucket || "Unbucketed";
    const row = buckets.get(name) ?? { name, original: 0, revised: 0, forecast: 0, allowance: 0, lines: 0 };
    const revised = num(b.originalBudget) + num(b.approvedChanges);
    row.original += num(b.originalBudget);
    row.revised += revised;
    row.forecast += b.forecastOverride != null ? num(b.forecastOverride) : revised;
    row.allowance += num(b.allowanceAmount);
    row.lines += 1;
    buckets.set(name, row);
  }
  const estimateTotals = d.estimates.map((e) => ({
    id: e.id,
    name: e.name,
    revision: e.revision,
    status: e.status,
    total: sum(d.estimateLines.filter((l) => l.estimateId === e.id).map((l) => num(l.amount))),
  }));
  return {
    buckets: [...buckets.values()].sort((a, b) => b.forecast - a.forecast),
    estimates: estimateTotals,
    totals: {
      original: sum(lines.map((b) => num(b.originalBudget))),
      revised: sum(lines.map((b) => num(b.originalBudget) + num(b.approvedChanges))),
      forecast: sum(lines.map((b) => (b.forecastOverride != null ? num(b.forecastOverride) : num(b.originalBudget) + num(b.approvedChanges)))),
      allowance: sum(lines.map((b) => num(b.allowanceAmount))),
    },
    finishAllowance: sum(d.finishItems.map((f) => num(f.budgetAllowance))),
    finishesUnpriced: d.finishItems.filter((f) => f.active && f.unitCost == null).length,
    paid: d.moneyTotals.paid,
    paymentCount: d.invoiceCalcs.filter((i) => i.paid > 0).length,
  };
}

/** Integrity checks: objective data defects only (business risk lives in Attention). */
export async function getIntegrityIssues(projectId: string) {
  const d = await loadHouseData(projectId);
  const issues: { severity: Severity; category: string; issue: string; detail: string; source: string; href: string }[] = [];
  for (const t of d.tasks) {
    if (t.startDate && t.finishDate && t.finishDate < t.startDate) {
      issues.push({ severity: "High", category: "Date range", issue: t.name, detail: "Finish date is before start date", source: "Schedule", href: "/schedule" });
    }
  }
  for (const l of d.links) {
    if (l.predecessorId === l.successorId) {
      issues.push({ severity: "High", category: "Dependency", issue: "Activity linked to itself", detail: "Self-parent link", source: "Schedule", href: "/schedule" });
    }
  }
  for (const b of d.budget) {
    if (num(b.originalBudget) < 0) {
      issues.push({ severity: "Medium", category: "Amount", issue: b.description, detail: "Negative original budget", source: "Budget", href: `/budget/${b.id}` });
    }
  }
  return { issues, checkedAt: new Date().toISOString() };
}
