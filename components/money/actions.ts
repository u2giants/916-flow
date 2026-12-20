"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { calcInvoices, loadBase } from "@/lib/queries/money";
import {
  formBool, formDate, formNumber, formText, formUuid, num,
} from "./options";

type Owned = PgTable & { id: PgColumn; projectId: PgColumn };

/** Returns the id only when that record belongs to this project. */
async function own(table: Owned, projectId: string, raw: FormDataEntryValue | null): Promise<string | null> {
  const v = formUuid(raw);
  if (!v) return null;
  const db = await getDb();
  const [row] = await db.select({ id: table.id }).from(table)
    .where(and(eq(table.id, v), eq(table.projectId, projectId))).limit(1);
  return row ? v : null;
}

async function audit(projectId: string, action: string, entity: string, entityId: string | null, detail?: Record<string, unknown>) {
  const db = await getDb();
  await db.insert(schema.auditLog).values({ projectId, actor: "Owner", action, entity, entityId, detail: detail ?? null });
}

function refresh() {
  revalidatePath("/", "layout");
}

/** Sends the owner back to the page with a short message (validation problems only). */
function bounce(path: string, msg: string): never {
  redirect(`${path}?msg=${encodeURIComponent(msg)}`);
}

function today(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

// ---------------------------------------------------------------- budget lines

export async function saveBudgetLine(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const lineId = formUuid(form.get("id"));
  const description = formText(form.get("description"));
  const path = lineId ? `/budget/${lineId}` : "/budget";
  if (!description) bounce(path, "A budget line needs a description.");

  const roomId = await own(schema.rooms, project.id, form.get("room_id"));
  const costCodeId = await own(schema.costCodes, project.id, form.get("cost_code_id"));
  const lineNo = formNumber(form.get("line_no"));
  const values = {
    lineNo: lineNo === null ? null : Math.round(Number(lineNo)),
    description,
    budgetBucket: formText(form.get("budget_bucket")),
    costClass: formText(form.get("cost_class")),
    pricingStatus: formText(form.get("pricing_status")),
    responsibility: formText(form.get("responsibility")),
    originalBudget: formNumber(form.get("original_budget")),
    allowanceAmount: formNumber(form.get("allowance_amount")),
    contingencyAmount: formNumber(form.get("contingency_amount")),
    forecastOverride: formNumber(form.get("forecast_override")),
    roomId,
    costCodeId,
    notes: formText(form.get("notes")),
    excludeFromConstruction: formBool(form.get("exclude_from_construction")),
  };

  if (lineId) {
    const [existing] = await db.select({ id: schema.budgetLines.id }).from(schema.budgetLines)
      .where(and(eq(schema.budgetLines.id, lineId), eq(schema.budgetLines.projectId, project.id))).limit(1);
    if (!existing) bounce("/budget", "That budget line is not in this house.");
    await db.update(schema.budgetLines)
      .set({ ...values, active: formBool(form.get("active")) })
      .where(eq(schema.budgetLines.id, lineId));
    await audit(project.id, "budget_line.updated", "budget_line", lineId, { description });
    refresh();
    return;
  }

  const [created] = await db.insert(schema.budgetLines).values({ projectId: project.id, ...values, active: true })
    .returning({ id: schema.budgetLines.id });
  await audit(project.id, "budget_line.created", "budget_line", created.id, { description });
  refresh();
}

// ---------------------------------------------------------------- commitments

export async function createCommitment(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const budgetLineId = await own(schema.budgetLines, project.id, form.get("budget_line_id"));
  const vendorId = await own(schema.vendors, project.id, form.get("vendor_id"));
  const description = formText(form.get("description"));
  const original = formNumber(form.get("original_amount"));
  if (!description && original === null) bounce(budgetLineId ? `/budget/${budgetLineId}` : "/budget", "A commitment needs a description or an amount.");
  const [row] = await db.insert(schema.commitments).values({
    projectId: project.id,
    budgetLineId,
    vendorId,
    commitmentType: formText(form.get("commitment_type")) ?? "Subcontract",
    status: formText(form.get("status")) ?? "Draft",
    reference: formText(form.get("reference")),
    description,
    originalAmount: original,
    approvedChangeAmount: formNumber(form.get("approved_change_amount")),
    commitmentDate: formDate(form.get("commitment_date")),
    notes: formText(form.get("notes")),
  }).returning({ id: schema.commitments.id });
  await audit(project.id, "commitment.created", "commitment", row.id, { description });
  refresh();
}

// ---------------------------------------------------------------- invoices

function invoiceHeaderValues(form: FormData) {
  return {
    invoiceType: formText(form.get("invoice_type")) ?? "Vendor",
    invoiceNumber: formText(form.get("invoice_number")),
    invoiceDate: formDate(form.get("invoice_date")),
    receivedDate: formDate(form.get("received_date")),
    dueDate: formDate(form.get("due_date")),
    billingPeriodStart: formDate(form.get("billing_period_start")),
    billingPeriodEnd: formDate(form.get("billing_period_end")),
    priorPaymentsClaimed: formNumber(form.get("prior_payments_claimed")),
    amount: formNumber(form.get("amount")),
    storedMaterials: formNumber(form.get("stored_materials_amount")),
    retainageAmount: formNumber(form.get("retainage_amount")),
    lienWaiverStatus: formText(form.get("lien_waiver_status")) ?? "Not Reviewed",
    description: formText(form.get("description")),
    notes: formText(form.get("notes")),
  };
}

export async function createInvoice(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.invoices).values({
    projectId: project.id,
    ...invoiceHeaderValues(form),
    vendorId: await own(schema.vendors, project.id, form.get("vendor_id")),
    commitmentId: await own(schema.commitments, project.id, form.get("commitment_id")),
    budgetLineId: await own(schema.budgetLines, project.id, form.get("budget_line_id")),
    status: "Received",
    approvalStatus: "Pending",
  }).returning({ id: schema.invoices.id });
  await audit(project.id, "invoice.created", "invoice", row.id, { type: formText(form.get("invoice_type")) });
  revalidatePath("/payments");
  redirect(`/payments/invoices/${row.id}`);
}

