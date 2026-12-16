import { pgTable, text, integer, boolean, date, timestamp, numeric, uuid, jsonb } from "drizzle-orm/pg-core";
import {
  id, created, money, projectRef,
  vendors, rooms, costCodes, budgetLines, estimates, estimateLines, scheduleTasks, procurementItems,
} from "./core";

// ---- Extensions of core tables (core itself is unchanged) ----------------
/** Vendor directory fields kept beside the core vendor record. */
export const vendorProfiles = pgTable("vendor_profiles", {
  id: id(), projectId: projectRef(),
  vendorId: uuid("vendor_id").notNull().unique().references(() => vendors.id, { onDelete: "cascade" }),
  preferredStatus: text("preferred_status").default("Neutral").notNull(),
  complianceStatus: text("compliance_status").default("Unknown").notNull(),
  paymentTerms: text("payment_terms"), createdAt: created(),
});

/** Estimate header fields (proposal numbers, totals, review state). */
export const estimateDetails = pgTable("estimate_details", {
  id: id(), projectId: projectRef(),
  estimateId: uuid("estimate_id").notNull().unique().references(() => estimates.id, { onDelete: "cascade" }),
  estimateNumber: text("estimate_number"), jobNumber: text("job_number"), issueDate: date("issue_date"),
  validUntil: date("valid_until"), revisionLabel: text("revision_label"), status: text("status"),
  scopeReviewStatus: text("scope_review_status").default("In Review").notNull(),
  subtotal: money("subtotal"), profit: money("profit"), additionalGeneralConditions: money("additional_general_conditions"),
  total: money("total"), notes: text("notes"), createdAt: created(),
});

/** Procurement fields the register needs beyond the core procurement row. */
export const procurementDetails = pgTable("procurement_details", {
  id: id(), projectId: projectRef(),
  procurementItemId: uuid("procurement_item_id").notNull().unique().references(() => procurementItems.id, { onDelete: "cascade" }),
  budgetLineId: uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" }),
  bidPackageId: uuid("bid_package_id"), committedAmount: money("committed_amount"),
  approvedPrice: money("approved_price"), createdAt: created(),
});

/** Links a procurement item to the construction activity it can delay. */
export const procurementTaskLinks = pgTable("procurement_task_links", {
  id: id(), projectId: projectRef(),
  procurementItemId: uuid("procurement_item_id").notNull().references(() => procurementItems.id, { onDelete: "cascade" }),
  scheduleTaskId: uuid("schedule_task_id").notNull().references(() => scheduleTasks.id, { onDelete: "cascade" }),
  relationship: text("relationship").default("Needed before start").notNull(),
  bufferDays: integer("buffer_days").default(0), createdAt: created(),
});

/** Contractor schedule sources registered for reconciliation. */
export const scheduleSources = pgTable("schedule_sources", {
  id: id(), projectId: projectRef(),
  sourceName: text("source_name").notNull(), scheduleDate: date("schedule_date"), revision: text("revision"),
  status: text("status").default("Registered").notNull(), notes: text("notes"), createdAt: created(),
});

// ---- Scope & estimates ---------------------------------------------------
export const scopeChecks = pgTable("scope_checks", {
  id: id(), projectId: projectRef(),
  estimateId: uuid("estimate_id").references(() => estimates.id, { onDelete: "cascade" }),
  category: text("category"), title: text("title").notNull(), description: text("description"),
  costCodeId: uuid("cost_code_id").references(() => costCodes.id, { onDelete: "set null" }),
  status: text("status").default("Not Reviewed").notNull(), priority: text("priority").default("Medium").notNull(),
  responsibility: text("responsibility").default("Tbd").notNull(), notes: text("notes"),
  closedAt: timestamp("closed_at", { withTimezone: true }), createdAt: created(),
});

/** Drywall / measured-item takeoff calculations and their estimate handoffs. */
export const takeoffCalcs = pgTable("takeoff_calcs", {
  id: id(), projectId: projectRef(),
  name: text("name").notNull(), calculation: text("calculation").default("drywall").notNull(),
  measuredSqft: numeric("measured_sqft", { precision: 14, scale: 2 }),
  sheetSize: text("sheet_size").default("4x8"), wallSides: integer("wall_sides").default(1),
  boardLayers: integer("board_layers").default(1), wastePercent: numeric("waste_percent", { precision: 6, scale: 2 }),
  screwsPerSqft: numeric("screws_per_sqft", { precision: 10, scale: 3 }),
  compoundGalPer100: numeric("compound_gal_per_100", { precision: 10, scale: 3 }),
  pricePerSheet: money("price_per_sheet"), pricePerScrew: money("price_per_screw"),
  pricePerGallon: money("price_per_gallon"), laborPerSqft: money("labor_per_sqft"),
  result: jsonb("result").$type<Record<string, number | null>>().default({}),
  estimateId: uuid("estimate_id").references(() => estimates.id, { onDelete: "set null" }),
  handedOffAt: timestamp("handed_off_at", { withTimezone: true }), createdAt: created(),
});

