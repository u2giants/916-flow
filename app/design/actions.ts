"use server";
import { putFile } from "@/lib/storage";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { HOME_STATUSES, loadRoomSummaries, type HomeStatus } from "@/lib/queries/design";

const text = (form: FormData, k: string) => String(form.get(k) ?? "").trim() || null;
const dec = (form: FormData, k: string) => {
  const v = text(form, k);
  if (v == null) return null;
  const n = Number(v.replace(/[$,]/g, ""));
  return Number.isFinite(n) ? String(n) : null;
};

function refreshDesign() {
  revalidatePath("/", "layout");
}

async function audit(projectId: string, action: string, entity: string, entityId: string, detail: Record<string, unknown> = {}) {
  const db = await getDb();
  await db.insert(schema.auditLog).values({ projectId, actor: "Owner", action, entity, entityId, detail });
}

/** Stores an uploaded file under public/uploads/<projectId>/ and returns its public path. */
async function storeUpload(projectId: string, file: File): Promise<{ publicPath: string; fileName: string; mimeType: string; size: number }> {
  return {
    publicPath: await putFile(projectId, file),
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    size: file.size,
  };
}

async function ownedChoice(projectId: string, choiceId: string) {
  const db = await getDb();
  const [item] = await db.select().from(schema.finishItems)
    .where(and(eq(schema.finishItems.projectId, projectId), eq(schema.finishItems.id, choiceId))).limit(1);
  if (!item) throw new Error("That choice is not in this house.");
  return item;
}

export async function setChoiceStatus(form: FormData) {
  const project = await requireProject();
  const choiceId = String(form.get("choiceId"));
  const status = String(form.get("status")) as HomeStatus;
  if (!HOME_STATUSES.some((s) => s.value === status)) throw new Error("Unknown status.");
  const item = await ownedChoice(project.id, choiceId);
  const db = await getDb();
  await db.insert(schema.designChoiceMeta).values({ projectId: project.id, finishItemId: item.id, homeStatus: status })
    .onConflictDoUpdate({ target: schema.designChoiceMeta.finishItemId, set: { homeStatus: status, updatedAt: new Date() } });
  await audit(project.id, "choice.status", "choice", item.id, { status });
  refreshDesign();
}

export async function addChoice(form: FormData) {
  const project = await requireProject();
  const category = text(form, "category");
  const itemName = text(form, "itemName");
  if (!category || !itemName) throw new Error("A choice needs a name and a category.");
  const roomId = text(form, "roomId");
  const db = await getDb();
  if (roomId) {
    const [room] = await db.select().from(schema.rooms)
      .where(and(eq(schema.rooms.projectId, project.id), eq(schema.rooms.id, roomId))).limit(1);
    if (!room) throw new Error("That room is not in this house.");
  }
  const [row] = await db.insert(schema.finishItems).values({
    projectId: project.id,
    roomId,
    itemName,
    category,
    subcategory: text(form, "subcategory"),
    manufacturer: text(form, "manufacturer"),
    product: text(form, "product"),
    finish: text(form, "finish"),
    color: text(form, "color"),
    unit: text(form, "unit"),
    baseQuantity: dec(form, "baseQuantity"),
    budgetAllowance: dec(form, "budgetAllowance"),
    leadTimeDays: Math.round(Number(dec(form, "leadTimeDays") ?? 0)) || null,
    notes: text(form, "notes"),
    status: "Selection Required",
  }).returning();
  await db.insert(schema.designChoiceMeta).values({ projectId: project.id, finishItemId: row.id, homeStatus: "still_to_choose" });
  await audit(project.id, "choice.create", "choice", row.id, { name: itemName, category });
  refreshDesign();
}

export async function setChoiceBudget(form: FormData) {
  const project = await requireProject();
  const choiceId = String(form.get("choiceId"));
  const item = await ownedChoice(project.id, choiceId);
  const db = await getDb();
  await db.update(schema.finishItems).set({ budgetAllowance: dec(form, "budgetAmount") })
    .where(eq(schema.finishItems.id, item.id));
  await audit(project.id, "choice.budget", "choice", item.id, { amount: dec(form, "budgetAmount") });
  refreshDesign();
}

