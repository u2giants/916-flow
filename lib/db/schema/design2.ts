import { pgTable, uuid, text, integer, boolean, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { id, created, money, projectRef, rooms, finishItems } from "./core";

// Design module 2: ideas & mood boards, canvas, inbox, library, selections (choices),
// design requests, review requests, room releases and architecture assets.
// Every table carries projectId so one house never sees another house's records.

/**
 * Design 2 choices are the core finishItems rows (the same list as /design/choices).
 * This table only adds what finishItems does not hold: the requirement level.
 * Name, room, category, budget, status and notes live on finishItems. Keyed by finishItemId.
 * The chosen amount is not stored: it comes from the selected option in design_options.
 */
export const design2ChoiceExtras = pgTable("design2_choice_extras", {
  id: id(), projectId: projectRef(),
  finishItemId: uuid("finish_item_id").notNull().references(() => finishItems.id, { onDelete: "cascade" }),
  requirementLevel: text("requirement_level").notNull().default("required"),
  createdAt: created(),
}, (t) => [uniqueIndex("design2_choice_extras_finish_uq").on(t.finishItemId)]);

/** One inspiration board per room. */
export const design2IdeaBoards = pgTable("design2_idea_boards", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  name: text("name").notNull(), status: text("status").notNull().default("gathering"),
  designDirection: text("design_direction"), palette: text("palette"), notes: text("notes"),
  createdAt: created(), updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const design2IdeaItems = pgTable("design2_idea_items", {
  id: id(), projectId: projectRef(),
  boardId: uuid("board_id").notNull().references(() => design2IdeaBoards.id, { onDelete: "cascade" }),
  title: text("title").notNull(), itemType: text("item_type").notNull().default("inspiration"),
  choiceId: uuid("choice_id").references(() => finishItems.id, { onDelete: "set null" }),
  sourceLabel: text("source_label"), priceAmount: money("price_amount"), externalUrl: text("external_url"),
  imagePath: text("image_path"), notes: text("notes"), createdAt: created(),
});

/** Canvas pages belong to a board. Positions are presentation only. */
export const design2CanvasPages = pgTable("design2_canvas_pages", {
  id: id(), projectId: projectRef(),
  boardId: uuid("board_id").notNull().references(() => design2IdeaBoards.id, { onDelete: "cascade" }),
  name: text("name").notNull().default("Page 1"), width: integer("width").notNull().default(1600),
  height: integer("height").notNull().default(1000), background: text("background").notNull().default("#ffffff"),
  sortOrder: integer("sort_order").notNull().default(0), createdAt: created(),
});

export const design2CanvasItems = pgTable("design2_canvas_items", {
  id: id(), projectId: projectRef(),
  pageId: uuid("page_id").notNull().references(() => design2CanvasPages.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // idea | choice | note | swatch
  refId: uuid("ref_id"), text: text("text"), color: text("color"),
  x: integer("x").notNull().default(40), y: integer("y").notNull().default(40),
  w: integer("w").notNull().default(240), h: integer("h").notNull().default(180),
  z: integer("z").notNull().default(0), createdAt: created(),
});

/** Design Inbox: captured items waiting to be reviewed. */
export const design2InboxCaptures = pgTable("design2_inbox_captures", {
  id: id(), projectId: projectRef(),
  title: text("title").notNull(), candidateKind: text("candidate_kind").notNull().default("Product"),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  choiceId: uuid("choice_id").references(() => finishItems.id, { onDelete: "set null" }),
  source: text("source").notNull().default("manual"), platform: text("platform"),
  brand: text("brand"), model: text("model"), sku: text("sku"), vendorName: text("vendor_name"),
  priceAmount: money("price_amount"), currency: text("currency"), productUrl: text("product_url"),
  imagePath: text("image_path"), description: text("description"), notes: text("notes"),
  state: text("state").notNull().default("open"), createdAt: created(),
});

/** Reusable product / finish library entries. */
export const design2LibraryItems = pgTable("design2_library_items", {
  id: id(), projectId: projectRef(),
  name: text("name").notNull(), itemKind: text("item_kind").notNull().default("Product"),
  brand: text("brand"), model: text("model"), sku: text("sku"), finish: text("finish"), color: text("color"),
  vendorName: text("vendor_name"), unit: text("unit"), priceAmount: money("price_amount"), currency: text("currency"),
  productUrl: text("product_url"), imageUrl: text("image_url"), description: text("description"), notes: text("notes"),
  favorite: boolean("favorite").notNull().default(false), archived: boolean("archived").notNull().default(false),
  createdAt: created(),
});

/** Finish & pricing requests (change a finish, add a zone, get a price, clarify scope). */
export const design2DesignRequests = pgTable("design2_design_requests", {
  id: id(), projectId: projectRef(),
  kind: text("kind").notNull(), title: text("title").notNull(),
  roomId: uuid("room_id").references(() => rooms.id, { onDelete: "set null" }),
  choiceId: uuid("choice_id").references(() => finishItems.id, { onDelete: "set null" }),
  currentFinish: text("current_finish"), requestedFinish: text("requested_finish"), zoneLabel: text("zone_label"),
  requestedFrom: text("requested_from").notNull().default("GC"), detail: text("detail"),
  requestBudget: boolean("request_budget").notNull().default(false), pricingBasis: text("pricing_basis"),
  state: text("state").notNull().default("requested"), createdAt: created(),
});

/** Review requests raised from a selection in Project + Client. */
export const design2ReviewRequests = pgTable("design2_review_requests", {
  id: id(), projectId: projectRef(),
  choiceId: uuid("choice_id").notNull().references(() => finishItems.id, { onDelete: "cascade" }),
  notes: text("notes"), state: text("state").notNull().default("pending"), createdAt: created(),
});

/** Issued room release revisions. Each revision is immutable once written. */
export const design2RoomReleases = pgTable("design2_room_releases", {
  id: id(), projectId: projectRef(),
  roomId: uuid("room_id").notNull().references(() => rooms.id, { onDelete: "cascade" }),
  revision: integer("revision").notNull(), fingerprint: text("fingerprint").notNull(),
  summary: text("summary"), createdAt: created(),
});

/** Architecture renders, PDFs and 3D model files. Bytes live under public/uploads/<projectId>/. */
export const design2ArchitectureAssets = pgTable("design2_architecture_assets", {
  id: id(), projectId: projectRef(),
  title: text("title").notNull(), kind: text("kind").notNull().default("other"),
  filePath: text("file_path").notNull(), fileName: text("file_name").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0), createdAt: created(),
});