// ---- Site, daily record, field control ----------------------------------
export const dailyLogs = pgTable("daily_logs", {
  id: id(), projectId: projectRef(),
  logDate: date("log_date").notNull(), status: text("status").default("Draft").notNull(),
  weatherCondition: text("weather_condition"), temperatureLowF: numeric("temperature_low_f", { precision: 6, scale: 1 }),
  temperatureHighF: numeric("temperature_high_f", { precision: 6, scale: 1 }),
  precipitationIn: numeric("precipitation_in", { precision: 6, scale: 2 }), windMph: integer("wind_mph"),
  siteConditions: text("site_conditions"), workSummary: text("work_summary"),
  noWorkDay: boolean("no_work_day").default(false).notNull(), noWorkReason: text("no_work_reason"),
  workers: integer("workers").default(0), laborHours: numeric("labor_hours", { precision: 10, scale: 2 }).default("0"),
  createdAt: created(),
});

export const fieldNotes = pgTable("field_notes", {
  id: id(), projectId: projectRef(),
  noteDate: date("note_date").notNull(), noteType: text("note_type").default("General").notNull(),
  floor: text("floor"), roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  title: text("title"), body: text("body"), createdAt: created(),
});

export const siteBlockers = pgTable("site_blockers", {
  id: id(), projectId: projectRef(),
  title: text("title").notNull(), roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  severity: text("severity").default("High").notNull(), description: text("description"),
  status: text("status").default("Open").notNull(),
  clearedAt: timestamp("cleared_at", { withTimezone: true }), createdAt: created(),
});

/** A change raised from the site. Stays pending until the owner decides. */
export const siteChangeRequests = pgTable("site_change_requests", {
  id: id(), projectId: projectRef(),
  title: text("title").notNull(), budgetLineId: uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" }),
  amount: money("amount"), requestedBy: text("requested_by"), reason: text("reason"),
  status: text("status").default("Pending").notNull(), createdAt: created(),
});