export async function updateInvoice(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("id"));
  if (!invoiceId) bounce("/payments", "That invoice is not in this house.");
  const status = formText(form.get("status"));
  await db.update(schema.invoices).set({
    ...invoiceHeaderValues(form),
    vendorId: await own(schema.vendors, project.id, form.get("vendor_id")),
    commitmentId: await own(schema.commitments, project.id, form.get("commitment_id")),
    budgetLineId: await own(schema.budgetLines, project.id, form.get("budget_line_id")),
    ...(status ? { status } : {}),
  }).where(eq(schema.invoices.id, invoiceId));
  await audit(project.id, "invoice.updated", "invoice", invoiceId);
  refresh();
}

/** Stores a progress-billing allocation line. Retainage is computed from the percent when no amount is typed. */
export async function addInvoiceLine(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("invoice_id"));
  if (!invoiceId) bounce("/payments", "That invoice is not in this house.");
  const path = `/payments/invoices/${invoiceId}`;
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (inv.status === "Void") bounce(path, "A void invoice cannot take new allocation lines.");

  const current = num(formNumber(form.get("current_work")));
  const stored = num(formNumber(form.get("stored_materials_amount")));
  const percent = formNumber(form.get("retainage_percent"));
  const typedRetainage = formNumber(form.get("retainage_amount"));
  const retainage = typedRetainage !== null ? Number(typedRetainage)
    : percent !== null ? ((current + stored) * Number(percent)) / 100 : 0;

  const existing = await db.select({ id: schema.invoiceLines.id }).from(schema.invoiceLines)
    .where(eq(schema.invoiceLines.invoiceId, invoiceId));
  const [row] = await db.insert(schema.invoiceLines).values({
    projectId: project.id,
    invoiceId,
    lineNo: existing.length + 1,
    description: formText(form.get("description")),
    budgetLineId: await own(schema.budgetLines, project.id, form.get("budget_item_id")),
    costCodeId: await own(schema.costCodes, project.id, form.get("cost_code_id")),
    roomId: await own(schema.rooms, project.id, form.get("room_id")),
    scheduledValue: formNumber(form.get("scheduled_value")),
    priorWork: formNumber(form.get("prior_work_amount")),
    currentWork: formNumber(form.get("current_work")),
    storedMaterials: formNumber(form.get("stored_materials_amount")),
    retainagePercent: percent,
    retainageAmount: String(Math.round(retainage * 100) / 100),
    notes: formText(form.get("notes")),
  }).returning({ id: schema.invoiceLines.id });
  await audit(project.id, "invoice_line.added", "invoice_line", row.id, { invoiceId });
  refresh();
}