export async function archiveChoice(form: FormData) {
  const project = await requireProject();
  const item = await ownedChoice(project.id, String(form.get("choiceId")));
  const db = await getDb();
  await db.update(schema.finishItems).set({ active: false }).where(eq(schema.finishItems.id, item.id));
  await audit(project.id, "choice.archive", "choice", item.id, {});
  refreshDesign();
}

export async function addOption(form: FormData) {
  const project = await requireProject();
  const choiceId = String(form.get("choiceId"));
  const item = await ownedChoice(project.id, choiceId);
  const name = text(form, "name");
  if (!name) throw new Error("A product needs a name.");
  const priceType = String(form.get("priceType") ?? "total");
  const db = await getDb();
  let photoPath: string | null = null;
  let photoAlt: string | null = null;
  const image = form.get("image");
  if (image instanceof File && image.size > 0) {
    if (!image.type.startsWith("image/")) throw new Error("Product photo must be an image.");
    if (image.size > 10 * 1024 * 1024) throw new Error("Product photo is larger than 10 MB.");
    photoPath = (await storeUpload(project.id, image)).publicPath;
    photoAlt = text(form, "photoAlt") ?? name;
  }
  await db.insert(schema.designOptions).values({
    projectId: project.id,
    finishItemId: item.id,
    name,
    brand: text(form, "brand"),
    model: text(form, "model"),
    sku: text(form, "sku"),
    vendorName: text(form, "vendorName"),
    finish: text(form, "finish"),
    color: text(form, "color"),
    productUrl: text(form, "productUrl"),
    priceAmount: dec(form, "priceAmount"),
    priceType: ["total", "per_unit", "quote"].includes(priceType) ? priceType : "total",
    quantity: dec(form, "quantity"),
    unit: text(form, "unit"),
    notes: text(form, "notes"),
    photoPath,
    photoAlt,
  });
  await audit(project.id, "choice.option.add", "choice", item.id, { option: name });
  refreshDesign();
}

/** Makes one option the selected product for its choice. Only one option stays selected. */
export async function selectOption(form: FormData) {
  const project = await requireProject();
  const choiceId = String(form.get("choiceId"));
  const optionId = String(form.get("optionId"));
  const item = await ownedChoice(project.id, choiceId);
  const db = await getDb();
  await db.transaction(async (tx) => {
    const [opt] = await tx.select().from(schema.designOptions)
      .where(and(eq(schema.designOptions.projectId, project.id), eq(schema.designOptions.finishItemId, item.id), eq(schema.designOptions.id, optionId)))
      .limit(1);
    if (!opt) throw new Error("That option does not belong to this choice.");
    await tx.update(schema.designOptions).set({ isSelected: false, updatedAt: new Date() })
      .where(eq(schema.designOptions.finishItemId, item.id));
    await tx.update(schema.designOptions).set({ isSelected: true, updatedAt: new Date() })
      .where(eq(schema.designOptions.id, opt.id));
  });
  await audit(project.id, "choice.option.select", "choice", item.id, { optionId });
  refreshDesign();
}

export async function archiveOption(form: FormData) {
  const project = await requireProject();
  const choiceId = String(form.get("choiceId"));
  const optionId = String(form.get("optionId"));
  await ownedChoice(project.id, choiceId);
  const db = await getDb();
  await db.update(schema.designOptions).set({ archived: true, isSelected: false, updatedAt: new Date() })
    .where(and(eq(schema.designOptions.projectId, project.id), eq(schema.designOptions.id, optionId)));
  await audit(project.id, "choice.option.archive", "choice", choiceId, { optionId });
  refreshDesign();
}

