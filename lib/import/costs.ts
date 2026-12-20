import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";

/**
 * Cost ledger import: one sheet of contracts, invoices and payments, each placed in
 * Cost Class (Hard / Soft) > Category > Sub-category. Categories are owner budget lines
 * (cost_class, budget_bucket, description). Re-importing the same sheet changes nothing.
 *
 * Columns: Record Type (Contract | Invoice | Payment), Cost Class, Category, Sub-category,
 * Vendor, Reference, Date, Amount, Pays Invoice #, Method, Description, Source File, Notes.
 * A refund is a Payment with a negative Amount and no "Pays Invoice #".
 * A payment whose "Pays Invoice #" is blank or unknown gets a receipt-only invoice of the same amount.
 */
type Row = Record<string, unknown>;
export type CostImportResult = { inserted: number; skipped: number; errors: string[] };

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
const get = (r: Row, h: string) => {
  for (const [k, v] of Object.entries(r)) if (norm(k) === norm(h)) return v == null ? "" : String(v).trim();
  return "";
};
const amount = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};
const isoDate = (s: string) => {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

export async function runCostImport(projectId: string, fileName: string, rows: Row[]): Promise<CostImportResult> {
  const db = await getDb();
  const res: CostImportResult = { inserted: 0, skipped: 0, errors: [] };
  const s = schema;

  const lines = await db.select().from(s.budgetLines).where(eq(s.budgetLines.projectId, projectId));
  const vendors = await db.select().from(s.vendors).where(eq(s.vendors.projectId, projectId));
  const lineKey = (c: unknown, b: unknown, d: unknown) => [c, b, d].map(norm).join("|");
  const lineIds = new Map(lines.map((l) => [lineKey(l.costClass, l.budgetBucket, l.description), l.id]));
  const vendorIds = new Map(vendors.map((v) => [norm(v.name), v.id]));
  let nextLineNo = lines.reduce((m, l) => Math.max(m, l.lineNo ?? 0), 0) + 1;

  async function lineFor(costClass: string, category: string, sub: string) {
    const k = lineKey(costClass, category, sub);
    const hit = lineIds.get(k);
    if (hit) return hit;
    const [l] = await db.insert(s.budgetLines).values({
      projectId, lineNo: nextLineNo++, costClass, budgetBucket: category, description: sub,
      pricingStatus: "Contract", responsibility: "Owner",
    }).returning();
    lineIds.set(k, l.id);
    return l.id;
  }
  async function vendorFor(name: string, trade: string) {
    const hit = vendorIds.get(norm(name));
    if (hit) return hit;
    const [v] = await db.insert(s.vendors).values({ projectId, name, trade }).returning();
    vendorIds.set(norm(name), v.id);
    return v.id;
  }
  async function findInvoice(vendorId: string, ref: string) {
    if (!ref) return null;
    const [inv] = await db.select().from(s.invoices).where(and(
      eq(s.invoices.projectId, projectId), eq(s.invoices.vendorId, vendorId), eq(s.invoices.invoiceNumber, ref))).limit(1);
    return inv ?? null;
  }

  // Contracts first, then invoices, then payments, so payments find their invoices.
  const order = { contract: 0, invoice: 1, payment: 2 } as Record<string, number>;
  const indexed = rows.map((r, i) => ({ r, line: i + 2, kind: norm(get(r, "Record Type")) }))
    .sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
  const touched = new Set<string>();

  for (const { r, line, kind } of indexed) {
    const costClass = get(r, "Cost Class") || "Soft";
    const category = get(r, "Category");
    const sub = get(r, "Sub-category") || category;
    const vendor = get(r, "Vendor");
    const ref = get(r, "Reference");
    const date = isoDate(get(r, "Date"));
    const amt = amount(get(r, "Amount"));
    const desc = get(r, "Description") || null;
    const notes = [get(r, "Notes"), get(r, "Source File") && `Source: ${get(r, "Source File")}`].filter(Boolean).join(" · ") || null;
    if (!(kind in order)) { res.errors.push(`Row ${line}: Record Type must be Contract, Invoice or Payment`); res.skipped++; continue; }
    if (!category || !vendor || Number.isNaN(amt)) { res.errors.push(`Row ${line}: Category, Vendor and Amount are required`); res.skipped++; continue; }

    const budgetLineId = await lineFor(costClass, category, sub);
    const vendorId = await vendorFor(vendor, category);

    if (kind === "contract") {
      const [dup] = await db.select().from(s.commitments).where(and(eq(s.commitments.projectId, projectId),
        eq(s.commitments.vendorId, vendorId), eq(s.commitments.reference, ref || desc || ""))).limit(1);
      if (dup) { res.skipped++; continue; }
      await db.insert(s.commitments).values({ projectId, budgetLineId, vendorId, commitmentType: "Professional Service",
        status: "Approved", reference: ref || desc || "", description: desc, originalAmount: String(amt), commitmentDate: date, notes });
      res.inserted++;
    } else if (kind === "invoice") {
      if (await findInvoice(vendorId, ref)) { res.skipped++; continue; }
      await db.insert(s.invoices).values({ projectId, invoiceNumber: ref || null, invoiceType: "Consultant", vendorId, budgetLineId,
        invoiceDate: date, receivedDate: date, description: desc, status: "Approved", approvalStatus: "Approved",
        lienWaiverStatus: "Not Required", amount: String(amt), notes });
      res.inserted++;
    } else {
      const paysRef = get(r, "Pays Invoice #");
      let inv = await findInvoice(vendorId, paysRef);
      if (!inv) {
        const receiptRef = ref || paysRef || `Receipt ${date ?? ""}`.trim();
        inv = await findInvoice(vendorId, receiptRef);
        if (!inv) {
          [inv] = await db.insert(s.invoices).values({ projectId, invoiceNumber: receiptRef, invoiceType: "Owner Direct", vendorId, budgetLineId,
            invoiceDate: date, receivedDate: date, description: desc ?? "Payment with no invoice on file", status: "Approved",
            approvalStatus: "Approved", lienWaiverStatus: "Not Required", amount: String(amt),
            notes: [amt < 0 ? "Refund received" : "Receipt only: no invoice on file", notes].filter(Boolean).join(" · ") }).returning();
        }
      }
      const [dup] = await db.select().from(s.invoicePayments).where(and(eq(s.invoicePayments.invoiceId, inv.id),
        eq(s.invoicePayments.amount, amt.toFixed(2)), date ? eq(s.invoicePayments.paymentDate, date) : undefined)).limit(1);
      if (dup) { res.skipped++; continue; }
      await db.insert(s.invoicePayments).values({ projectId, invoiceId: inv.id, paymentDate: date, amount: amt.toFixed(2),
        paymentMethod: get(r, "Method") || null, reference: ref || null, status: "Cleared", clearedDate: date, notes });
      touched.add(inv.id);
      res.inserted++;
    }
  }

  // Paid status follows the payments.
  for (const id of touched) {
    const [inv] = await db.select().from(s.invoices).where(eq(s.invoices.id, id));
    const pays = await db.select().from(s.invoicePayments).where(eq(s.invoicePayments.invoiceId, id));
    const paid = pays.filter((p) => p.status !== "Void").reduce((t, p) => t + Number(p.amount), 0);
    const due = Number(inv.amount ?? 0);
    const status = paid >= due - 0.005 ? "Paid" : paid > 0 ? "Partially Paid" : inv.status;
    await db.update(s.invoices).set({ status }).where(eq(s.invoices.id, id));
  }

  await db.insert(s.importRuns).values({ projectId, importType: "costs", fileName, inserted: res.inserted, updated: 0,
    skipped: res.skipped, errors: res.errors.slice(0, 200) });
  await db.insert(s.auditLog).values({ projectId, actor: "Owner", action: "import", entity: "costs",
    detail: { file: fileName, inserted: res.inserted, skipped: res.skipped } });
  return res;
}