export async function deleteInvoiceLine(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const lineId = await own(schema.invoiceLines, project.id, form.get("id"));
  if (!lineId) return;
  await db.delete(schema.invoiceLines).where(eq(schema.invoiceLines.id, lineId));
  await audit(project.id, "invoice_line.deleted", "invoice_line", lineId);
  refresh();
}

/** Owner approval / rejection. Approving moves a draft or received invoice to Approved. */
export async function recordInvoiceDecision(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("invoice_id"));
  if (!invoiceId) bounce("/payments", "That invoice is not in this house.");
  const path = `/payments/invoices/${invoiceId}`;
  const decision = formText(form.get("decision")) === "Reject" ? "Reject" : "Approve";
  const stage = formText(form.get("stage")) ?? "Review";
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (inv.status === "Void") bounce(path, "A void invoice cannot be approved.");

  await db.insert(schema.invoiceApprovals).values({
    projectId: project.id, invoiceId, stage, decision, comments: formText(form.get("comments")),
  });
  if (decision === "Approve") {
    const nextStatus = inv.status === "Draft" || inv.status === "Received" ? "Approved" : inv.status;
    await db.update(schema.invoices).set({ approvalStatus: "Approved", status: nextStatus }).where(eq(schema.invoices.id, invoiceId));
  } else {
    await db.update(schema.invoices).set({ approvalStatus: "Rejected" }).where(eq(schema.invoices.id, invoiceId));
  }
  await audit(project.id, `invoice.${decision.toLowerCase()}d`, "invoice", invoiceId, { stage });
  refresh();
}

export async function addLienWaiver(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("invoice_id"));
  if (!invoiceId) bounce("/payments", "That invoice is not in this house.");
  await db.insert(schema.lienWaivers).values({
    projectId: project.id,
    invoiceId,
    vendorId: await own(schema.vendors, project.id, form.get("vendor_id")),
    waiverType: formText(form.get("waiver_type")) ?? "Conditional Progress",
    status: formText(form.get("status")) ?? "Missing",
    throughDate: formDate(form.get("through_date")),
    amount: formNumber(form.get("amount")),
    notes: formText(form.get("notes")),
  });
  await audit(project.id, "lien_waiver.added", "invoice", invoiceId);
  refresh();
}

export async function setLienWaiverStatus(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const waiverId = await own(schema.lienWaivers, project.id, form.get("id"));
  if (!waiverId) return;
  await db.update(schema.lienWaivers).set({ status: formText(form.get("status")) ?? "Missing" })
    .where(eq(schema.lienWaivers.id, waiverId));
  await audit(project.id, "lien_waiver.status_changed", "lien_waiver", waiverId);
  refresh();
}

// ---------------------------------------------------------------- payments

