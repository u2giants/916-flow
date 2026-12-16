import { pgTable, text, integer, boolean, date, numeric, timestamp, uuid } from "drizzle-orm/pg-core";
import { id, created, money, projectRef, budgetLines, costCodes, rooms, vendors, estimates } from "./core";

// Money module: commitments, change orders, invoices & payments, client billing,
// cost catalog, assemblies and estimate templates. Every table is scoped to a project.
// Budget lines, vendors, rooms and cost codes come from the core tables.

const budgetLineRef = () => uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" });
const vendorRef = () => uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" });
const roomRef = () => uuid("room_id").references(() => rooms.id, { onDelete: "set null" });
const costCodeRef = () => uuid("cost_code_id").references(() => costCodes.id, { onDelete: "set null" });

/** Subcontracts, purchase orders and owner-direct commitments against a budget line. */
export const commitments = pgTable("commitments", {
  id: id(), projectId: projectRef(),
  budgetLineId: budgetLineRef(),
  vendorId: vendorRef(),
  commitmentType: text("commitment_type").notNull().default("Subcontract"), // Gc Contract | Subcontract | Purchase Order | Owner Direct | Professional Service | Other
  status: text("status").notNull().default("Draft"), // Draft | Pending | Approved | Closed | Cancelled
  reference: text("reference"),
  description: text("description"),
  originalAmount: money("original_amount"),
  approvedChangeAmount: money("approved_change_amount"),
  commitmentDate: date("commitment_date"),
  notes: text("notes"),
  createdAt: created(),
});

/**
 * Change orders. Approving one adds its amount to the approved changes of its budget line;
 * reopening it removes exactly the amount that was applied (applied_amount).
 */
export const changeOrders = pgTable("change_orders", {
  id: id(), projectId: projectRef(),
  changeNo: integer("change_no").notNull(),
  title: text("title").notNull(),
  sourceType: text("source_type").notNull().default("Owner Request"),
  requestedBy: text("requested_by"),
  costImpactStatus: text("cost_impact_status").notNull().default("Unknown"), // Unknown | No Cost | Credit | Added Cost | Tbd
  status: text("status").notNull().default("Potential"), // Potential | Priced | Approved | Rejected | Void
  requestedDate: date("requested_date"),
  pricingDueDate: date("pricing_due_date"),
  decisionDueDate: date("decision_due_date"),
  roomId: roomRef(),
  costCodeId: costCodeRef(),
  budgetLineId: budgetLineRef(),
  scheduleImpactDays: integer("schedule_impact_days"),
  scheduleImpactNote: text("schedule_impact_note"),
  reason: text("reason"),
  scopeDescription: text("scope_description"),
  notes: text("notes"),
  amount: money("amount"),
  appliedAmount: money("applied_amount"),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  createdAt: created(),
});

/** Vendor, consultant, GC progress and owner-direct invoices. */
export const invoices = pgTable("invoices", {
  id: id(), projectId: projectRef(),
  invoiceNumber: text("invoice_number"),
  invoiceType: text("invoice_type").notNull().default("Vendor"), // Gc Progress | Vendor | Consultant | Owner Direct | Other
  vendorId: vendorRef(),
  commitmentId: uuid("commitment_id").references(() => commitments.id, { onDelete: "set null" }),
  budgetLineId: budgetLineRef(),
  invoiceDate: date("invoice_date"),
  receivedDate: date("received_date"),
  dueDate: date("due_date"),
  billingPeriodStart: date("billing_period_start"),
  billingPeriodEnd: date("billing_period_end"),
  description: text("description"),
  status: text("status").notNull().default("Received"), // Draft | Received | Approved | Partially Paid | Paid | Void
  approvalStatus: text("approval_status").notNull().default("Pending"), // Pending | Approved | Rejected
  lienWaiverStatus: text("lien_waiver_status").notNull().default("Not Reviewed"),
  amount: money("amount"),                 // gross work billed (used when there are no allocation lines)
  priorPaymentsClaimed: money("prior_payments_claimed"),
  storedMaterials: money("stored_materials"),
  retainageAmount: money("retainage_amount"),
  notes: text("notes"),
  createdAt: created(),
});