export const observations = pgTable("observations", {
  id: id(), projectId: projectRef(),
  observationNo: integer("observation_no"),
  observationType: text("observation_type").default("Quality").notNull(),
  severity: text("severity").default("Normal").notNull(), floor: text("floor"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  scheduleTaskId: uuid("schedule_task_id").references(() => scheduleTasks.id, { onDelete: "set null" }),
  title: text("title").notNull(), description: text("description"),
  responsibleParty: text("responsible_party"), dueDate: date("due_date"),
  status: text("status").default("Open").notNull(), closureNote: text("closure_note"),
  closedAt: timestamp("closed_at", { withTimezone: true }), createdAt: created(),
});

export const inspections = pgTable("inspections", {
  id: id(), projectId: projectRef(),
  inspectionType: text("inspection_type").default("Building").notNull(), title: text("title").notNull(),
  status: text("status").default("Draft").notNull(), floor: text("floor"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  scheduleTaskId: uuid("schedule_task_id").references(() => scheduleTasks.id, { onDelete: "set null" }),
  authority: text("authority"), inspector: text("inspector"), requestedDate: date("requested_date"),
  scheduledDate: date("scheduled_date"), result: text("result").default("Pending").notNull(),
  createdAt: created(),
});

export const punchItems = pgTable("punch_items", {
  id: id(), projectId: projectRef(),
  punchNo: integer("punch_no"), category: text("category").default("Quality").notNull(),
  priority: text("priority").default("Normal").notNull(), floor: text("floor"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  scheduleTaskId: uuid("schedule_task_id").references(() => scheduleTasks.id, { onDelete: "set null" }),
  costCodeId: uuid("cost_code_id").references(() => costCodes.id, { onDelete: "set null" }),
  title: text("title").notNull(), description: text("description"), responsibleParty: text("responsible_party"),
  dueDate: date("due_date"), status: text("status").default("Open").notNull(),
  beforeNote: text("before_note"), afterNote: text("after_note"),
  closedAt: timestamp("closed_at", { withTimezone: true }), createdAt: created(),
});

/** Photo metadata; the bytes live under public/uploads/<projectId>/. */
export const sitePhotos = pgTable("site_photos", {
  id: id(), projectId: projectRef(),
  photoRole: text("photo_role").default("progress").notNull(), floor: text("floor"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  trade: text("trade"), caption: text("caption"),
  takenAt: timestamp("taken_at", { withTimezone: true }), fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(), mimeType: text("mime_type"), sizeBytes: integer("size_bytes"),
  createdAt: created(),
});

// ---- Bids, quotes, RFQs --------------------------------------------------
export const bidPackages = pgTable("bid_packages", {
  id: id(), projectId: projectRef(),
  packageNo: text("package_no").notNull(), title: text("title").notNull(),
  status: text("status").default("Draft").notNull(),
  budgetLineId: uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" }),
  costCodeId: uuid("cost_code_id").references(() => costCodes.id, { onDelete: "set null" }),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  bidDueDate: date("bid_due_date"), targetAwardDate: date("target_award_date"), requiredOnSiteDate: date("required_on_site_date"),
  description: text("description"), awardRecommendation: text("award_recommendation"),
  awardedVendorId: uuid("awarded_vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  notes: text("notes"), createdAt: created(),
});

export const bidInvites = pgTable("bid_invites", {
  id: id(), projectId: projectRef(),
  bidPackageId: uuid("bid_package_id").notNull().references(() => bidPackages.id, { onDelete: "cascade" }),
  vendorId: uuid("vendor_id").notNull().references(() => vendors.id, { onDelete: "cascade" }),
  status: text("status").default("Planned").notNull(), responseDueDate: date("response_due_date"),
  notes: text("notes"), createdAt: created(),
});

export const bidQuotes = pgTable("bid_quotes", {
  id: id(), projectId: projectRef(),
  bidPackageId: uuid("bid_package_id").notNull().references(() => bidPackages.id, { onDelete: "cascade" }),
  vendorId: uuid("vendor_id").notNull().references(() => vendors.id, { onDelete: "cascade" }),
  revision: integer("revision").default(1).notNull(), status: text("status").default("Received").notNull(),
  quoteNumber: text("quote_number"), quoteDate: date("quote_date"), validUntil: date("valid_until"),
  leadTimeDays: integer("lead_time_days"), subtotal: money("subtotal"), taxAmount: money("tax_amount"),
  freightAmount: money("freight_amount"), installationAmount: money("installation_amount"),
  otherAmount: money("other_amount"), depositAmount: money("deposit_amount"), paymentTerms: text("payment_terms"),
  scopeComplete: boolean("scope_complete").default(false).notNull(), recommended: boolean("recommended").default(false).notNull(),
  recommendationReason: text("recommendation_reason"), notes: text("notes"), createdAt: created(),
});

export const bidQuoteLines = pgTable("bid_quote_lines", {
  id: id(), projectId: projectRef(),
  quoteId: uuid("quote_id").notNull().references(() => bidQuotes.id, { onDelete: "cascade" }),
  description: text("description").notNull(), quantity: numeric("quantity", { precision: 14, scale: 3 }),
  unit: text("unit"), amount: money("amount"), createdAt: created(),
});

export const bidScopeNotes = pgTable("bid_scope_notes", {
  id: id(), projectId: projectRef(),
  bidPackageId: uuid("bid_package_id").notNull().references(() => bidPackages.id, { onDelete: "cascade" }),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  noteType: text("note_type").default("Exclusion").notNull(), description: text("description").notNull(),
  impact: text("impact"), status: text("status").default("Open").notNull(), createdAt: created(),
});

export const rfqs = pgTable("rfqs", {
  id: id(), projectId: projectRef(),
  rfqNo: text("rfq_no").notNull(), title: text("title").notNull(), status: text("status").default("Draft").notNull(),
  dueDate: date("due_date"), notes: text("notes"), createdAt: created(),
});
export const rfqItems = pgTable("rfq_items", {
  id: id(), projectId: projectRef(),
  rfqId: uuid("rfq_id").notNull().references(() => rfqs.id, { onDelete: "cascade" }),
  estimateLineId: uuid("estimate_line_id").references(() => estimateLines.id, { onDelete: "set null" }),
  description: text("description").notNull(), quantity: numeric("quantity", { precision: 14, scale: 3 }),
  unit: text("unit"), createdAt: created(),
});
export const rfqRecipients = pgTable("rfq_recipients", {
  id: id(), projectId: projectRef(),
  rfqId: uuid("rfq_id").notNull().references(() => rfqs.id, { onDelete: "cascade" }),
  vendorId: uuid("vendor_id").notNull().references(() => vendors.id, { onDelete: "cascade" }),
  status: text("status").default("Planned").notNull(), respondedAt: timestamp("responded_at", { withTimezone: true }),
  responseAmount: money("response_amount"), notes: text("notes"), createdAt: created(),
});

// ---- Project controls (RFIs, submittals, decisions, correspondence, meetings)
export const rfis = pgTable("rfis", {
  id: id(), projectId: projectRef(),
  rfiNo: text("rfi_no").notNull(), title: text("title").notNull(), question: text("question"),
  responsibleParty: text("responsible_party").default("Tbd").notNull(), status: text("status").default("Draft").notNull(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  budgetLineId: uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" }),
  scheduleTaskId: uuid("schedule_task_id").references(() => scheduleTasks.id, { onDelete: "set null" }),
  dueDate: date("due_date"), costImpactStatus: text("cost_impact_status").default("None").notNull(),
  officialResponse: text("official_response"), answeredAt: timestamp("answered_at", { withTimezone: true }),
  closedAt: timestamp("closed_at", { withTimezone: true }), createdAt: created(),
});

export const submittals = pgTable("submittals", {
  id: id(), projectId: projectRef(),
  submittalNo: text("submittal_no").notNull(), title: text("title").notNull(),
  submittalType: text("submittal_type").default("Shop Drawing").notNull(), status: text("status").default("Draft").notNull(),
  vendorId: uuid("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  architectStatus: text("architect_status").default("Not Required").notNull(),
  designerStatus: text("designer_status").default("Not Required").notNull(),
  ownerStatus: text("owner_status").default("Not Required").notNull(),
  dueDate: date("due_date"), notes: text("notes"), closedAt: timestamp("closed_at", { withTimezone: true }), createdAt: created(),
});

export const meetingSeries = pgTable("meeting_series", {
  id: id(), projectId: projectRef(),
  name: text("name").notNull(), cadenceNote: text("cadence_note"), ownerName: text("owner_name"), createdAt: created(),
});
export const meetings = pgTable("meetings", {
  id: id(), projectId: projectRef(),
  seriesId: uuid("series_id").references(() => meetingSeries.id, { onDelete: "set null" }),
  title: text("title").notNull(), meetingAt: timestamp("meeting_at", { withTimezone: true }),
  location: text("location"), chairName: text("chair_name"), agenda: text("agenda"), minutes: text("minutes"),
  status: text("status").default("Scheduled").notNull(), issuedAt: timestamp("issued_at", { withTimezone: true }),
  createdAt: created(),
});

export const correspondence = pgTable("correspondence", {
  id: id(), projectId: projectRef(),
  correspondenceNo: text("correspondence_no").notNull(),
  correspondenceType: text("correspondence_type").default("Letter").notNull(),
  direction: text("direction").default("Outgoing").notNull(), subject: text("subject").notNull(), body: text("body"),
  senderName: text("sender_name"), dueDate: date("due_date"), responseRequested: boolean("response_requested").default(false).notNull(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  budgetLineId: uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" }),
  scheduleTaskId: uuid("schedule_task_id").references(() => scheduleTasks.id, { onDelete: "set null" }),
  status: text("status").default("Draft").notNull(), issuedAt: timestamp("issued_at", { withTimezone: true }), createdAt: created(),
});

export const projectDecisions = pgTable("project_decisions", {
  id: id(), projectId: projectRef(),
  decisionNo: text("decision_no").notNull(), title: text("title").notNull(), context: text("context"),
  responsibleParty: text("responsible_party").default("Owner").notNull(), dueDate: date("due_date"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  budgetLineId: uuid("budget_line_id").references(() => budgetLines.id, { onDelete: "set null" }),
  scheduleTaskId: uuid("schedule_task_id").references(() => scheduleTasks.id, { onDelete: "set null" }),
  costImpactStatus: text("cost_impact_status").default("None").notNull(),
  status: text("status").default("Open").notNull(), decision: text("decision"),
  decidedAt: timestamp("decided_at", { withTimezone: true }), createdAt: created(),
});

/** Evidence files attached to a workflow record (RFI, submittal, decision). */
export const evidenceFiles = pgTable("evidence_files", {
  id: id(), projectId: projectRef(),
  linkType: text("link_type").notNull(), linkId: text("link_id").notNull(),
  fileName: text("file_name").notNull(), filePath: text("file_path").notNull(),
  mimeType: text("mime_type"), sizeBytes: integer("size_bytes"), caption: text("caption"), createdAt: created(),
});