/** Keeps an invoice's status in step with its approval and payments. */
async function syncInvoiceStatus(projectId: string, invoiceId: string) {
  const db = await getDb();
  const base = await loadBase(projectId);
  const calc = calcInvoices(base).find((c) => c.id === invoiceId);
  const [inv] = await db.select().from(schema.invoices).where(eq(schema.invoices.id, invoiceId)).limit(1);
  if (!calc || inv.status === "Void") return;
  let status: string;
  if (calc.due > 0 && calc.open <= 0.005 && calc.paid > 0) status = "Paid";
  else if (calc.paid > 0) status = "Partially Paid";
  else status = inv.approvalStatus === "Approved" ? "Approved" : "Received";
  if (status !== inv.status) await db.update(schema.invoices).set({ status }).where(eq(schema.invoices.id, invoiceId));
}

export async function recordInvoicePayment(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("invoice_id"));
  if (!invoiceId) bounce("/payments", "That invoice is not in this house.");
  const path = `/payments/invoices/${invoiceId}`;
  const amount = num(formNumber(form.get("amount")));
  if (amount <= 0) bounce(path, "Enter a payment amount greater than zero.");

  const base = await loadBase(project.id);
  const calc = calcInvoices(base).find((c) => c.id === invoiceId);
  if (!calc || calc.status === "Void") bounce(path, "A void invoice cannot take payments.");
  if (!calc.isApproved) bounce(path, "Approve the invoice before recording a payment.");
  if (amount > calc.open + 0.005) bounce(path, "That payment is more than the open balance on this invoice.");

  await db.insert(schema.invoicePayments).values({
    projectId: project.id,
    invoiceId,
    paymentDate: formDate(form.get("payment_date")) ?? today(),
    amount: String(amount),
    paymentMethod: formText(form.get("payment_method")),
    reference: formText(form.get("reference")),
    status: formText(form.get("status")) === "Cleared" ? "Cleared" : "Issued",
    notes: formText(form.get("notes")),
  });
  await syncInvoiceStatus(project.id, invoiceId);
  await audit(project.id, "payment.recorded", "invoice", invoiceId, { amount });
  refresh();
}

export async function setPaymentStatus(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const paymentId = await own(schema.invoicePayments, project.id, form.get("id"));
  if (!paymentId) return;
  const status = formText(form.get("status")) ?? "Issued";
  const [pay] = await db.select().from(schema.invoicePayments).where(eq(schema.invoicePayments.id, paymentId)).limit(1);
  const paymentDate = formDate(form.get("payment_date")) ?? pay.paymentDate;
  await db.update(schema.invoicePayments).set({
    status,
    paymentDate,
    clearedDate: status === "Cleared" ? (formDate(form.get("cleared_date")) ?? today()) : null,
  }).where(eq(schema.invoicePayments.id, paymentId));
  await syncInvoiceStatus(project.id, pay.invoiceId);
  await audit(project.id, `payment.${status.toLowerCase()}`, "invoice_payment", paymentId, { paymentDate, previousPaymentDate: pay.paymentDate });
  refresh();
}

/** Bookkeeping: marks the open balance paid (records one payment for it) or reverses every payment. */
export async function markInvoicePaid(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("invoice_id"));
  if (!invoiceId) return;
  const base = await loadBase(project.id);
  const calc = calcInvoices(base).find((c) => c.id === invoiceId);
  if (!calc || !calc.isApproved || calc.open <= 0.005) return;
  await db.insert(schema.invoicePayments).values({
    projectId: project.id, invoiceId, paymentDate: today(), amount: calc.open.toFixed(2),
    paymentMethod: "Bookkeeping", status: "Issued", notes: "Marked paid from Bookkeeping",
  });
  await syncInvoiceStatus(project.id, invoiceId);
  await audit(project.id, "invoice.marked_paid", "invoice", invoiceId, { amount: calc.open });
  refresh();
}

export async function markInvoiceUnpaid(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const invoiceId = await own(schema.invoices, project.id, form.get("invoice_id"));
  if (!invoiceId) return;
  await db.update(schema.invoicePayments).set({ status: "Void" })
    .where(and(eq(schema.invoicePayments.invoiceId, invoiceId), eq(schema.invoicePayments.projectId, project.id)));
  await syncInvoiceStatus(project.id, invoiceId);
  await audit(project.id, "invoice.marked_unpaid", "invoice", invoiceId);
  refresh();
}

