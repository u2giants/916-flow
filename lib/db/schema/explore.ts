import { pgTable, uuid, text, integer, boolean, date, numeric, timestamp } from "drizzle-orm/pg-core";
import { id, created, projectRef, rooms } from "./core";

/** Floors / levels as the owner sees them (for example Ground Floor, Upper Floor, Site). Rooms reference a level by name in rooms.level. */
export const exploreLevels = pgTable("explore_levels", {
  id: id(), projectId: projectRef(),
  code: text("code").notNull(), name: text("name").notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  grossAreaSqft: numeric("gross_area_sqft", { precision: 12, scale: 2 }),
  planReference: text("plan_reference"), notes: text("notes"),
  active: boolean("active").default(true).notNull(), createdAt: created(),
});

/** Room-type taxonomy, kept separate from individual room names. rooms.room_type holds the chosen name. */
export const exploreRoomTypes = pgTable("explore_room_types", {
  id: id(), projectId: projectRef(),
  name: text("name").notNull(), locationKind: text("location_kind").default("interior").notNull(),
  requiresArea: boolean("requires_area").default(false).notNull(),
  sortOrder: integer("sort_order").default(0).notNull(),
  active: boolean("active").default(true).notNull(), createdAt: created(),
});

/** Location fields that the core rooms table does not carry. One row per room, created on first edit. */
export const exploreRoomProfiles = pgTable("explore_room_profiles", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").notNull().unique().references(() => rooms.id, { onDelete: "cascade" }),
  locationKind: text("location_kind").default("interior").notNull(),
  ceilingHeightFt: numeric("ceiling_height_ft", { precision: 6, scale: 2 }),
  sourceReference: text("source_reference"), aliases: text("aliases"),
  parentRoomId: uuid("parent_room_id").references(() => rooms.id, { onDelete: "set null" }),
  designIntent: text("design_intent"),
  includeInFinishMatrix: boolean("include_in_finish_matrix").default(false).notNull(),
  createdAt: created(),
});

/** Controlled drawing sheet: one stable identity per sheet number. Its files live in exploreDrawingRevisions. */
export const exploreDrawingSheets = pgTable("explore_drawing_sheets", {
  id: id(), projectId: projectRef(),
  sheetNumber: text("sheet_number").notNull(), title: text("title").notNull(),
  discipline: text("discipline"), drawingSet: text("drawing_set"), notes: text("notes"),
  createdAt: created(),
});

export const exploreDrawingRevisions = pgTable("explore_drawing_revisions", {
  id: id(), projectId: projectRef(),
  sheetId: uuid("sheet_id").notNull().references(() => exploreDrawingSheets.id, { onDelete: "cascade" }),
  revisionLabel: text("revision_label"), revisionDate: date("revision_date"),
  issuePurpose: text("issue_purpose"), approvalStatus: text("approval_status"),
  fileName: text("file_name"), filePath: text("file_path"), mimeType: text("mime_type"), fileSize: integer("file_size"),
  isCurrent: boolean("is_current").default(false).notNull(), supersededAt: timestamp("superseded_at", { withTimezone: true }),
  notes: text("notes"), createdAt: created(),
});

/** Plan / elevation / section references from a room to a drawing sheet. */
export const exploreRoomPlanLinks = pgTable("explore_room_plan_links", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  sheetId: uuid("sheet_id").notNull().references(() => exploreDrawingSheets.id, { onDelete: "cascade" }),
  referenceType: text("reference_type").default("plan").notNull(),
  detailReference: text("detail_reference"), notes: text("notes"), createdAt: created(),
});

/** Controlled document identity (stable number and title across all revisions). */
export const exploreDocuments = pgTable("explore_documents", {
  id: id(), projectId: projectRef(),
  documentNumber: text("document_number"), title: text("title").notNull(),
  folder: text("folder").notNull(), documentType: text("document_type"), discipline: text("discipline"),
  status: text("status").default("Active").notNull(), notes: text("notes"),
  createdAt: created(),
});

export const exploreDocumentVersions = pgTable("explore_document_versions", {
  id: id(), projectId: projectRef(),
  documentId: uuid("document_id").notNull().references(() => exploreDocuments.id, { onDelete: "cascade" }),
  versionNo: integer("version_no").notNull(),
  revisionLabel: text("revision_label"), documentDate: date("document_date"),
  issuePurpose: text("issue_purpose"), approvalStatus: text("approval_status"),
  fileName: text("file_name"), filePath: text("file_path"), mimeType: text("mime_type"), fileSize: integer("file_size"),
  isCurrent: boolean("is_current").default(false).notNull(), supersededAt: timestamp("superseded_at", { withTimezone: true }),
  notes: text("notes"), createdAt: created(),
});

/** Room / location links from a document (tags on a document, and "linked documents" on a location). */
export const exploreRoomDocumentLinks = pgTable("explore_room_document_links", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  documentId: uuid("document_id").notNull().references(() => exploreDocuments.id, { onDelete: "cascade" }),
  relationshipType: text("relationship_type"), notes: text("notes"), createdAt: created(),
});

/** Owner sign-off of a room design package. */
export const exploreRoomSignoffs = pgTable("explore_room_signoffs", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").notNull().unique().references(() => rooms.id, { onDelete: "cascade" }),
  handoffNote: text("handoff_note"), signedOffAt: timestamp("signed_off_at", { withTimezone: true }),
  createdAt: created(),
});
