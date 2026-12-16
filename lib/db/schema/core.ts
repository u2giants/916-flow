import { pgTable, uuid, text, timestamp, numeric, integer, boolean, date, jsonb } from "drizzle-orm/pg-core";

export const id = () => uuid("id").primaryKey().defaultRandom();
export const created = () => timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
export const money = (name: string) => numeric(name, { precision: 14, scale: 2 });
export const projectRef = () => uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" });

/** One row per house / job. Everything else hangs off a project. */
export const projects = pgTable("projects", {
  id: id(),
  name: text("name").notNull(),
  shortName: text("short_name"),
  address: text("address"),
  city: text("city"),
  state: text("state"),
  phase: text("phase").default("Preconstruction"),
  ownerName: text("owner_name"),
  startDate: date("start_date"),
  targetCompletion: date("target_completion"),
  totalBudget: money("total_budget"),
  settings: jsonb("settings").$type<Record<string, unknown>>().default({}),
  createdAt: created(),
});

export const rooms = pgTable("rooms", {
  id: id(), projectId: projectRef(),
  code: text("code"), name: text("name").notNull(),
  level: text("level"), roomType: text("room_type"),
  areaSqft: numeric("area_sqft", { precision: 12, scale: 2 }),
  notes: text("notes"), sortOrder: integer("sort_order").default(0),
  active: boolean("active").default(true).notNull(), createdAt: created(),
});

export const costCodes = pgTable("cost_codes", {
  id: id(), projectId: projectRef(),
  code: text("code").notNull(), name: text("name").notNull(), division: text("division"),
  createdAt: created(),
});

export const vendors = pgTable("vendors", {
  id: id(), projectId: projectRef(),
  name: text("name").notNull(), trade: text("trade"), vendorType: text("vendor_type"),
  contactName: text("contact_name"), email: text("email"), phone: text("phone"),
  address: text("address"), website: text("website"), status: text("status").default("active"),
  insuranceExpires: date("insurance_expires"), notes: text("notes"), createdAt: created(),
});

/** Owner budget lines (import type: budget). */
export const budgetLines = pgTable("budget_lines", {
  id: id(), projectId: projectRef(),
  lineNo: integer("line_no"), description: text("description").notNull(),
  budgetBucket: text("budget_bucket"), costClass: text("cost_class"),
  pricingStatus: text("pricing_status"), responsibility: text("responsibility"),
  originalBudget: money("original_budget"), approvedChanges: money("approved_changes"),
  allowanceAmount: money("allowance_amount"), contingencyAmount: money("contingency_amount"),
  forecastOverride: money("forecast_override"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  costCodeId: uuid("cost_code_id").references(() => costCodes.id, { onDelete: "set null" }),
  notes: text("notes"), excludeFromConstruction: boolean("exclude_from_construction").default(false),
  active: boolean("active").default(true).notNull(), createdAt: created(),
});

/** Contractor estimate revisions and lines (import type: gc_estimate). */
export const estimates = pgTable("estimates", {
  id: id(), projectId: projectRef(),
  name: text("name").notNull(), vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  revision: text("revision"), estimateDate: date("estimate_date"), status: text("status").default("draft"),
  createdAt: created(),
});
export const estimateLines = pgTable("estimate_lines", {
  id: id(), projectId: projectRef(),
  estimateId: uuid("estimate_id").notNull().references(() => estimates.id, { onDelete: "cascade" }),
  lineNo: integer("line_no"), itemName: text("item_name"), description: text("description").notNull(),
  quantity: numeric("quantity", { precision: 14, scale: 3 }), unit: text("unit"), amount: money("amount"),
  costCodeId: uuid("cost_code_id").references(() => costCodes.id, { onDelete: "set null" }),
  responsibility: text("responsibility"), scopeClassification: text("scope_classification"),
  reviewStatus: text("review_status"), hasOwnerExposure: boolean("has_owner_exposure").default(false),
  createdAt: created(),
});

/** Room-level finish/selection items (import type: finish_schedule). */
export const finishItems = pgTable("finish_items", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  itemCode: text("item_code"), itemName: text("item_name"), category: text("category").notNull(),
  subcategory: text("subcategory"), manufacturer: text("manufacturer"), product: text("product"),
  model: text("model"), finish: text("finish"), color: text("color"), size: text("size"), unit: text("unit"),
  baseQuantity: numeric("base_quantity", { precision: 14, scale: 3 }),
  wastePercent: numeric("waste_percent", { precision: 6, scale: 2 }),
  unitCost: money("unit_cost"), tax: money("tax"), freight: money("freight"),
  installationCost: money("installation_cost"), budgetAllowance: money("budget_allowance"),
  productUrl: text("product_url"), imageUrl: text("image_url"), leadTimeDays: integer("lead_time_days"),
  status: text("status"), pricingStatus: text("pricing_status"), approvalStatus: text("approval_status"),
  requiredOnSiteDate: date("required_on_site_date"), notes: text("notes"),
  active: boolean("active").default(true).notNull(), createdAt: created(),
});