// ---------------------------------------------------------------- contracts & client billing

export async function createClientBilling(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const title = formText(form.get("title"));
  if (!title) bounce("/billing", "Give the proposal or pay application a title.");
  await db.insert(schema.clientBillings).values({
    projectId: project.id,
    kind: formText(form.get("kind")) === "Pay Application" ? "Pay Application" : "Proposal",
    number: formText(form.get("number")),
    title,
    state: "Draft",
    approverName: formText(form.get("approver_name")),
    estimateId: await own(schema.estimates, project.id, form.get("estimate_id")),
    amount: formNumber(form.get("amount")),
    dueDate: formDate(form.get("due_date")),
    notes: formText(form.get("notes")),
  });
  await audit(project.id, "client_billing.created", "client_billing", null, { title });
  refresh();
}

/** Moves a proposal or pay application forward, or records a receipt against it. */
export async function updateClientBilling(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const billingId = await own(schema.clientBillings, project.id, form.get("id"));
  if (!billingId) return;
  const [doc] = await db.select().from(schema.clientBillings).where(eq(schema.clientBillings.id, billingId)).limit(1);
  const to = formText(form.get("to"));
  if (to === "Receipt") {
    const receipt = num(formNumber(form.get("received_amount")));
    if (receipt <= 0) bounce("/billing", "Enter the amount received.");
    const total = num(doc.receivedAmount) + receipt;
    const state = num(doc.amount) > 0 && total >= num(doc.amount) ? "Paid" : doc.state;
    await db.update(schema.clientBillings).set({ receivedAmount: String(total), state }).where(eq(schema.clientBillings.id, billingId));
  } else if (to === "Issued") {
    await db.update(schema.clientBillings).set({ state: "Issued", issuedDate: doc.issuedDate ?? today() }).where(eq(schema.clientBillings.id, billingId));
  } else if (to === "Approved" || to === "Void") {
    await db.update(schema.clientBillings).set({ state: to }).where(eq(schema.clientBillings.id, billingId));
  }
  await audit(project.id, `client_billing.${(to ?? "updated").toLowerCase()}`, "client_billing", billingId);
  refresh();
}

// ---------------------------------------------------------------- change orders

export async function createChangeOrder(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const title = formText(form.get("title"));
  if (!title) bounce("/changes", "A change needs a title.");
  const [last] = await db.select({ changeNo: schema.changeOrders.changeNo }).from(schema.changeOrders)
    .where(eq(schema.changeOrders.projectId, project.id)).orderBy(schema.changeOrders.changeNo).limit(1);
  const changeNo = (last?.changeNo ?? 0) + 1;
  const days = formNumber(form.get("schedule_impact_days"));
  const [row] = await db.insert(schema.changeOrders).values({
    projectId: project.id,
    changeNo,
    title,
    sourceType: formText(form.get("source_type")) ?? "Owner Request",
    requestedBy: formText(form.get("requested_by")),
    costImpactStatus: formText(form.get("cost_impact_status")) ?? "Unknown",
    status: "Potential",
    requestedDate: formDate(form.get("requested_date")),
    pricingDueDate: formDate(form.get("pricing_due_date")),
    decisionDueDate: formDate(form.get("decision_due_date")),
    roomId: await own(schema.rooms, project.id, form.get("room_id")),
    costCodeId: await own(schema.costCodes, project.id, form.get("cost_code_id")),
    budgetLineId: await own(schema.budgetLines, project.id, form.get("budget_item_id")),
    scheduleImpactDays: days === null ? null : Math.round(Number(days)),
    scheduleImpactNote: formText(form.get("schedule_impact_note")),
    reason: formText(form.get("reason")),
    scopeDescription: formText(form.get("scope_description")),
    notes: formText(form.get("notes")),
  }).returning({ id: schema.changeOrders.id });
  await audit(project.id, "change_order.created", "change_order", row.id, { changeNo });
  refresh();
}

