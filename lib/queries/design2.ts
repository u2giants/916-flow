import "server-only";
import { putFile } from "@/lib/storage";
import { and, asc, desc, eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { getDb, schema } from "@/lib/db/client";
import { optionCost } from "@/lib/queries/design";

export const DESIGN2_UPLOAD_EXT = ["png", "jpg", "jpeg", "webp", "gif", "pdf", "glb", "gltf"];

/** Save an uploaded file (see lib/storage.ts) and return its URL. */
export async function saveUpload(projectId: string, file: File | null): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!DESIGN2_UPLOAD_EXT.includes(ext)) throw new Error(`File type .${ext || "?"} is not allowed.`);
  return putFile(projectId, file, { name: `upload.${ext}` });
}

export function fingerprint(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

export async function listRooms(projectId: string) {
  const db = await getDb();
  return db.select().from(schema.rooms)
    .where(and(eq(schema.rooms.projectId, projectId), eq(schema.rooms.active, true)))
    .orderBy(asc(schema.rooms.sortOrder), asc(schema.rooms.code));
}

export async function getRoomMap(projectId: string) {
  const rows = await listRooms(projectId);
  return new Map(rows.map((r) => [r.id, r]));
}

/** Room label as shown in the original: "CODE · Name". */
export function roomLabel(r: { code: string | null; name: string } | undefined | null) {
  if (!r) return "Whole house / room TBD";
  return r.code ? `${r.code} · ${r.name}` : r.name;
}

// ---- Ideas ----
export async function listBoards(projectId: string, f: { q?: string; stage?: string; sort?: string; level?: string }) {
  const db = await getDb();
  let rows = await db.select().from(schema.design2IdeaBoards)
    .where(eq(schema.design2IdeaBoards.projectId, projectId))
    .orderBy(desc(schema.design2IdeaBoards.updatedAt));
  const roomMap = await getRoomMap(projectId);
  const items = rows.length
    ? await db.select({ boardId: schema.design2IdeaItems.boardId }).from(schema.design2IdeaItems)
        .where(eq(schema.design2IdeaItems.projectId, projectId))
    : [];
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.boardId, (counts.get(i.boardId) ?? 0) + 1);
  const q = (f.q ?? "").trim().toLowerCase();
  rows = rows.filter((b) => {
    const room = roomMap.get(b.roomId ?? "");
    if (f.stage && f.stage !== "all" && b.status !== f.stage) return false;
    if (f.level && f.level !== "all" && room?.level !== f.level) return false;
    if (q && !`${b.name} ${room?.name ?? ""} ${room?.code ?? ""} ${b.designDirection ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  if (f.sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name));
  if (f.sort === "most") rows.sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
  return rows.map((b) => ({ ...b, room: roomMap.get(b.roomId ?? "") ?? null, itemCount: counts.get(b.id) ?? 0 }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getBoard(projectId: string, boardId: string) {
  if (!UUID.test(boardId)) return null;
  const db = await getDb();
  const [b] = await db.select().from(schema.design2IdeaBoards)
    .where(and(eq(schema.design2IdeaBoards.id, boardId), eq(schema.design2IdeaBoards.projectId, projectId))).limit(1);
  if (!b) return null;
  const roomMap = await getRoomMap(projectId);
  return { ...b, room: roomMap.get(b.roomId ?? "") ?? null };
}

export async function listBoardItems(projectId: string, boardId: string, kind?: string, q?: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.design2IdeaItems)
    .where(and(eq(schema.design2IdeaItems.projectId, projectId), eq(schema.design2IdeaItems.boardId, boardId)))
    .orderBy(desc(schema.design2IdeaItems.createdAt));
  const needle = (q ?? "").trim().toLowerCase();
  return rows.filter((r) =>
    (!kind || kind === "all" || r.itemType === kind) &&
    (!needle || `${r.title} ${r.sourceLabel ?? ""} ${r.notes ?? ""}`.toLowerCase().includes(needle)));
}

// ---- Canvas ----
export async function listCanvasPages(projectId: string, boardId: string) {
  const db = await getDb();
  return db.select().from(schema.design2CanvasPages)
    .where(and(eq(schema.design2CanvasPages.projectId, projectId), eq(schema.design2CanvasPages.boardId, boardId)))
    .orderBy(asc(schema.design2CanvasPages.sortOrder), asc(schema.design2CanvasPages.createdAt));
}

export async function listCanvasItems(projectId: string, pageId: string) {
  const db = await getDb();
  return db.select().from(schema.design2CanvasItems)
    .where(and(eq(schema.design2CanvasItems.projectId, projectId), eq(schema.design2CanvasItems.pageId, pageId)))
    .orderBy(asc(schema.design2CanvasItems.z));
}

// ---- Choices: the core finishItems list (same rows as /design/choices) ----
export type Design2Choice = {
  id: string; projectId: string; roomId: string | null; name: string; categoryCode: string;
  requirementLevel: string; budgetAmount: string | null; chosenAmount: string | null;
  status: string; notes: string | null; createdAt: Date; room: typeof schema.rooms.$inferSelect | null;
};

/** Active choices for the house. Requirement level comes from design2_choice_extras (default "required"). */
export async function listChoices(projectId: string): Promise<Design2Choice[]> {
  const db = await getDb();
  const rows = await db.select({ item: schema.finishItems, extra: schema.design2ChoiceExtras })
    .from(schema.finishItems)
    .leftJoin(schema.design2ChoiceExtras, eq(schema.design2ChoiceExtras.finishItemId, schema.finishItems.id))
    .where(and(eq(schema.finishItems.projectId, projectId), eq(schema.finishItems.active, true)))
    .orderBy(asc(schema.finishItems.itemName));
  const selected = await db.select().from(schema.designOptions)
    .where(and(eq(schema.designOptions.projectId, projectId), eq(schema.designOptions.isSelected, true), eq(schema.designOptions.archived, false)));
  const selectedBy = new Map(selected.map((o) => [o.finishItemId, o]));
  const roomMap = await getRoomMap(projectId);
  return rows.map(({ item, extra }) => {
    const cost = optionCost(selectedBy.get(item.id) ?? null);
    return {
      id: item.id, projectId: item.projectId, roomId: item.roomId,
      name: item.itemName ?? item.itemCode ?? "Untitled choice", categoryCode: item.category,
      requirementLevel: extra?.requirementLevel ?? "required", budgetAmount: item.budgetAllowance,
      chosenAmount: cost === null ? null : cost.toFixed(2), status: item.status ?? "open", notes: item.notes, createdAt: item.createdAt,
      room: roomMap.get(item.roomId ?? "") ?? null,
    };
  });
}

// ---- Inbox ----
export async function listInbox(projectId: string, f: { q?: string; state?: string; room?: string }) {
  const db = await getDb();
  const rows = await db.select().from(schema.design2InboxCaptures)
    .where(eq(schema.design2InboxCaptures.projectId, projectId)).orderBy(desc(schema.design2InboxCaptures.createdAt));
  const roomMap = await getRoomMap(projectId);
  const needle = (f.q ?? "").trim().toLowerCase();
  const state = f.state ?? "open";
  return rows
    .filter((r) => {
      if (state === "open" && !["open", "reviewing"].includes(r.state)) return false;
      if (state === "inbox" && r.state !== "open") return false;
      if (!["open", "inbox", "all"].includes(state) && r.state !== state) return false;
      if (f.room === "unclassified" && r.roomId) return false;
      if (f.room && f.room !== "all" && f.room !== "unclassified" && r.roomId !== f.room) return false;
      if (needle && !`${r.title} ${r.brand ?? ""} ${r.model ?? ""} ${roomMap.get(r.roomId ?? "")?.name ?? ""}`.toLowerCase().includes(needle)) return false;
      return true;
    })
    .map((r) => ({ ...r, room: roomMap.get(r.roomId ?? "") ?? null }));
}

// ---- Library ----
export async function listLibrary(projectId: string, f: { q?: string; state?: string; kind?: string; vendor?: string; brand?: string; sort?: string; favorites?: boolean }) {
  const db = await getDb();
  const rows = await db.select().from(schema.design2LibraryItems)
    .where(eq(schema.design2LibraryItems.projectId, projectId)).orderBy(desc(schema.design2LibraryItems.createdAt));
  const needle = (f.q ?? "").trim().toLowerCase();
  let out = rows.filter((r) => {
    if (f.state === "archived" && !r.archived) return false;
    if (f.state !== "all" && f.state !== "archived" && r.archived) return false;
    if (f.kind && f.kind !== "all" && r.itemKind !== f.kind) return false;
    if (f.vendor && f.vendor !== "all" && r.vendorName !== f.vendor) return false;
    if (f.brand && f.brand !== "all" && r.brand !== f.brand) return false;
    if (f.favorites && !r.favorite) return false;
    if (needle && !`${r.name} ${r.brand ?? ""} ${r.model ?? ""} ${r.finish ?? ""}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  if (f.sort === "name") out = [...out].sort((a, b) => a.name.localeCompare(b.name));
  if (f.sort === "price") out = [...out].sort((a, b) => Number(a.priceAmount ?? Infinity) - Number(b.priceAmount ?? Infinity));
  return out;
}

// ---- Requests ----
export async function listRequests(projectId: string, f: { q?: string; kind?: string; state?: string; room?: string }) {
  const db = await getDb();
  const rows = await db.select().from(schema.design2DesignRequests)
    .where(eq(schema.design2DesignRequests.projectId, projectId)).orderBy(desc(schema.design2DesignRequests.createdAt));
  const roomMap = await getRoomMap(projectId);
  const needle = (f.q ?? "").trim().toLowerCase();
  return rows
    .filter((r) => {
      if (f.kind && f.kind !== "all" && r.kind !== f.kind) return false;
      if (f.state && f.state !== "all" && r.state !== f.state) return false;
      if (f.room && f.room !== "all" && r.roomId !== f.room) return false;
      if (needle && !`${r.title} ${r.requestedFinish ?? ""} ${r.zoneLabel ?? ""}`.toLowerCase().includes(needle)) return false;
      return true;
    })
    .map((r) => ({ ...r, room: roomMap.get(r.roomId ?? "") ?? null }));
}

// ---- Review requests (Workflow) ----
export async function listReviews(projectId: string) {
  const db = await getDb();
  const reviews = await db.select().from(schema.design2ReviewRequests)
    .where(eq(schema.design2ReviewRequests.projectId, projectId)).orderBy(desc(schema.design2ReviewRequests.createdAt));
  if (!reviews.length) return [];
  const choices = await listChoices(projectId);
  const byId = new Map(choices.map((c) => [c.id, c]));
  return reviews.map((r) => ({ ...r, choice: byId.get(r.choiceId) ?? null }));
}

// ---- Handoff and release ----
export async function roomHandoffRows(projectId: string) {
  const db = await getDb();
  const rooms = await listRooms(projectId);
  const choices = await listChoices(projectId);
  const requests = await db.select().from(schema.design2DesignRequests).where(eq(schema.design2DesignRequests.projectId, projectId));
  const releases = await db.select().from(schema.design2RoomReleases).where(eq(schema.design2RoomReleases.projectId, projectId));
  return rooms.map((room) => {
    const rc = choices.filter((c) => c.roomId === room.id);
    const rr = requests.filter((r) => r.roomId === room.id);
    const required = rc.filter((c) => c.requirementLevel === "required");
    const requiredDone = required.filter((c) => c.status === "approved").length;
    const openRequests = rr.filter((r) => !["approved", "cancelled", "not_approved"].includes(r.state)).length;
    const blockers = required.length - requiredDone + openRequests;
    const review = rc.length + rr.length;
    const relList = releases.filter((x) => x.roomId === room.id).sort((a, b) => b.revision - a.revision);
    return {
      room, requiredCount: required.length, requiredDone, openRequests, blockers, review,
      currentRelease: relList[0] ?? null, releaseCount: relList.length,
      state: blockers > 0 ? "blocked" : rc.length || rr.length ? "review" : "ready",
    };
  });
}

// ---- Releases ----
export async function listReleases(projectId: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.design2RoomReleases)
    .where(eq(schema.design2RoomReleases.projectId, projectId)).orderBy(desc(schema.design2RoomReleases.createdAt));
  const roomMap = await getRoomMap(projectId);
  return rows.map((r) => ({ ...r, room: roomMap.get(r.roomId) ?? null }));
}

// ---- Architecture ----
export async function listArchitectureAssets(projectId: string) {
  const db = await getDb();
  return db.select().from(schema.design2ArchitectureAssets)
    .where(eq(schema.design2ArchitectureAssets.projectId, projectId)).orderBy(desc(schema.design2ArchitectureAssets.createdAt));
}

// ---- Setup / acceptance ----
export async function acceptanceChecks(projectId: string) {
  const db = await getDb();
  const rooms = await listRooms(projectId);
  const boards = await db.select().from(schema.design2IdeaBoards).where(eq(schema.design2IdeaBoards.projectId, projectId));
  const choices = await listChoices(projectId);
  const requests = await db.select().from(schema.design2DesignRequests).where(eq(schema.design2DesignRequests.projectId, projectId));
  const unknownBudget = choices.filter((c) => c.budgetAmount === null).length;
  const zeroBudget = choices.filter((c) => c.budgetAmount !== null && Number(c.budgetAmount) === 0).length;
  const roomsWithoutBoard = rooms.filter((r) => !boards.some((b) => b.roomId === r.id)).length;
  const unassignedChoices = choices.filter((c) => !c.roomId).length;
  const pricingUnknown = requests.filter((r) => r.requestBudget && !r.pricingBasis).length;
  return [
    { label: "Every active room has one inspiration board", count: roomsWithoutBoard, ok: roomsWithoutBoard === 0 },
    { label: "Every selection is assigned to a room", count: unassignedChoices, ok: unassignedChoices === 0 },
    { label: "Unknown budgets stay blank, never $0", count: unknownBudget, ok: true, note: "Blank budgets are not counted as $0." },
    { label: "Known $0 budgets confirmed as intentional", count: zeroBudget, ok: zeroBudget === 0 },
    { label: "Pricing requests have a pricing basis", count: pricingUnknown, ok: pricingUnknown === 0 },
  ];
}

