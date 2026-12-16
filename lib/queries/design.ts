import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";

// ---------- labels (generic wording from the original app) ----------

export const HOME_STATUSES = [
  { value: "still_to_choose", label: "Still to choose" },
  { value: "comparing", label: "Comparing" },
  { value: "chosen", label: "Chosen" },
  { value: "later", label: "Later" },
  { value: "not_needed", label: "Not needed" },
] as const;
export type HomeStatus = (typeof HOME_STATUSES)[number]["value"];

export const homeStatusLabel = (v: string) => HOME_STATUSES.find((s) => s.value === v)?.label ?? "Still to choose";

export const DECISION_STATES = [
  { value: "needs_decision", label: "Needs a decision" },
  { value: "later", label: "Later" },
  { value: "decided", label: "Decided" },
  { value: "no_longer_needed", label: "No longer needed" },
] as const;
export const decisionStateLabel = (v: string) => DECISION_STATES.find((s) => s.value === v)?.label ?? v;

export const RESPONSIBLE = [
  { value: "us", label: "Us" }, { value: "designer", label: "Designer" },
  { value: "architect", label: "Architect" }, { value: "together", label: "Together" },
] as const;

export const PRICE_TYPES = [
  { value: "total", label: "Total" }, { value: "per_unit", label: "Per unit" }, { value: "quote", label: "Quote" },
] as const;

// ---------- money helpers ----------

export function num(v: string | number | null | undefined): number {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** Cost of an option in dollars, or null when the price is only a quote or missing. */
export function optionCost(o: { priceAmount: string | null; priceType: string; quantity: string | null } | null | undefined): number | null {
  if (!o || o.priceAmount == null) return null;
  if (o.priceType === "quote") return null;
  const price = num(o.priceAmount);
  return o.priceType === "per_unit" ? price * (num(o.quantity) || 1) : price;
}

export const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });

// ---------- choices (finish items) ----------

export type OptionRow = typeof schema.designOptions.$inferSelect;

export type ChoiceRow = {
  item: typeof schema.finishItems.$inferSelect;
  room: typeof schema.rooms.$inferSelect | null;
  homeStatus: HomeStatus;
  options: OptionRow[];
  selected: OptionRow | null;
  cost: number | null;
};

/** Every active choice in the house, with its status, options and selected option. */
export async function loadChoices(projectId: string): Promise<ChoiceRow[]> {
  const db = await getDb();
  const items = await db.select({ item: schema.finishItems, room: schema.rooms })
    .from(schema.finishItems)
    .leftJoin(schema.rooms, eq(schema.rooms.id, schema.finishItems.roomId))
    .where(and(eq(schema.finishItems.projectId, projectId), eq(schema.finishItems.active, true)))
    .orderBy(asc(schema.rooms.sortOrder), asc(schema.finishItems.category), asc(schema.finishItems.itemCode));
  const [metas, options] = await Promise.all([
    db.select().from(schema.designChoiceMeta).where(eq(schema.designChoiceMeta.projectId, projectId)),
    db.select().from(schema.designOptions).where(and(eq(schema.designOptions.projectId, projectId), eq(schema.designOptions.archived, false))),
  ]);
  const metaBy = new Map(metas.map((m) => [m.finishItemId, m]));
  const optsBy = new Map<string, OptionRow[]>();
  for (const o of options) {
    const list = optsBy.get(o.finishItemId) ?? [];
    list.push(o);
    optsBy.set(o.finishItemId, list);
  }
  return items.map(({ item, room }) => {
    const list = optsBy.get(item.id) ?? [];
    const selected = list.find((o) => o.isSelected) ?? null;
    return {
      item, room,
      homeStatus: (metaBy.get(item.id)?.homeStatus ?? "still_to_choose") as HomeStatus,
      options: list,
      selected,
      cost: optionCost(selected),
    };
  });
}

/** One choice, or null when it is not in this house. */
export async function getChoice(projectId: string, choiceId: string) {
  const rows = await loadChoices(projectId);
  return rows.find((r) => r.item.id === choiceId) ?? null;
}

export async function getChoiceFiles(projectId: string, choiceId: string) {
  const db = await getDb();
  return db.select().from(schema.designFiles)
    .where(and(eq(schema.designFiles.projectId, projectId), eq(schema.designFiles.finishItemId, choiceId)))
    .orderBy(asc(schema.designFiles.createdAt));
}

export async function getChoiceDecisions(projectId: string, choiceId: string) {
  const db = await getDb();
  return db.select().from(schema.designDecisions)
    .where(and(eq(schema.designDecisions.projectId, projectId), eq(schema.designDecisions.finishItemId, choiceId)))
    .orderBy(asc(schema.designDecisions.createdAt));
}

// ---------- rooms ----------

export async function listRooms(projectId: string) {
  const db = await getDb();
  return db.select().from(schema.rooms)
    .where(and(eq(schema.rooms.projectId, projectId), eq(schema.rooms.active, true)))
    .orderBy(asc(schema.rooms.sortOrder), asc(schema.rooms.code));
}

