import "server-only";
import { asc, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/lib/db/client";
import { calcInvoices, loadBase, syncInvoiceStatus, type Base } from "@/lib/queries/money";
import { INVOICE_TYPES, PAYMENT_STATUSES, num } from "@/components/money/options";

/**
 * Reading and changing project costs from a script (see docs/costs-api.md).
 * A request is a list of changes. They are saved together or not at all, and a
 * request without save: true only reports what would happen.
 */
export class CostsError extends Error {}
type Fields = Record<string, unknown>;

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
function fail(msg: string): never {
  throw new CostsError(msg);
}

/** Typed access to one change. Unknown field names are refused, so a typo never passes silently. */
function reader(c: Fields, allowed: string[]) {
  const extra = Object.keys(c).filter((k) => k !== "action" && !allowed.includes(k));
  if (extra.length) fail(`Unknown field: ${extra.join(", ")}. Allowed: ${allowed.join(", ")}`);
  const text = (k: string) => {
    const v = c[k];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== "string" || !v.trim()) fail(`${k} must be text`);
    return v.trim();
  };
  const date = (k: string) => {
    const v = text(k);
    if (v === undefined) return undefined;
    const d = new Date(`${v}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) fail(`${k} must be a real date, YYYY-MM-DD`);
    return v;
  };
  const amount = (k: string) => {
    const v = c[k];
    if (v === undefined || v === null) return undefined;
    if (typeof v !== "number" || !(v > 0) || !Number.isFinite(v) || Math.abs(v * 100 - Math.round(v * 100)) > 1e-6) fail(`${k} must be a number above zero with at most 2 decimals`);
    return v.toFixed(2);
  };
  const oneOf = (k: string, options: string[]) => {
    const v = text(k);
    if (v !== undefined && !options.includes(v)) fail(`${k} must be one of: ${options.join(", ")}`);
    return v;
  };
  return { text, date, amount, oneOf };
}
const need = <T,>(v: T | undefined, name: string): T => v ?? fail(`${name} is required`);

async function findProject(db: DB, name?: string) {
  const all = await db.select().from(schema.projects).orderBy(asc(schema.projects.createdAt));
  const hits = name ? all.filter((p) => p.id === name || norm(p.name) === norm(name) || norm(p.shortName) === norm(name)) : all;
  if (hits.length !== 1) fail(`Name one house in "project": ${all.map((p) => p.name).join(", ") || "none exist yet"}`);
  return hits[0];
}

function findVendor(base: Base, name: string) {
  const hits = base.vendors.filter((v) => norm(v.name) === norm(name));
  if (hits.length !== 1) fail(`${hits.length ? "More than one" : "No"} vendor named "${name}". Vendors: ${base.vendors.map((v) => v.name).join(", ")}`);
  return hits[0];
}

const lineLabel = (l: Base["lines"][number]) => `${l.costClass ?? "Soft"} > ${l.budgetBucket ?? "Other"} > ${l.description}`;
function findCategory(base: Base, label: string) {
  const active = base.lines.filter((l) => l.active);
  const hits = active.filter((l) => norm(lineLabel(l)) === norm(label));
  if (hits.length !== 1) fail(`${hits.length ? "More than one" : "No"} category "${label}". Categories: ${active.map(lineLabel).join("; ")}`);
  return hits[0];
}

function invoicesNumbered(base: Base, vendorId: string, number: string) {
  return base.invs.filter((i) => i.vendorId === vendorId && i.status !== "Void" && norm(i.invoiceNumber) === norm(number));
}
function findInvoice(base: Base, r: ReturnType<typeof reader>) {
  const vendor = findVendor(base, need(r.text("vendor"), "vendor"));
  const number = need(r.text("invoice"), "invoice");
  const hits = invoicesNumbered(base, vendor.id, number);
  if (hits.length !== 1) fail(`${hits.length ? "More than one" : "No"} invoice ${number} for ${vendor.name}`);
  return { inv: hits[0], calc: calcInvoices(base).find((x) => x.id === hits[0].id)! };
}

/** The fields that differ, before and after, for the reply and the audit log. */
function difference(row: Fields, set: Fields) {
  const keys = Object.keys(set).filter((k) => set[k] !== undefined && set[k] !== row[k]);
  if (!keys.length) fail("Nothing to change");
  return {
    detail: { before: Object.fromEntries(keys.map((k) => [k, row[k]])), after: Object.fromEntries(keys.map((k) => [k, set[k]])) },
    words: keys.map((k) => `${k} ${row[k] ?? "blank"} -> ${set[k] ?? "blank"}`).join("; "),
  };
}

const DETAILS = ["date", "received", "amount", "description", "notes", "category"];

async function applyChange(db: DB, projectId: string, c: Fields): Promise<string> {
  const base = await loadBase(projectId, db);
  const audit = (action: string, entity: string, entityId: string, detail: Fields) =>
    db.insert(schema.auditLog).values({ projectId, actor: "Costs API", action, entity, entityId, detail });

  switch (c.action) {
    case "add_invoice": {
      const r = reader(c, ["vendor", "new_vendor", "invoice", "type", ...DETAILS]);
      const number = need(r.text("invoice"), "invoice");
      const amount = need(r.amount("amount"), "amount");
      const date = need(r.date("date"), "date");
      const line = findCategory(base, need(r.text("category"), "category"));
      const name = need(r.text("vendor"), "vendor");
      const isNew = c.new_vendor === true && !base.vendors.some((v) => norm(v.name) === norm(name));
      const vendor = isNew
        ? (await db.insert(schema.vendors).values({ projectId, name, trade: line.budgetBucket }).returning())[0]
        : findVendor(base, name);
      if (invoicesNumbered(base, vendor.id, number).length) fail(`${vendor.name} already has invoice ${number}. Use replace_invoice to change it`);
      const [inv] = await db.insert(schema.invoices).values({
        projectId, vendorId: vendor.id, budgetLineId: line.id, invoiceNumber: number,
        invoiceType: r.oneOf("type", INVOICE_TYPES) ?? "Vendor", invoiceDate: date, receivedDate: r.date("received") ?? date,
        amount, description: r.text("description"), notes: r.text("notes"),
        status: "Approved", approvalStatus: "Approved", lienWaiverStatus: "Not Required",
      }).returning();
      await audit("invoice.created", "invoice", inv.id, { amount });
      return `Added invoice ${number} for ${vendor.name}: $${amount}`;
    }
    case "replace_invoice": {
      const r = reader(c, ["vendor", "invoice", ...DETAILS]);
      const { inv, calc } = findInvoice(base, r);
      const amount = r.amount("amount");
      if (amount && calc.lineCount) fail(`Invoice ${inv.invoiceNumber} is split into lines; change its amount on its page`);
      if (amount && num(amount) + calc.stored - calc.retainage < calc.paid - 0.005) fail(`$${amount} is less than the $${calc.paid.toFixed(2)} already paid on invoice ${inv.invoiceNumber}`);
      const category = r.text("category");
      const set = {
        invoiceDate: r.date("date"), receivedDate: r.date("received"), amount, description: r.text("description"),
        notes: r.text("notes"), budgetLineId: category ? findCategory(base, category).id : undefined,
      };
      const diff = difference(inv, set);
      await db.update(schema.invoices).set(set).where(eq(schema.invoices.id, inv.id));
      await syncInvoiceStatus(projectId, inv.id, db);
      await audit("invoice.updated", "invoice", inv.id, diff.detail);
      return `Replaced invoice ${inv.invoiceNumber}: ${diff.words}`;
    }
    case "add_payment": {
      const r = reader(c, ["vendor", "invoice", "date", "amount", "method", "reference", "status", "notes"]);
      const { inv, calc } = findInvoice(base, r);
      const amount = need(r.amount("amount"), "amount");
      const date = need(r.date("date"), "date");
      const reference = r.text("reference");
      const status = r.oneOf("status", ["Issued", "Cleared"]) ?? "Cleared";
      const vendorInvoices = new Set(base.invs.filter((i) => i.vendorId === inv.vendorId).map((i) => i.id));
      const repeat = base.pays.some((p) => p.status !== "Void" && vendorInvoices.has(p.invoiceId) && (reference && p.reference
        ? norm(p.reference) === norm(reference) && p.invoiceId === inv.id
        : p.invoiceId === inv.id && p.paymentDate === date && num(p.amount) === num(amount)));
      if (repeat) fail(`That payment is already recorded on invoice ${inv.invoiceNumber}`);
      if (!calc.isApproved) fail(`Invoice ${inv.invoiceNumber} is not approved`);
      if (num(amount) > calc.open + 0.005) fail(`$${amount} is more than the $${calc.open.toFixed(2)} open on invoice ${inv.invoiceNumber}`);
      const [pay] = await db.insert(schema.invoicePayments).values({
        projectId, invoiceId: inv.id, paymentDate: date, amount, paymentMethod: r.text("method"), reference, status,
        clearedDate: status === "Cleared" ? date : null, notes: r.text("notes"),
      }).returning();
      await syncInvoiceStatus(projectId, inv.id, db);
      await audit("payment.recorded", "invoice", inv.id, { paymentId: pay.id, amount });
      return `Paid $${amount} on ${date} toward invoice ${inv.invoiceNumber}`;
    }
    case "update_payment": {
      const r = reader(c, ["id", "date", "method", "reference", "status", "notes"]);
      const id = need(r.text("id"), "id");
      const pay = base.pays.find((p) => p.id === id) ?? fail("No payment with that id");
      const status = r.oneOf("status", PAYMENT_STATUSES);
      if (pay.status === "Void" && status && status !== "Void") fail("A void payment stays void; add it again instead");
      const date = r.date("date");
      const set = {
        paymentDate: date, paymentMethod: r.text("method"), reference: r.text("reference"), status, notes: r.text("notes"),
        clearedDate: (status ?? pay.status) === "Cleared" ? date ?? pay.clearedDate ?? pay.paymentDate : null,
      };
      const diff = difference(pay, set);
      await db.update(schema.invoicePayments).set(set).where(eq(schema.invoicePayments.id, pay.id));
      await syncInvoiceStatus(projectId, pay.invoiceId, db);
      await audit("payment.updated", "invoice_payment", pay.id, diff.detail);
      return `Updated the $${pay.amount} payment: ${diff.words}`;
    }
    default:
      return fail("action must be add_invoice, replace_invoice, add_payment or update_payment");
  }
}

/** Contracts, invoices and payments of one house, optionally for vendors whose name contains `vendor`. */
export async function readCosts(projectName?: string, vendor?: string, conn?: DB) {
  const db = conn ?? await getDb();
  const project = await findProject(db, projectName);
  const base = await loadBase(project.id, db);
  const wanted = new Set(base.vendors.filter((v) => !vendor || norm(v.name).includes(norm(vendor))).map((v) => v.id));
  const show = (id: string | null) => (id ? wanted.has(id) : !vendor);
  const category = (id: string | null) => {
    const l = base.lines.find((x) => x.id === id);
    return l ? lineLabel(l) : null;
  };
  const invoices = calcInvoices(base).filter((i) => show(i.vendorId)).map((i) => ({
    vendor: i.vendor, invoice: i.invoiceNumber, date: i.invoiceDate, status: i.status, category: category(i.budgetLineId),
    description: i.description, notes: base.invs.find((x) => x.id === i.id)?.notes, billed: i.due, paid: i.paid, open: i.open,
    payments: base.pays.filter((p) => p.invoiceId === i.id).map((p) => ({
      id: p.id, date: p.paymentDate, amount: num(p.amount), method: p.paymentMethod, reference: p.reference, status: p.status,
      cleared: p.clearedDate, notes: p.notes,
    })),
  }));
  const live = invoices.filter((i) => i.status !== "Void");
  const total = (k: "billed" | "paid" | "open") => Math.round(live.reduce((t, i) => t + i[k], 0) * 100) / 100;
  return {
    project: project.name,
    totals: { billed: total("billed"), paid: total("paid"), open: total("open") },
    categories: base.lines.filter((l) => l.active).map(lineLabel),
    contracts: base.commitments.filter((c) => show(c.vendorId)).map((c) => ({
      vendor: base.vendors.find((v) => v.id === c.vendorId)?.name ?? null, reference: c.reference, date: c.commitmentDate,
      status: c.status, category: category(c.budgetLineId), description: c.description,
      amount: num(c.originalAmount) + num(c.approvedChangeAmount),
    })),
    invoices,
  };
}

class Preview extends Error {}

/** Applies every change in one transaction; without `save` it is rolled back after reporting. */
export async function changeCosts(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body)) fail("Send an object with a changes list");
  const { project: name, changes, save, ...rest } = body as Fields;
  if (Object.keys(rest).length) fail(`Unknown field: ${Object.keys(rest).join(", ")}`);
  if (name !== undefined && typeof name !== "string") fail("project must be text");
  if (save !== undefined && typeof save !== "boolean") fail("save must be true or false");
  if (!Array.isArray(changes) || !changes.length || changes.length > 100) fail("changes must be a list of 1 to 100 changes");

  const db = await getDb();
  const project = await findProject(db, name);
  const done: string[] = [];
  let totals = { billed: 0, paid: 0, open: 0 };
  try {
    await db.transaction(async (t) => {
      const tx = t as unknown as DB;
      // One request at a time per house, so the same payment sent twice is caught.
      await tx.select({ id: schema.projects.id }).from(schema.projects).where(eq(schema.projects.id, project.id)).for("update");
      for (const [i, c] of (changes as unknown[]).entries()) {
        try {
          if (!c || typeof c !== "object" || Array.isArray(c)) fail("must be an object");
          done.push(await applyChange(tx, project.id, c as Fields));
        } catch (e) {
          if (e instanceof CostsError) fail(`Change ${i + 1}: ${e.message}. Nothing was saved.`);
          throw e;
        }
      }
      totals = (await readCosts(project.id, undefined, tx)).totals;
      if (save !== true) throw new Preview();
    });
  } catch (e) {
    if (!(e instanceof Preview)) throw e;
  }
  return { saved: save === true, project: project.name, changes: done, totals };
}
