"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { fingerprint, listChoices, listRooms, saveUpload } from "@/lib/queries/design2";

const str = (fd: FormData, k: string) => {
  const v = String(fd.get(k) ?? "").trim();
  return v === "" ? null : v;
};
/** Money: blank stays NULL (unknown), never 0. */
const money = (fd: FormData, k: string) => {
  const v = str(fd, k);
  if (v === null) return null;
  const n = Number(v.replace(/[$,]/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new Error(`${k} must be a positive amount or blank.`);
  return n.toFixed(2);
};
const uuidOrNull = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v && v !== "none" && v !== "all" ? v : null;
};

/** Creates a choice as a core finishItems row plus its design 2 requirement level. */
async function insertChoice(projectId: string, v: { roomId: string | null; name: string; category: string; requirementLevel: string; budgetAllowance: string | null; notes: string | null }) {
  const db = await getDb();
  return db.transaction(async (tx) => {
    const [item] = await tx.insert(schema.finishItems).values({
      projectId, roomId: v.roomId, itemName: v.name, category: v.category,
      budgetAllowance: v.budgetAllowance, notes: v.notes, status: "open",
    }).returning();
    await tx.insert(schema.design2ChoiceExtras).values({ projectId, finishItemId: item.id, requirementLevel: v.requirementLevel });
    return item;
  });
}

async function audit(projectId: string, action: string, entity: string, entityId: string, detail?: unknown) {
  const db = await getDb();
  await db.insert(schema.auditLog).values({ projectId, actor: "Owner", action, entity, entityId, detail: detail ?? null });
}

// ---- Ideas ----
export async function createBoard(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const name = str(fd, "name");
  if (!name) throw new Error("Board name is required.");
  const [b] = await db.insert(schema.design2IdeaBoards).values({
    projectId: project.id, roomId: uuidOrNull(fd, "room_id"), name,
  }).returning();
  await audit(project.id, "create", "idea_board", b.id, { name });
  revalidatePath("/design/ideas");
}

export async function updateBoard(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const boardId = String(fd.get("board_id"));
  const [b] = await db.select().from(schema.design2IdeaBoards)
    .where(and(eq(schema.design2IdeaBoards.id, boardId), eq(schema.design2IdeaBoards.projectId, project.id))).limit(1);
  if (!b) notFound();
  const status = str(fd, "status") ?? b.status;
  await db.update(schema.design2IdeaBoards).set({
    name: str(fd, "name") ?? b.name, status, designDirection: str(fd, "design_direction"),
    palette: str(fd, "palette"), notes: str(fd, "notes"), updatedAt: new Date(),
  }).where(eq(schema.design2IdeaBoards.id, boardId));
  await audit(project.id, "update", "idea_board", boardId, { status });
  revalidatePath(`/design/ideas/${boardId}`);
  revalidatePath("/design/ideas");
}

export async function addIdea(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const boardId = String(fd.get("board_id"));
  const title = str(fd, "title");
  if (!title) throw new Error("Give the idea a title.");
  const [b] = await db.select().from(schema.design2IdeaBoards)
    .where(and(eq(schema.design2IdeaBoards.id, boardId), eq(schema.design2IdeaBoards.projectId, project.id))).limit(1);
  if (!b) notFound();
  const imagePath = await saveUpload(project.id, fd.get("image") as File | null);
  const [item] = await db.insert(schema.design2IdeaItems).values({
    projectId: project.id, boardId, title,
    itemType: str(fd, "item_type") ?? "inspiration",
    choiceId: uuidOrNull(fd, "choice_group_id"),
    sourceLabel: str(fd, "source_label"), priceAmount: money(fd, "price_amount"),
    externalUrl: str(fd, "external_url"), imagePath, notes: str(fd, "notes"),
  }).returning();
  await audit(project.id, "create", "idea_item", item.id, { boardId });
  revalidatePath(`/design/ideas/${boardId}`);
}

// ---- Canvas ----
export async function addCanvasPage(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const boardId = String(fd.get("board_id"));
  const name = str(fd, "name") ?? "Page";
  await db.insert(schema.design2CanvasPages).values({ projectId: project.id, boardId, name });
  revalidatePath(`/design/ideas/${boardId}/canvas`);
}

export async function saveCanvasPage(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const pageId = String(fd.get("page_id"));
  const width = Math.min(Math.max(Number(fd.get("width")) || 1600, 400), 6000);
  const height = Math.min(Math.max(Number(fd.get("height")) || 1000, 400), 6000);
  const background = /^#[0-9a-fA-F]{6}$/.test(String(fd.get("background"))) ? String(fd.get("background")) : "#ffffff";
  const [p] = await db.update(schema.design2CanvasPages).set({ width, height, background })
    .where(and(eq(schema.design2CanvasPages.id, pageId), eq(schema.design2CanvasPages.projectId, project.id))).returning();
  if (!p) notFound();
  revalidatePath(`/design/ideas/${p.boardId}/canvas`);
}

export async function addCanvasItem(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const pageId = String(fd.get("page_id"));
  const kind = String(fd.get("kind"));
  if (!["idea", "choice", "note", "swatch"].includes(kind)) throw new Error("Unknown canvas item.");
  const [page] = await db.select().from(schema.design2CanvasPages)
    .where(and(eq(schema.design2CanvasPages.id, pageId), eq(schema.design2CanvasPages.projectId, project.id))).limit(1);
  if (!page) notFound();
  await db.insert(schema.design2CanvasItems).values({
    projectId: project.id, pageId, kind,
    refId: uuidOrNull(fd, "ref_id"), text: str(fd, "text"), color: str(fd, "color"),
    x: 40 + Math.floor(Math.random() * 200), y: 40 + Math.floor(Math.random() * 200),
  });
  revalidatePath(`/design/ideas/${page.boardId}/canvas`);
}

/** Presentation-only positions. Written when a card is dropped. */
export async function saveCanvasPositions(pageId: string, positions: { id: string; x: number; y: number }[]) {
  const project = await requireProject();
  const db = await getDb();
  for (const p of positions.slice(0, 500)) {
    await db.update(schema.design2CanvasItems)
      .set({ x: Math.round(p.x), y: Math.round(p.y) })
      .where(and(eq(schema.design2CanvasItems.id, p.id), eq(schema.design2CanvasItems.pageId, pageId), eq(schema.design2CanvasItems.projectId, project.id)));
  }
}

export async function deleteCanvasItem(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  await db.delete(schema.design2CanvasItems)
    .where(and(eq(schema.design2CanvasItems.id, String(fd.get("item_id"))), eq(schema.design2CanvasItems.projectId, project.id)));
}

// ---- Inbox ----
function platformOf(url: string | null) {
  if (!url) return null;
  try {
    const h = new URL(url).hostname;
    if (h.includes("pinterest")) return "Pinterest";
    if (h.includes("instagram")) return "Instagram";
    return h.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export async function captureToInbox(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const url = str(fd, "product_url");
  if (!url) throw new Error("Paste a product page address.");
  if (!/^https?:\/\//.test(url)) throw new Error("The address must start with http:// or https://");
  let title = url;
  try { title = new URL(url).hostname.replace(/^www\./, ""); } catch { /* keep url */ }
  await db.insert(schema.design2InboxCaptures).values({
    projectId: project.id, title, source: "url", platform: platformOf(url), productUrl: url, state: "open",
  });
  revalidatePath("/design/inbox");
}

export async function addInboxCapture(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const title = str(fd, "title");
  if (!title) throw new Error("Title is required.");
  const imagePath = await saveUpload(project.id, fd.get("image") as File | null);
  await db.insert(schema.design2InboxCaptures).values({
    projectId: project.id, title, candidateKind: str(fd, "candidate_kind") ?? "Product",
    roomId: uuidOrNull(fd, "room_id"), choiceId: uuidOrNull(fd, "choice_group_id"),
    source: "manual", brand: str(fd, "brand"), model: str(fd, "model"), sku: str(fd, "sku"),
    vendorName: str(fd, "vendor_name"), priceAmount: money(fd, "price_amount"), currency: str(fd, "currency"),
    productUrl: str(fd, "product_url"), platform: platformOf(str(fd, "product_url")), imagePath,
    description: str(fd, "description"), notes: str(fd, "notes"),
  });
  revalidatePath("/design/inbox");
}

export async function importInspiration(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const lines = String(fd.get("urls") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const roomId = uuidOrNull(fd, "room_id");
  let n = 0;
  for (const line of lines) {
    const [maybeTitle, maybeUrl] = line.includes("|") ? line.split("|").map((s) => s.trim()) : [null, line];
    const url = maybeUrl ?? line;
    if (!/^https?:\/\//.test(url)) continue;
    let title = maybeTitle || url;
    if (!maybeTitle) { try { title = new URL(url).hostname; } catch { /* keep */ } }
    await db.insert(schema.design2InboxCaptures).values({
      projectId: project.id, title, source: "import", platform: platformOf(url), productUrl: url, roomId,
    });
    n++;
  }
  if (!n) throw new Error("No valid links found. Each line needs an http or https address.");
  revalidatePath("/design/inbox");
}

export async function setInboxState(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const state = String(fd.get("state"));
  if (!["open", "reviewing", "promoted", "discarded"].includes(state)) throw new Error("Unknown state.");
  await db.update(schema.design2InboxCaptures).set({ state })
    .where(and(eq(schema.design2InboxCaptures.id, String(fd.get("capture_id"))), eq(schema.design2InboxCaptures.projectId, project.id)));
  revalidatePath("/design/inbox");
}

// ---- Library ----
export async function addLibraryItem(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const name = str(fd, "name");
  if (!name) throw new Error("Name is required.");
  await db.insert(schema.design2LibraryItems).values({
    projectId: project.id, name, itemKind: str(fd, "item_kind") ?? "Product", brand: str(fd, "brand"),
    model: str(fd, "model"), sku: str(fd, "sku"), finish: str(fd, "finish"), color: str(fd, "color"),
    vendorName: str(fd, "vendor_name"), unit: str(fd, "unit"), priceAmount: money(fd, "price_amount"),
    currency: str(fd, "currency") ?? "USD", productUrl: str(fd, "product_url"), imageUrl: str(fd, "image_url"),
    description: str(fd, "description"), notes: str(fd, "notes"),
  });
  revalidatePath("/design/library");
}

export async function toggleLibraryFlag(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const id = String(fd.get("item_id"));
  const field = String(fd.get("field"));
  if (field !== "favorite" && field !== "archived") throw new Error("Unknown flag.");
  const [row] = await db.select().from(schema.design2LibraryItems)
    .where(and(eq(schema.design2LibraryItems.id, id), eq(schema.design2LibraryItems.projectId, project.id))).limit(1);
  if (!row) notFound();
  const next = field === "favorite" ? !row.favorite : !row.archived;
  await db.update(schema.design2LibraryItems).set(field === "favorite" ? { favorite: next } : { archived: next })
    .where(eq(schema.design2LibraryItems.id, id));
  revalidatePath("/design/library");
}

/** Copies a library item into a room selection. The library entry itself is unchanged. */
export async function copyLibraryToChoice(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const [item] = await db.select().from(schema.design2LibraryItems)
    .where(and(eq(schema.design2LibraryItems.id, String(fd.get("item_id"))), eq(schema.design2LibraryItems.projectId, project.id))).limit(1);
  if (!item) notFound();
  await insertChoice(project.id, {
    roomId: uuidOrNull(fd, "room_id"), name: item.name, category: item.itemKind || "General",
    requirementLevel: "required", budgetAllowance: item.priceAmount, notes: `Copied from library: ${item.name}`,
  });
  revalidatePath("/design/library");
  revalidatePath("/design/setup/choices");
}

// ---- Selections (Setup) ----
export async function addChoice(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const name = str(fd, "name");
  if (!name) throw new Error("Choice name is required.");
  const c = await insertChoice(project.id, {
    roomId: uuidOrNull(fd, "room_id"), name, category: str(fd, "category_code") ?? "General",
    requirementLevel: str(fd, "requirement_level") ?? "required", budgetAllowance: money(fd, "budget_amount"),
    notes: str(fd, "notes"),
  });
  await audit(project.id, "create", "design_choice", c.id, { name });
  revalidatePath("/design/setup/choices");
  revalidatePath("/design/workflow");
}

export async function setChoiceStatus(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const status = String(fd.get("status"));
  if (!["open", "approved"].includes(status)) throw new Error("Unknown status.");
  await db.update(schema.finishItems).set({ status })
    .where(and(eq(schema.finishItems.id, String(fd.get("choice_id"))), eq(schema.finishItems.projectId, project.id)));
  revalidatePath("/design/setup/choices");
  revalidatePath("/design/handoff");
}

// ---- Requests ----
export async function addRequest(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const title = str(fd, "title");
  if (!title) throw new Error("Describe what you need.");
  const kind = str(fd, "request_kind") ?? "Change an existing finish";
  await db.insert(schema.design2DesignRequests).values({
    projectId: project.id, kind, title, roomId: uuidOrNull(fd, "room_id"), choiceId: uuidOrNull(fd, "choice_group_id"),
    currentFinish: str(fd, "current_finish"), requestedFinish: str(fd, "requested_finish"), zoneLabel: str(fd, "zone_label"),
    requestedFrom: str(fd, "requested_from") ?? "GC", detail: str(fd, "request_detail"),
    requestBudget: fd.get("request_budget") === "on", pricingBasis: str(fd, "pricing_basis"),
  });
  revalidatePath("/design/requests");
}

export async function setRequestState(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const state = String(fd.get("state"));
  const allowed = ["requested", "pricing", "ready_to_review", "approved", "formal_change", "not_approved", "cancelled"];
  if (!allowed.includes(state)) throw new Error("Unknown state.");
  await db.update(schema.design2DesignRequests).set({ state })
    .where(and(eq(schema.design2DesignRequests.id, String(fd.get("request_id"))), eq(schema.design2DesignRequests.projectId, project.id)));
  revalidatePath("/design/requests");
  revalidatePath("/design/handoff");
}

// ---- Workflow ----
export async function requestReview(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const choiceId = String(fd.get("choice_id"));
  const [c] = await db.select().from(schema.finishItems)
    .where(and(eq(schema.finishItems.id, choiceId), eq(schema.finishItems.projectId, project.id))).limit(1);
  if (!c) notFound();
  await db.insert(schema.design2ReviewRequests).values({ projectId: project.id, choiceId, notes: str(fd, "notes") });
  revalidatePath("/design/workflow");
  redirect("/design/workflow");
}

export async function setReviewState(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const state = String(fd.get("state"));
  if (!["pending", "approved", "changes_requested", "declined", "cancelled"].includes(state)) throw new Error("Unknown state.");
  await db.update(schema.design2ReviewRequests).set({ state })
    .where(and(eq(schema.design2ReviewRequests.id, String(fd.get("review_id"))), eq(schema.design2ReviewRequests.projectId, project.id)));
  revalidatePath("/design/workflow");
}

// ---- Handoff / releases ----
/** Issues a new immutable revision for a room. Only allowed when the room has no blockers. */
export async function issueRoomRelease(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const roomId = String(fd.get("room_id"));
  const rooms = await listRooms(project.id);
  const room = rooms.find((r) => r.id === roomId);
  if (!room) notFound();
  const choices = (await listChoices(project.id)).filter((c) => c.roomId === roomId);
  const requests = await db.select().from(schema.design2DesignRequests)
    .where(and(eq(schema.design2DesignRequests.projectId, project.id), eq(schema.design2DesignRequests.roomId, roomId)));
  const required = choices.filter((c) => c.requirementLevel === "required");
  const openRequests = requests.filter((r) => !["approved", "cancelled", "not_approved"].includes(r.state));
  const blockers = required.filter((c) => c.status !== "approved").length + openRequests.length;
  if (blockers > 0) throw new Error("This room still has open blockers, so it cannot be released.");
  const snapshot = {
    choices: choices.map((c) => [c.id, c.name, c.status, c.budgetAmount, c.chosenAmount]),
    requests: requests.map((r) => [r.id, r.state]),
  };
  const fp = fingerprint(snapshot);
  const existing = await db.select().from(schema.design2RoomReleases)
    .where(and(eq(schema.design2RoomReleases.projectId, project.id), eq(schema.design2RoomReleases.roomId, roomId)));
  if (existing.some((e) => e.fingerprint === fp)) throw new Error("This room is unchanged since its last release.");
  const revision = existing.reduce((m, e) => Math.max(m, e.revision), 0) + 1;
  await db.insert(schema.design2RoomReleases).values({
    projectId: project.id, roomId, revision, fingerprint: fp, summary: `${choices.length} choices, ${requests.length} requests`,
  });
  await audit(project.id, "release", "room", roomId, { revision, fingerprint: fp });
  revalidatePath("/design/handoff");
  revalidatePath("/design/releases");
}

// ---- Architecture ----
export async function addArchitectureAsset(fd: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const file = fd.get("file") as File | null;
  if (!file || file.size === 0) throw new Error("Choose a file to upload.");
  const filePath = await saveUpload(project.id, file);
  if (!filePath) throw new Error("Upload failed.");
  await db.insert(schema.design2ArchitectureAssets).values({
    projectId: project.id, title: str(fd, "title") ?? file.name, kind: str(fd, "kind") ?? "other",
    filePath, fileName: file.name, sizeBytes: file.size,
  });
  revalidatePath("/design/architecture");
}