/** Accepted pricing for a change. Only allowed before approval. */
export async function priceChangeOrder(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const coId = await own(schema.changeOrders, project.id, form.get("id"));
  if (!coId) return;
  const [co] = await db.select().from(schema.changeOrders).where(eq(schema.changeOrders.id, coId)).limit(1);
  if (co.status === "Approved") bounce("/changes", "Reopen an approved change before changing its price.");
  const amount = formNumber(form.get("amount"));
  if (amount === null) bounce("/changes", "Enter the accepted price.");
  await db.update(schema.changeOrders).set({ amount, status: "Priced" }).where(eq(schema.changeOrders.id, coId));
  await audit(project.id, "change_order.priced", "change_order", coId, { amount });
  refresh();
}

/** Approval feeds the budget line: its amount is added to approved changes. */
export async function approveChangeOrder(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const coId = await own(schema.changeOrders, project.id, form.get("id"));
  if (!coId) return;
  const [co] = await db.select().from(schema.changeOrders).where(eq(schema.changeOrders.id, coId)).limit(1);
  if (co.status === "Approved") return;
  if (co.status !== "Priced") bounce("/changes", "Price the change before approving it.");
  const amount = num(co.amount);
  if (co.budgetLineId) {
    const [line] = await db.select().from(schema.budgetLines).where(eq(schema.budgetLines.id, co.budgetLineId)).limit(1);
    await db.update(schema.budgetLines)
      .set({ approvedChanges: String(num(line.approvedChanges) + amount) })
      .where(eq(schema.budgetLines.id, co.budgetLineId));
  }
  await db.update(schema.changeOrders).set({ status: "Approved", appliedAmount: String(amount), approvedAt: new Date() })
    .where(eq(schema.changeOrders.id, coId));
  await audit(project.id, "change_order.approved", "change_order", coId, { amount });
  refresh();
}

/** Undoes an approval, removing exactly the amount that was applied to the budget line. */
async function reverseChangeOrder(coId: string) {
  const db = await getDb();
  const [co] = await db.select().from(schema.changeOrders).where(eq(schema.changeOrders.id, coId)).limit(1);
  if (co.status !== "Approved") return;
  const applied = num(co.appliedAmount);
  if (co.budgetLineId && applied !== 0) {
    const [line] = await db.select().from(schema.budgetLines).where(eq(schema.budgetLines.id, co.budgetLineId)).limit(1);
    await db.update(schema.budgetLines)
      .set({ approvedChanges: String(num(line.approvedChanges) - applied) })
      .where(eq(schema.budgetLines.id, co.budgetLineId));
  }
  await db.update(schema.changeOrders).set({ appliedAmount: "0", approvedAt: null }).where(eq(schema.changeOrders.id, coId));
}

export async function reopenChangeOrder(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const coId = await own(schema.changeOrders, project.id, form.get("id"));
  if (!coId) return;
  await reverseChangeOrder(coId);
  await db.update(schema.changeOrders).set({ status: "Priced" }).where(eq(schema.changeOrders.id, coId));
  await audit(project.id, "change_order.reopened", "change_order", coId);
  refresh();
}

/** Rejected and void changes leave the budget. An approved change is reversed first. */
export async function closeChangeOrder(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const coId = await own(schema.changeOrders, project.id, form.get("id"));
  if (!coId) return;
  const to = formText(form.get("to")) === "Void" ? "Void" : "Rejected";
  await reverseChangeOrder(coId);
  await db.update(schema.changeOrders).set({ status: to }).where(eq(schema.changeOrders.id, coId));
  await audit(project.id, `change_order.${to.toLowerCase()}`, "change_order", coId);
  refresh();
}

// ---------------------------------------------------------------- cost catalog

