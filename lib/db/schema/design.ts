import { pgTable, text, boolean, date, integer, numeric, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { id, created, money, projectRef, finishItems, rooms } from "./core";

// Tables owned by the design module. Every table is scoped to a project.
// A "choice" is a core finishItems row; the tables below extend it.

/**
 * Homeowner-facing status of a choice (still_to_choose / comparing / chosen / later / not_needed).
 * Kept separate from the imported finishItems.status. At most one row per choice.
 */
export const designChoiceMeta = pgTable("design_choice_meta", {
  id: id(),
  projectId: projectRef(),
  finishItemId: uuid("finish_item_id").notNull().references(() => finishItems.id, { onDelete: "cascade" }),
  homeStatus: text("home_status").notNull().default("still_to_choose"),
  createdAt: created(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("design_choice_meta_finish_uq").on(t.finishItemId)]);

/** Candidate products / alternatives for a choice. At most one is selected per choice. */
export const designOptions = pgTable("design_options", {
  id: id(),
  projectId: projectRef(),
  finishItemId: uuid("finish_item_id").notNull().references(() => finishItems.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  brand: text("brand"),
  model: text("model"),
  sku: text("sku"),
  vendorName: text("vendor_name"),
  finish: text("finish"),
  color: text("color"),
  productUrl: text("product_url"),
  priceAmount: money("price_amount"),
  priceType: text("price_type").notNull().default("total"), // total | per_unit | quote
  quantity: numeric("quantity", { precision: 14, scale: 3 }),
  unit: text("unit"),
  notes: text("notes"),
  photoPath: text("photo_path"),
  photoAlt: text("photo_alt"),
  isSelected: boolean("is_selected").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
  createdAt: created(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Design questions that need one clear answer, optionally tied to a room or a choice. */
export const designDecisions = pgTable("design_decisions", {
  id: id(),
  projectId: projectRef(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  finishItemId: uuid("finish_item_id").references(() => finishItems.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  context: text("context"),
  responsibleParty: text("responsible_party").notNull().default("us"), // us | designer | architect | together
  dueDate: date("due_date"),
  state: text("state").notNull().default("needs_decision"), // needs_decision | later | decided | no_longer_needed
  answer: text("answer"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  createdAt: created(),
});

/** Room-level sign-off of the design package. A signed room becomes stale when its choices change. */
export const designRoomSignoffs = pgTable("design_room_signoffs", {
  id: id(),
  projectId: projectRef(),
  roomId: uuid("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  handoffNote: text("handoff_note"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  createdAt: created(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [uniqueIndex("design_room_signoffs_room_uq").on(t.roomId)]);

/** Selection boards: a named collection of products or placeholders for a room. */
export const designBoards = pgTable("design_boards", {
  id: id(),
  projectId: projectRef(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  budget: money("budget"),
  createdAt: created(),
});

/** Uploaded file metadata. Bytes live under public/uploads/<projectId>/. */
export const designFiles = pgTable("design_files", {
  id: id(),
  projectId: projectRef(),
  finishItemId: uuid("finish_item_id").references(() => finishItems.id, { onDelete: "cascade" }),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  title: text("title").notNull(),
  fileName: text("file_name").notNull(),
  mimeType: text("mime_type"),
  sizeBytes: integer("size_bytes").default(0),
  storagePath: text("storage_path").notNull(),
  createdAt: created(),
});

export type DesignChoiceMeta = typeof designChoiceMeta.$inferSelect;
export type DesignOption = typeof designOptions.$inferSelect;
export type DesignDecision = typeof designDecisions.$inferSelect;
export type DesignRoomSignoff = typeof designRoomSignoffs.$inferSelect;
export type DesignBoard = typeof designBoards.$inferSelect;
export type DesignFile = typeof designFiles.$inferSelect;