export async function addChoiceFile(form: FormData) {
  const project = await requireProject();
  const choiceId = String(form.get("choiceId"));
  const item = await ownedChoice(project.id, choiceId);
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return;
  if (file.size > 25 * 1024 * 1024) throw new Error("File is larger than 25 MB.");
  const stored = await storeUpload(project.id, file);
  const db = await getDb();
  await db.insert(schema.designFiles).values({
    projectId: project.id,
    finishItemId: item.id,
    roomId: item.roomId,
    title: text(form, "title") ?? stored.fileName,
    fileName: stored.fileName,
    mimeType: stored.mimeType,
    sizeBytes: stored.size,
    storagePath: stored.publicPath,
  });
  await audit(project.id, "choice.file.add", "choice", item.id, { file: stored.fileName });
  refreshDesign();
}

export async function addDecision(form: FormData) {
  const project = await requireProject();
  const title = text(form, "title");
  if (!title) throw new Error("A decision needs a question.");
  const db = await getDb();
  const roomId = text(form, "roomId");
  const finishItemId = text(form, "finishItemId");
  if (finishItemId) await ownedChoice(project.id, finishItemId);
  const responsible = String(form.get("responsibleParty") ?? "us");
  const [row] = await db.insert(schema.designDecisions).values({
    projectId: project.id,
    roomId,
    finishItemId,
    title,
    context: text(form, "context"),
    responsibleParty: ["us", "designer", "architect", "together"].includes(responsible) ? responsible : "us",
    dueDate: text(form, "dueDate"),
  }).returning();
  await audit(project.id, "decision.create", "decision", row.id, { title });
  refreshDesign();
}

export async function updateDecision(form: FormData) {
  const project = await requireProject();
  const decisionId = String(form.get("decisionId"));
  const state = String(form.get("state") ?? "needs_decision");
  const answer = text(form, "answer");
  const db = await getDb();
  const [row] = await db.select().from(schema.designDecisions)
    .where(and(eq(schema.designDecisions.projectId, project.id), eq(schema.designDecisions.id, decisionId))).limit(1);
  if (!row) throw new Error("That decision is not in this house.");
  const decided = state === "decided";
  await db.update(schema.designDecisions).set({
    state,
    answer: answer ?? row.answer,
    decidedAt: decided ? new Date() : null,
  }).where(eq(schema.designDecisions.id, row.id));
  await audit(project.id, "decision.update", "decision", row.id, { state });
  refreshDesign();
}

export async function addBoard(form: FormData) {
  const project = await requireProject();
  const name = text(form, "name");
  if (!name) throw new Error("A board needs a name.");
  const db = await getDb();
  const roomId = text(form, "roomId");
  const [row] = await db.insert(schema.designBoards).values({
    projectId: project.id, roomId, name, budget: dec(form, "budget"),
  }).returning();
  await audit(project.id, "board.create", "board", row.id, { name });
  refreshDesign();
}

/** Saves the handoff note; signing requires no open blockers. Signed rooms go stale when choices change. */
export async function saveRoomSignoff(form: FormData) {
  const project = await requireProject();
  const roomId = String(form.get("roomId"));
  const action = String(form.get("action") ?? "save");
  const note = text(form, "handoffNote");
  const db = await getDb();
  const [room] = await db.select().from(schema.rooms)
    .where(and(eq(schema.rooms.projectId, project.id), eq(schema.rooms.id, roomId))).limit(1);
  if (!room) throw new Error("That room is not in this house.");
  if (action === "sign") {
    const summary = (await loadRoomSummaries(project.id)).find((s) => s.room.id === roomId);
    if (!summary) throw new Error("Room not found.");
    if (summary.blockers.length) throw new Error("This room still has open items; it cannot be signed off yet.");
  }
  const signedAt = action === "sign" ? new Date() : action === "reopen" ? null : undefined;
  await db.insert(schema.designRoomSignoffs).values({
    projectId: project.id, roomId, handoffNote: note, signedAt: signedAt ?? null,
  }).onConflictDoUpdate({
    target: schema.designRoomSignoffs.roomId,
    set: {
      handoffNote: note,
      ...(signedAt !== undefined ? { signedAt } : {}),
      updatedAt: new Date(),
    },
  });
  await audit(project.id, `room.${action}`, "room", roomId, { room: room.name });
  refreshDesign();
}