/** Allocation of an invoice to budget lines, cost codes and rooms (progress billing). */
export const invoiceLines = pgTable("invoice_lines", {
  id: id(), projectId: projectRef(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  lineNo: integer("line_no"),
  description: text("description"),
  budgetLineId: budgetLineRef(),
  costCodeId: costCodeRef(),
  roomId: roomRef(),
  scheduledValue: money("scheduled_value"),
  priorWork: money("prior_work"),
  currentWork: money("current_work"),
  storedMaterials: money("stored_materials"),
  retainagePercent: numeric("retainage_percent", { precision: 6, scale: 2 }),
  retainageAmount: money("retainage_amount"),
  notes: text("notes"),
  createdAt: created(),
});

/** Owner approval / payment authorization decisions, kept as an audit trail. */
export const invoiceApprovals = pgTable("invoice_approvals", {
  id: id(), projectId: projectRef(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  stage: text("stage").notNull(), // Review | Owner approval | Payment authorization
  decision: text("decision").notNull(), // Approve | Reject
  comments: text("comments"),
  createdAt: created(),
});

export const lienWaivers = pgTable("lien_waivers", {
  id: id(), projectId: projectRef(),
  invoiceId: uuid("invoice_id").references(() => invoices.id, { onDelete: "cascade" }),
  vendorId: vendorRef(),
  waiverType: text("waiver_type").notNull().default("Conditional Progress"),
  status: text("status").notNull().default("Missing"), // Missing | Requested | Received | Verified | Waived | Not Required
  throughDate: date("through_date"),
  amount: money("amount"),
  notes: text("notes"),
  createdAt: created(),
});

/** Actual payments against invoices. Payments are allocated to budget lines by invoice share. */
export const invoicePayments = pgTable("invoice_payments", {
  id: id(), projectId: projectRef(),
  invoiceId: uuid("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  paymentDate: date("payment_date"),
  amount: money("amount").notNull(),
  paymentMethod: text("payment_method"),
  reference: text("reference"),
  status: text("status").notNull().default("Issued"), // Issued | Cleared | Void
  clearedDate: date("cleared_date"),
  notes: text("notes"),
  createdAt: created(),
});

/** Client-facing proposals and pay applications (contracts & client billing). */
export const clientBillings = pgTable("client_billings", {
  id: id(), projectId: projectRef(),
  kind: text("kind").notNull().default("Proposal"), // Proposal | Pay Application
  number: text("number"),
  title: text("title").notNull(),
  state: text("state").notNull().default("Draft"), // Draft | Issued | Approved | Paid | Void
  approverName: text("approver_name"),
  estimateId: uuid("estimate_id").references(() => estimates.id, { onDelete: "set null" }),
  amount: money("amount"),
  receivedAmount: money("received_amount"),
  issuedDate: date("issued_date"),
  dueDate: date("due_date"),
  notes: text("notes"),
  createdAt: created(),
});

/** Reusable cost identity. The displayed price is the latest dated observation. */
export const costCatalogItems = pgTable("cost_catalog_items", {
  id: id(), projectId: projectRef(),
  itemCode: text("item_code").notNull(),
  name: text("name").notNull(),
  costType: text("cost_type").notNull().default("Material"), // Material | Labor | Subcontract | Equipment | Service
  defaultUom: text("default_uom"),
  costCodeId: costCodeRef(),
  manufacturer: text("manufacturer"),
  model: text("model"),
  sku: text("sku"),
  description: text("description"),
  notes: text("notes"),
  createdAt: created(),
});

/** Dated price evidence for a catalog item. Never changes a project estimate by itself. */
export const costPriceObservations = pgTable("cost_price_observations", {
  id: id(), projectId: projectRef(),
  catalogItemId: uuid("catalog_item_id").notNull().references(() => costCatalogItems.id, { onDelete: "cascade" }),
  unitCost: money("unit_cost").notNull(),
  source: text("source").notNull().default("Manual"), // Vendor Quote | Vendor Catalog | Website | Invoice | Estimate | Contract | Manual | Other
  vendorId: vendorRef(),
  effectiveDate: date("effective_date").notNull(),
  notes: text("notes"),
  createdAt: created(),
});

/** Reusable assembly (formula) identity and its components. */
export const assemblies = pgTable("assemblies", {
  id: id(), projectId: projectRef(),
  assemblyCode: text("assembly_code").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  inputUom: text("input_uom"),
  createdAt: created(),
});
export const assemblyComponents = pgTable("assembly_components", {
  id: id(), projectId: projectRef(),
  assemblyId: uuid("assembly_id").notNull().references(() => assemblies.id, { onDelete: "cascade" }),
  costType: text("cost_type").notNull().default("Material"),
  description: text("description").notNull(),
  catalogItemId: uuid("catalog_item_id").references(() => costCatalogItems.id, { onDelete: "set null" }),
  uom: text("uom"),
  quantityPerUnit: numeric("quantity_per_unit", { precision: 14, scale: 3 }),
  wastePercent: numeric("waste_percent", { precision: 6, scale: 2 }),
  sortOrder: integer("sort_order").default(0),
  createdAt: created(),
});

/** Estimate templates create draft estimate structure only. */
export const estimateTemplates = pgTable("estimate_templates", {
  id: id(), projectId: projectRef(),
  templateCode: text("template_code").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  createdAt: created(),
});
export const estimateTemplateLines = pgTable("estimate_template_lines", {
  id: id(), projectId: projectRef(),
  templateId: uuid("template_id").notNull().references(() => estimateTemplates.id, { onDelete: "cascade" }),
  assemblyId: uuid("assembly_id").references(() => assemblies.id, { onDelete: "set null" }),
  description: text("description").notNull(),
  uom: text("uom"),
  sortOrder: integer("sort_order").default(0),
  active: boolean("active").default(true).notNull(),
  createdAt: created(),
});
