import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/lib/db/client";
import { num } from "@/components/money/options";

/**
 * Money calculations. All figures are derived from the live ledger for one project:
 * - revised budget  = original budget + approved changes (approved change orders are applied to approved_changes)
 * - committed       = approved / closed commitments (original + approved change amounts); pending shown separately
 * - invoiced        = current due on approved, non-void invoices, allocated to budget lines
 * - paid            = payments on those invoices, allocated to budget lines by their share of the invoice
 * - forecast        = forecast override when entered, otherwise the revised budget
 * - variance        = revised budget minus forecast
 */

export type Base = Awaited<ReturnType<typeof loadBase>>;

/** Pass a transaction to read what it has written so far. */
export async function loadBase(projectId: string, conn?: DB) {
  const db = conn ?? await getDb();
  const [rooms, codes, vendors, lines, commitments, invs, invLines, pays, cos, billings, catItems, observations, assemblyList, assemblyParts, templates, templateLines] = await Promise.all([
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)).orderBy(schema.rooms.sortOrder),
    db.select().from(schema.costCodes).where(eq(schema.costCodes.projectId, projectId)).orderBy(schema.costCodes.code),
    db.select().from(schema.vendors).where(eq(schema.vendors.projectId, projectId)).orderBy(schema.vendors.name),
    db.select().from(schema.budgetLines).where(eq(schema.budgetLines.projectId, projectId)).orderBy(schema.budgetLines.lineNo),
    db.select().from(schema.commitments).where(eq(schema.commitments.projectId, projectId)).orderBy(desc(schema.commitments.createdAt)),
    db.select().from(schema.invoices).where(eq(schema.invoices.projectId, projectId)).orderBy(desc(schema.invoices.createdAt)),
    db.select().from(schema.invoiceLines).where(eq(schema.invoiceLines.projectId, projectId)).orderBy(schema.invoiceLines.lineNo),
    db.select().from(schema.invoicePayments).where(eq(schema.invoicePayments.projectId, projectId)).orderBy(desc(schema.invoicePayments.paymentDate)),
    db.select().from(schema.changeOrders).where(eq(schema.changeOrders.projectId, projectId)).orderBy(desc(schema.changeOrders.changeNo)),
    db.select().from(schema.clientBillings).where(eq(schema.clientBillings.projectId, projectId)).orderBy(desc(schema.clientBillings.createdAt)),
    db.select().from(schema.costCatalogItems).where(eq(schema.costCatalogItems.projectId, projectId)).orderBy(schema.costCatalogItems.itemCode),
    db.select().from(schema.costPriceObservations).where(eq(schema.costPriceObservations.projectId, projectId)).orderBy(desc(schema.costPriceObservations.effectiveDate)),
    db.select().from(schema.assemblies).where(eq(schema.assemblies.projectId, projectId)).orderBy(schema.assemblies.assemblyCode),
    db.select().from(schema.assemblyComponents).where(eq(schema.assemblyComponents.projectId, projectId)),
    db.select().from(schema.estimateTemplates).where(eq(schema.estimateTemplates.projectId, projectId)).orderBy(schema.estimateTemplates.templateCode),
    db.select().from(schema.estimateTemplateLines).where(eq(schema.estimateTemplateLines.projectId, projectId)),
  ]);
  return { rooms, codes, vendors, lines, commitments, invs, invLines, pays, cos, billings, catItems, observations, assemblyList, assemblyParts, templates, templateLines };
}

const vendorName = (base: Base, id: string | null) => (id ? base.vendors.find((v) => v.id === id)?.name ?? null : null);
const roomName = (base: Base, id: string | null) => {
  if (!id) return "Project-wide";
  const r = base.rooms.find((x) => x.id === id);
  return r ? (r.code ? `${r.code} · ${r.name}` : r.name) : "Project-wide";
};
const codeName = (base: Base, id: string | null) => {
  if (!id) return null;
  const c = base.codes.find((x) => x.id === id);
  return c ? `${c.code} · ${c.name}` : null;
};
export { vendorName, roomName, codeName };

export type InvoiceCalc = {
  id: string;
  invoiceNumber: string | null;
  invoiceType: string;
  status: string;
  approvalStatus: string;
  lienWaiverStatus: string;
  vendorId: string | null;
  vendor: string | null;
  commitmentId: string | null;
  budgetLineId: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  description: string | null;
  lineCount: number;
  gross: number;
  stored: number;
  retainage: number;
  due: number;
  paid: number;
  open: number;
  /** Counts toward invoiced cost on budget lines. */
  isApproved: boolean;
};