export async function getRoom(projectId: string, roomId: string) {
  const db = await getDb();
  const [room] = await db.select().from(schema.rooms)
    .where(and(eq(schema.rooms.projectId, projectId), eq(schema.rooms.id, roomId))).limit(1);
  return room ?? null;
}

/** Room-by-room summary used by the Finish Matrix, Review and Budget pages. */
export type RoomSummary = {
  room: typeof schema.rooms.$inferSelect;
  choices: ChoiceRow[];
  chosen: number;
  open: number;
  unpriced: number;
  planned: number;
  spend: number;
  openDecisions: number;
  blockers: string[];
  signedAt: Date | null;
  stale: boolean;
  handoffNote: string;
};

export async function loadRoomSummaries(projectId: string): Promise<RoomSummary[]> {
  const db = await getDb();
  const [rooms, choices, decisions, signoffs] = await Promise.all([
    listRooms(projectId),
    loadChoices(projectId),
    db.select().from(schema.designDecisions).where(eq(schema.designDecisions.projectId, projectId)),
    db.select().from(schema.designRoomSignoffs).where(eq(schema.designRoomSignoffs.projectId, projectId)),
  ]);
  const metas = await db.select().from(schema.designChoiceMeta).where(eq(schema.designChoiceMeta.projectId, projectId));
  const options = await db.select().from(schema.designOptions).where(eq(schema.designOptions.projectId, projectId));
  const latestChange = new Map<string, number>();
  const touch = (roomId: string | null | undefined, t: Date | null | undefined) => {
    if (!roomId || !t) return;
    latestChange.set(roomId, Math.max(latestChange.get(roomId) ?? 0, t.getTime()));
  };
  const roomOfItem = new Map(choices.map((c) => [c.item.id, c.item.roomId]));
  for (const m of metas) touch(roomOfItem.get(m.finishItemId), m.updatedAt);
  for (const o of options) touch(roomOfItem.get(o.finishItemId), o.updatedAt);
  for (const d of decisions) touch(d.roomId, d.decidedAt);

  return rooms.map((room) => {
    const mine = choices.filter((c) => c.item.roomId === room.id);
    const myDecisions = decisions.filter((d) => d.roomId === room.id && d.state === "needs_decision");
    const signoff = signoffs.find((s) => s.roomId === room.id) ?? null;
    const chosen = mine.filter((c) => c.homeStatus === "chosen").length;
    const open = mine.filter((c) => c.homeStatus !== "chosen" && c.homeStatus !== "not_needed").length;
    const unpriced = mine.filter((c) => c.homeStatus === "chosen" && (!c.selected || c.cost == null)).length;
    const blockers: string[] = [];
    if (open) blockers.push(`${open} choice${open === 1 ? "" : "s"} still open`);
    if (myDecisions.length) blockers.push(`${myDecisions.length} open decision${myDecisions.length === 1 ? "" : "s"}`);
    const missingSelection = mine.filter((c) => c.homeStatus === "chosen" && !c.selected).length;
    if (missingSelection) blockers.push(`${missingSelection} chosen without a selected product`);
    const signedAt = signoff?.signedAt ?? null;
    const changed = latestChange.get(room.id) ?? 0;
    return {
      room,
      choices: mine,
      chosen,
      open,
      unpriced,
      planned: mine.reduce((s, c) => s + num(c.item.budgetAllowance), 0),
      spend: mine.reduce((s, c) => s + (c.cost ?? 0), 0),
      openDecisions: myDecisions.length,
      blockers,
      signedAt,
      stale: !!signedAt && changed > signedAt.getTime(),
      handoffNote: signoff?.handoffNote ?? "",
    };
  });
}

// ---------- decisions ----------

export async function listDecisions(projectId: string) {
  const db = await getDb();
  return db.select().from(schema.designDecisions)
    .where(eq(schema.designDecisions.projectId, projectId))
    .orderBy(asc(schema.designDecisions.createdAt));
}

// ---------- boards ----------

export async function listBoards(projectId: string) {
  const db = await getDb();
  return db.select().from(schema.designBoards)
    .where(eq(schema.designBoards.projectId, projectId))
    .orderBy(asc(schema.designBoards.createdAt));
}

// ---------- budget rollup ----------

export async function budgetByCategory(projectId: string) {
  const choices = await loadChoices(projectId);
  const map = new Map<string, { category: string; count: number; unset: number; planned: number; chosenSpend: number; chosenCount: number }>();
  for (const c of choices) {
    const key = c.item.category || "Uncategorized";
    const row = map.get(key) ?? { category: key, count: 0, unset: 0, planned: 0, chosenSpend: 0, chosenCount: 0 };
    row.count++;
    if (c.item.budgetAllowance == null) row.unset++;
    row.planned += num(c.item.budgetAllowance);
    if (c.homeStatus === "chosen" && c.cost != null) { row.chosenSpend += c.cost; row.chosenCount++; }
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => a.category.localeCompare(b.category));
}

/** Selected product rows for exports and the tear sheets. */
export async function selectedProducts(projectId: string) {
  const choices = await loadChoices(projectId);
  return choices.filter((c) => c.selected);
}