/** Ordering / delivery control (import type: procurement). */
export const procurementItems = pgTable("procurement_items", {
  id: id(), projectId: projectRef(),
  finishItemId: uuid("finish_item_id").references(() => finishItems.id, { onDelete: "set null" }),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  itemName: text("item_name").notNull(), roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  status: text("status"), quoteNumber: text("quote_number"), poNumber: text("po_number"),
  quotedAmount: money("quoted_amount"), orderedAmount: money("ordered_amount"), depositAmount: money("deposit_amount"),
  leadTimeDays: integer("lead_time_days"), orderDate: date("order_date"),
  expectedShipDate: date("expected_ship_date"), expectedDeliveryDate: date("expected_delivery_date"),
  requiredOnSiteDate: date("required_on_site_date"), carrier: text("carrier"), trackingNumber: text("tracking_number"),
  deliveryAddress: text("delivery_address"), storageLocation: text("storage_location"),
  inspectionStatus: text("inspection_status"), installReady: boolean("install_ready").default(false),
  notes: text("notes"), createdAt: created(),
});

/** Schedule activities (import type: schedule). */
export const scheduleTasks = pgTable("schedule_tasks", {
  id: id(), projectId: projectRef(),
  taskCode: text("task_code"), name: text("name").notNull(), taskType: text("task_type"), status: text("status"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  startDate: date("start_date"), finishDate: date("finish_date"),
  baselineStartDate: date("baseline_start_date"), baselineFinishDate: date("baseline_finish_date"),
  actualStartDate: date("actual_start_date"), actualFinishDate: date("actual_finish_date"),
  durationDays: integer("duration_days"), percentComplete: numeric("percent_complete", { precision: 5, scale: 2 }),
  critical: boolean("critical").default(false), totalFloatDays: integer("total_float_days"),
  responsibleParty: text("responsible_party"), ownerDecisionRequired: boolean("owner_decision_required").default(false),
  ownerDecisionDeadline: date("owner_decision_deadline"), notes: text("notes"), createdAt: created(),
});
export const scheduleLinks = pgTable("schedule_links", {
  id: id(), projectId: projectRef(),
  predecessorId: uuid("predecessor_id").notNull().references(() => scheduleTasks.id, { onDelete: "cascade" }),
  successorId: uuid("successor_id").notNull().references(() => scheduleTasks.id, { onDelete: "cascade" }),
  linkType: text("link_type").default("FS"), lagDays: integer("lag_days").default(0),
});

/** Every import run, for the Data Bridge history. */
export const importRuns = pgTable("import_runs", {
  id: id(), projectId: projectRef(),
  importType: text("import_type").notNull(), fileName: text("file_name"),
  inserted: integer("inserted").default(0), updated: integer("updated").default(0),
  skipped: integer("skipped").default(0), errors: jsonb("errors").$type<string[]>().default([]),
  createdAt: created(),
});

export const auditLog = pgTable("audit_log", {
  id: id(), projectId: uuid("project_id").references(() => projects.id, { onDelete: "cascade" }),
  actor: text("actor"), action: text("action").notNull(), entity: text("entity"), entityId: text("entity_id"),
  detail: jsonb("detail"), createdAt: created(),
});