/** Invoice totals. With allocation lines the header is the sum of its lines; otherwise the header amounts are used. */
export function calcInvoices(base: Base): InvoiceCalc[] {
  return base.invs.map((inv) => {
    const lines = base.invLines.filter((l) => l.invoiceId === inv.id);
    const gross = lines.length ? lines.reduce((s, l) => s + num(l.currentWork), 0) : num(inv.amount);
    const stored = lines.length ? lines.reduce((s, l) => s + num(l.storedMaterials), 0) : num(inv.storedMaterials);
    const retainage = lines.length ? lines.reduce((s, l) => s + num(l.retainageAmount), 0) : num(inv.retainageAmount);
    const due = gross + stored - retainage;
    const paid = base.pays.filter((p) => p.invoiceId === inv.id && p.status !== "Void").reduce((s, p) => s + num(p.amount), 0);
    return {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceType: inv.invoiceType,
      status: inv.status,
      approvalStatus: inv.approvalStatus,
      lienWaiverStatus: inv.lienWaiverStatus,
      vendorId: inv.vendorId,
      vendor: vendorName(base, inv.vendorId),
      commitmentId: inv.commitmentId,
      budgetLineId: inv.budgetLineId,
      invoiceDate: inv.invoiceDate,
      dueDate: inv.dueDate,
      description: inv.description,
      lineCount: lines.length,
      gross, stored, retainage, due, paid,
      open: due - paid,
      isApproved: inv.approvalStatus === "Approved" && inv.status !== "Void",
    };
  });
}

/** Keeps an invoice's status in step with its approval and payments. */
export async function syncInvoiceStatus(projectId: string, invoiceId: string, conn?: DB) {
  const db = conn ?? await getDb();
  const base = await loadBase(projectId, db);
  const calc = calcInvoices(base).find((c) => c.id === invoiceId);
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (!calc || inv.status === "Void") return;
  let status: string;
  if (calc.due > 0 && calc.open <= 0.005 && calc.paid > 0) status = "Paid";
  else if (calc.paid > 0) status = "Partially Paid";
  else status = inv.approvalStatus === "Approved" ? "Approved" : "Received";
  if (status !== inv.status) await db.update(schema.invoices).set({ status }).where(eq(schema.invoices.id, invoiceId));
}

/** Splits each invoice's current due and payments across budget lines. */
export function allocateInvoices(base: Base, calcs: InvoiceCalc[]) {
  const invoiced = new Map<string, number>();
  const paid = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  for (const c of calcs) {
    const lines = base.invLines.filter((l) => l.invoiceId === c.id);
    const parts: { budgetLineId: string; due: number }[] = [];
    if (lines.length) {
      for (const l of lines) {
        if (!l.budgetLineId) continue;
        parts.push({ budgetLineId: l.budgetLineId, due: num(l.currentWork) + num(l.storedMaterials) - num(l.retainageAmount) });
      }
    } else if (c.budgetLineId) {
      parts.push({ budgetLineId: c.budgetLineId, due: c.due });
    }
    for (const p of parts) {
      if (c.isApproved) add(invoiced, p.budgetLineId, p.due);
      if (c.due !== 0 && c.paid !== 0) add(paid, p.budgetLineId, (c.paid * p.due) / c.due);
    }
  }
  return { invoiced, paid };
}

export type BudgetRow = {
  id: string;
  lineNo: number | null;
  description: string;
  bucket: string;
  costClass: string | null;
  pricingStatus: string;
  responsibility: string | null;
  roomId: string | null;
  room: string;
  costCodeId: string | null;
  costCode: string;
  notes: string | null;
  active: boolean;
  excludeFromConstruction: boolean;
  original: number;
  approvedChanges: number;
  revised: number;
  committed: number;
  pendingCommitted: number;
  invoiced: number;
  paid: number;
  forecastOverride: number | null;
  forecast: number;
  variance: number;
  allowance: number;
  contingency: number;
};