export async function createCostItem(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const itemCode = formText(form.get("item_code"));
  const name = formText(form.get("name"));
  if (!itemCode || !name) bounce("/cost-catalog", "A catalog item needs a code and a name.");
  await db.insert(schema.costCatalogItems).values({
    projectId: project.id,
    itemCode,
    name,
    costType: formText(form.get("cost_type")) ?? "Material",
    defaultUom: formText(form.get("default_uom")),
    costCodeId: await own(schema.costCodes, project.id, form.get("cost_code_id")),
    manufacturer: formText(form.get("manufacturer")),
    model: formText(form.get("model")),
    sku: formText(form.get("sku")),
    description: formText(form.get("description")),
    notes: formText(form.get("notes")),
  });
  await audit(project.id, "cost_item.created", "cost_catalog_item", null, { itemCode });
  refresh();
}

export async function addPriceObservation(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const itemId = await own(schema.costCatalogItems, project.id, form.get("catalog_item_id"));
  if (!itemId) bounce("/cost-catalog", "Choose a catalog item first.");
  const unit = formNumber(form.get("unit_cost"));
  const effective = formDate(form.get("effective_date"));
  if (unit === null || !effective) bounce("/cost-catalog", "A price needs a unit cost and an effective date.");
  await db.insert(schema.costPriceObservations).values({
    projectId: project.id,
    catalogItemId: itemId,
    unitCost: unit,
    source: formText(form.get("source")) ?? "Manual",
    vendorId: await own(schema.vendors, project.id, form.get("vendor_id")),
    effectiveDate: effective,
    notes: formText(form.get("notes")),
  });
  await audit(project.id, "cost_price.recorded", "cost_catalog_item", itemId);
  refresh();
}

// ---------------------------------------------------------------- assemblies & templates

export async function createAssembly(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const code = formText(form.get("assembly_code"));
  const name = formText(form.get("name"));
  if (!code || !name) bounce("/assemblies", "An assembly needs a code and a name.");
  await db.insert(schema.assemblies).values({
    projectId: project.id, assemblyCode: code, name,
    description: formText(form.get("description")), inputUom: formText(form.get("input_uom")),
  });
  await audit(project.id, "assembly.created", "assembly", null, { code });
  refresh();
}

export async function addAssemblyComponent(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const assemblyId = await own(schema.assemblies, project.id, form.get("assembly_id"));
  const description = formText(form.get("description"));
  if (!assemblyId || !description) bounce("/assemblies", "A component needs an assembly and a description.");
  await db.insert(schema.assemblyComponents).values({
    projectId: project.id,
    assemblyId,
    costType: formText(form.get("cost_type")) ?? "Material",
    description,
    catalogItemId: await own(schema.costCatalogItems, project.id, form.get("catalog_item_id")),
    uom: formText(form.get("uom")),
    quantityPerUnit: formNumber(form.get("quantity_per_unit")),
    wastePercent: formNumber(form.get("waste_percent")),
  });
  await audit(project.id, "assembly.component_added", "assembly", assemblyId);
  refresh();
}

export async function createEstimateTemplate(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const code = formText(form.get("template_code"));
  const name = formText(form.get("name"));
  if (!code || !name) bounce("/assemblies", "A template needs a code and a name.");
  await db.insert(schema.estimateTemplates).values({
    projectId: project.id, templateCode: code, name, description: formText(form.get("description")),
  });
  await audit(project.id, "estimate_template.created", "estimate_template", null, { code });
  refresh();
}

export async function addTemplateLine(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const templateId = await own(schema.estimateTemplates, project.id, form.get("template_id"));
  const description = formText(form.get("description"));
  if (!templateId || !description) bounce("/assemblies", "A template line needs a template and a description.");
  await db.insert(schema.estimateTemplateLines).values({
    projectId: project.id,
    templateId,
    assemblyId: await own(schema.assemblies, project.id, form.get("assembly_id")),
    description,
    uom: formText(form.get("uom")),
  });
  await audit(project.id, "estimate_template.line_added", "estimate_template", templateId);
  refresh();
}