export function calcBudget(base: Base, calcs: InvoiceCalc[]): BudgetRow[] {
  const { invoiced, paid } = allocateInvoices(base, calcs);
  return base.lines.map((l) => {
    const cs = base.commitments.filter((c) => c.budgetLineId === l.id);
    const committed = cs.filter((c) => c.status === "Approved" || c.status === "Closed")
      .reduce((s, c) => s + num(c.originalAmount) + num(c.approvedChangeAmount), 0);
    const pendingCommitted = cs.filter((c) => c.status === "Draft" || c.status === "Pending")
      .reduce((s, c) => s + num(c.originalAmount) + num(c.approvedChangeAmount), 0);
    const original = num(l.originalBudget);
    const approvedChanges = num(l.approvedChanges);
    const revised = original + approvedChanges;
    const forecastOverride = l.forecastOverride === null ? null : num(l.forecastOverride);
    const forecast = forecastOverride ?? revised;
    return {
      id: l.id,
      lineNo: l.lineNo,
      description: l.description,
      bucket: l.budgetBucket ?? "Other",
      costClass: l.costClass,
      pricingStatus: l.pricingStatus ?? "Budget",
      responsibility: l.responsibility,
      roomId: l.roomId,
      room: roomName(base, l.roomId),
      costCodeId: l.costCodeId,
      costCode: codeName(base, l.costCodeId) ?? "Unmapped",
      notes: l.notes,
      active: l.active,
      excludeFromConstruction: l.excludeFromConstruction ?? false,
      original,
      approvedChanges,
      revised,
      committed,
      pendingCommitted,
      invoiced: invoiced.get(l.id) ?? 0,
      paid: paid.get(l.id) ?? 0,
      forecastOverride,
      forecast,
      variance: revised - forecast,
      allowance: num(l.allowanceAmount),
      contingency: num(l.contingencyAmount),
    };
  });
}

/** Sums the active rows only; inactive lines stay visible but are not counted. */
export function totals(rows: BudgetRow[]) {
  const act = rows.filter((r) => r.active);
  const sum = (f: (r: BudgetRow) => number) => act.reduce((s, r) => s + f(r), 0);
  const original = sum((r) => r.original);
  const revised = sum((r) => r.revised);
  const forecast = sum((r) => r.forecast);
  return {
    count: act.length,
    original,
    approvedChanges: sum((r) => r.approvedChanges),
    revised,
    committed: sum((r) => r.committed),
    pendingCommitted: sum((r) => r.pendingCommitted),
    invoiced: sum((r) => r.invoiced),
    paid: sum((r) => r.paid),
    forecast,
    variance: revised - forecast,
    forecastToComplete: forecast - sum((r) => r.paid),
    allowance: sum((r) => r.allowance),
    contingency: sum((r) => r.contingency),
    unpriced: act.filter((r) => r.pricingStatus === "Unpriced").length,
  };
}

/** Rolls rows up by a key (cost code, room, bucket...). */
export function rollup<K extends string>(rows: BudgetRow[], key: (r: BudgetRow) => K) {
  const m = new Map<K, BudgetRow[]>();
  for (const r of rows.filter((x) => x.active)) {
    const k = key(r);
    m.set(k, [...(m.get(k) ?? []), r]);
  }
  return [...m.entries()].map(([k, list]) => ({
    key: k,
    lines: list.length,
    original: list.reduce((s, r) => s + r.original, 0),
    revised: list.reduce((s, r) => s + r.revised, 0),
    committed: list.reduce((s, r) => s + r.committed, 0),
    invoiced: list.reduce((s, r) => s + r.invoiced, 0),
    paid: list.reduce((s, r) => s + r.paid, 0),
    forecast: list.reduce((s, r) => s + r.forecast, 0),
    variance: list.reduce((s, r) => s + (r.revised - r.forecast), 0),
    allowance: list.reduce((s, r) => s + r.allowance, 0),
    contingency: list.reduce((s, r) => s + r.contingency, 0),
  }));
}

export type CatalogRow = {
  id: string;
  itemCode: string;
  name: string;
  costType: string;
  defaultUom: string | null;
  costCode: string | null;
  manufacturer: string | null;
  model: string | null;
  sku: string | null;
  description: string | null;
  latestUnitCost: number | null;
  latestSource: string | null;
  latestDate: string | null;
  observations: number;
  priceState: "current" | "stale" | "none";
  estimateUses: number;
};

export function calcCatalog(base: Base): CatalogRow[] {
  const today = Date.now();
  return base.catItems.map((item) => {
    const obs = base.observations.filter((o) => o.catalogItemId === item.id); // newest first
    const latest = obs[0] ?? null;
    let priceState: CatalogRow["priceState"] = "none";
    if (latest) {
      const ageDays = (today - new Date(`${latest.effectiveDate}T00:00:00Z`).getTime()) / 86400000;
      priceState = ageDays <= 90 ? "current" : "stale";
    }
    return {
      id: item.id,
      itemCode: item.itemCode,
      name: item.name,
      costType: item.costType,
      defaultUom: item.defaultUom,
      costCode: codeName(base, item.costCodeId),
      manufacturer: item.manufacturer,
      model: item.model,
      sku: item.sku,
      description: item.description,
      latestUnitCost: latest ? num(latest.unitCost) : null,
      latestSource: latest ? latest.source : null,
      latestDate: latest ? latest.effectiveDate : null,
      observations: obs.length,
      priceState,
      estimateUses: base.assemblyParts.filter((p) => p.catalogItemId === item.id).length,
    };
  });
}
