"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { audit, getRoomDetail, nextRoomCode, storeUpload, UUID_RE } from "@/lib/queries/explore";

const str = (f: FormData, k: string) => (String(f.get(k) ?? "").trim() || null);
const num = (f: FormData, k: string) => {
  const v = str(f, k);
  return v == null || !Number.isFinite(Number(v)) ? null : String(Number(v));
};
const int = (f: FormData, k: string) => {
  const v = num(f, k);
  return v == null ? 0 : Math.trunc(Number(v));
};
const flag = (f: FormData, k: string) => f.get(k) === "on";
const date = (f: FormData, k: string) => str(f, k);
const all = (f: FormData, k: string) => f.getAll(k).map(String).filter((v) => UUID_RE.test(v));

function refresh() {
  revalidatePath("/", "layout");
}

async function ownRoom(db: DB, projectId: string, roomId: string | null) {
  if (!roomId || !UUID_RE.test(roomId)) return null;
  const [r] = await db.select().from(schema.rooms).where(and(eq(schema.rooms.id, roomId), eq(schema.rooms.projectId, projectId))).limit(1);
  return r ?? null;
}

async function ownSheet(db: DB, projectId: string, sheetId: string | null) {
  if (!sheetId || !UUID_RE.test(sheetId)) return null;
  const [s] = await db.select().from(schema.exploreDrawingSheets)
    .where(and(eq(schema.exploreDrawingSheets.id, sheetId), eq(schema.exploreDrawingSheets.projectId, projectId))).limit(1);
  return s ?? null;
}

async function ownDocument(db: DB, projectId: string, docId: string | null) {
  if (!docId || !UUID_RE.test(docId)) return null;
  const [d] = await db.select().from(schema.exploreDocuments)
    .where(and(eq(schema.exploreDocuments.id, docId), eq(schema.exploreDocuments.projectId, projectId))).limit(1);
  return d ?? null;
}

// ---------- levels and taxonomy ----------

export async function saveLevel(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const id = str(form, "id");
  const code = str(form, "code");
  const name = str(form, "name");
  if (!code || !name) return;
  const values = {
    code: code.toUpperCase(), name, sortOrder: int(form, "level_order"),
    grossAreaSqft: num(form, "gross_area_sqft"), planReference: str(form, "plan_reference"),
    notes: str(form, "notes"), active: flag(form, "active"),
  };
  if (id && UUID_RE.test(id)) {
    const [old] = await db.select().from(schema.exploreLevels)
      .where(and(eq(schema.exploreLevels.id, id), eq(schema.exploreLevels.projectId, project.id))).limit(1);
    if (!old) return;
    await db.update(schema.exploreLevels).set(values).where(eq(schema.exploreLevels.id, id));
    if (old.name !== name) {
      // Rooms refer to a level by name, so keep them attached when the level is renamed.
      await db.update(schema.rooms).set({ level: name })
        .where(and(eq(schema.rooms.projectId, project.id), eq(schema.rooms.level, old.name)));
    }
    await audit(db, project.id, "level.updated", "level", id, { name });
  } else {
    const [row] = await db.insert(schema.exploreLevels).values({ projectId: project.id, ...values }).returning();
    await audit(db, project.id, "level.created", "level", row.id, { name });
  }
  refresh();
}

export async function saveRoomType(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const id = str(form, "id");
  const name = str(form, "name");
  if (!name) return;
  const values = { name, locationKind: str(form, "location_kind") ?? "interior", sortOrder: int(form, "sort_order"), requiresArea: flag(form, "requires_area"), active: flag(form, "active") };
  if (id && UUID_RE.test(id)) {
    const [old] = await db.select().from(schema.exploreRoomTypes)
      .where(and(eq(schema.exploreRoomTypes.id, id), eq(schema.exploreRoomTypes.projectId, project.id))).limit(1);
    if (!old) return;
    await db.update(schema.exploreRoomTypes).set(values)
      .where(and(eq(schema.exploreRoomTypes.id, id), eq(schema.exploreRoomTypes.projectId, project.id)));
    if (old.name !== name) {
      // Rooms store the type name, so keep them attached when the type is renamed.
      await db.update(schema.rooms).set({ roomType: name })
        .where(and(eq(schema.rooms.projectId, project.id), eq(schema.rooms.roomType, old.name)));
    }
  } else {
    await db.insert(schema.exploreRoomTypes).values({ projectId: project.id, ...values });
  }
  await audit(db, project.id, id ? "room_type.updated" : "room_type.created", "room_type", id, { name });
  refresh();
}

// ---------- locations (rooms) ----------

async function upsertProfile(db: DB, projectId: string, roomId: string, f: FormData) {
  const parent = str(f, "parent_room_id");
  const values = {
    locationKind: str(f, "location_kind") ?? "interior",
    ceilingHeightFt: num(f, "ceiling_height_ft"),
    sourceReference: str(f, "source_reference"),
    aliases: str(f, "aliases"),
    parentRoomId: parent && parent !== roomId && (await ownRoom(db, projectId, parent)) ? parent : null,
    designIntent: str(f, "design_intent"),
    includeInFinishMatrix: flag(f, "include_in_finish_matrix"),
  };
  const [existing] = await db.select().from(schema.exploreRoomProfiles).where(eq(schema.exploreRoomProfiles.roomId, roomId)).limit(1);
  if (existing) await db.update(schema.exploreRoomProfiles).set(values).where(eq(schema.exploreRoomProfiles.roomId, roomId));
  else await db.insert(schema.exploreRoomProfiles).values({ projectId, roomId, ...values });
}

async function roomFieldsFromForm(db: DB, projectId: string, f: FormData) {
  const levelId = str(f, "floor_id");
  const [level] = levelId && UUID_RE.test(levelId)
    ? await db.select().from(schema.exploreLevels).where(and(eq(schema.exploreLevels.id, levelId), eq(schema.exploreLevels.projectId, projectId))).limit(1)
    : [];
  const typeId = str(f, "room_type_id");
  const [type] = typeId && UUID_RE.test(typeId)
    ? await db.select().from(schema.exploreRoomTypes).where(and(eq(schema.exploreRoomTypes.id, typeId), eq(schema.exploreRoomTypes.projectId, projectId))).limit(1)
    : [];
  return {
    level: level?.name ?? null,
    roomType: type?.name ?? null,
    areaSqft: num(f, "area_sqft"),
    sortOrder: int(f, "sort_order"),
    notes: str(f, "notes"),
    active: flag(f, "active"),
  };
}

export async function addLocation(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const name = str(form, "name");
  if (!name) return;
  const fields = await roomFieldsFromForm(db, project.id, form);
  const code = str(form, "room_number") ?? (await nextRoomCode(project.id, fields.level));
  const [room] = await db.insert(schema.rooms).values({
    projectId: project.id, code, name, level: fields.level, roomType: fields.roomType,
    areaSqft: fields.areaSqft, sortOrder: fields.sortOrder, notes: fields.notes, active: true,
  }).returning();
  await upsertProfile(db, project.id, room.id, form);
  await audit(db, project.id, "location.created", "location", room.id, { code, name });
  refresh();
}

export async function saveLocation(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const roomId = str(form, "id");
  const room = await ownRoom(db, project.id, roomId);
  if (!room || !roomId) return;
  const fields = await roomFieldsFromForm(db, project.id, form);
  const name = str(form, "name") ?? room.name;
  await db.update(schema.rooms).set({
    code: str(form, "room_number") ?? room.code, name, level: fields.level ?? room.level,
    roomType: fields.roomType, areaSqft: fields.areaSqft, sortOrder: fields.sortOrder,
    notes: fields.notes, active: fields.active,
  }).where(eq(schema.rooms.id, roomId));
  await upsertProfile(db, project.id, roomId, form);
  await audit(db, project.id, "location.updated", "location", roomId, { name });
  refresh();
}

/** Ties a room to a drawing sheet (plan, elevation, section or detail). Used from both the room and the sheet. */
export async function linkPlan(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const room = await ownRoom(db, project.id, str(form, "room_id"));
  const sheet = await ownSheet(db, project.id, str(form, "drawing_sheet_id") ?? str(form, "sheet_id"));
  if (!room || !sheet) return;
  await db.insert(schema.exploreRoomPlanLinks).values({
    projectId: project.id, roomId: room.id, sheetId: sheet.id,
    referenceType: str(form, "reference_type") ?? "plan", detailReference: str(form, "detail_reference"), notes: str(form, "notes"),
  });
  await audit(db, project.id, "plan.linked", "location", room.id, { sheet: sheet.sheetNumber });
  refresh();
}

/** Links a document to a room (relationship chosen by the owner). */
export async function linkDocument(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const room = await ownRoom(db, project.id, str(form, "room_id"));
  const doc = await ownDocument(db, project.id, str(form, "document_id"));
  if (!room || !doc) return;
  await db.insert(schema.exploreRoomDocumentLinks).values({
    projectId: project.id, roomId: room.id, documentId: doc.id,
    relationshipType: str(form, "relationship_type") ?? "Linked", notes: str(form, "notes"),
  });
  await audit(db, project.id, "document.linked", "location", room.id, { document: doc.title });
  refresh();
}

// ---------- room handoff ----------

export async function saveHandoffNote(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const room = await ownRoom(db, project.id, str(form, "room_id"));
  if (!room) return;
  const note = str(form, "handoff_note");
  const [existing] = await db.select().from(schema.exploreRoomSignoffs).where(eq(schema.exploreRoomSignoffs.roomId, room.id)).limit(1);
  if (existing) await db.update(schema.exploreRoomSignoffs).set({ handoffNote: note }).where(eq(schema.exploreRoomSignoffs.roomId, room.id));
  else await db.insert(schema.exploreRoomSignoffs).values({ projectId: project.id, roomId: room.id, handoffNote: note });
  await audit(db, project.id, "handoff.note_saved", "room", room.id, {});
  refresh();
}

/** Signs off a room only when every blocker is clear; otherwise it changes nothing. */
export async function signOffRoom(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const room = await ownRoom(db, project.id, str(form, "room_id"));
  if (!room) return;
  const detail = await getRoomDetail(project.id, room.id);
  if (!detail || detail.openBlockers.length > 0) return;
  const [existing] = await db.select().from(schema.exploreRoomSignoffs).where(eq(schema.exploreRoomSignoffs.roomId, room.id)).limit(1);
  const signedOffAt = new Date();
  if (existing) await db.update(schema.exploreRoomSignoffs).set({ signedOffAt }).where(eq(schema.exploreRoomSignoffs.roomId, room.id));
  else await db.insert(schema.exploreRoomSignoffs).values({ projectId: project.id, roomId: room.id, signedOffAt });
  await audit(db, project.id, "handoff.signed_off", "room", room.id, { room: room.name });
  refresh();
}

// ---------- drawings ----------

/** Creates a sheet identity; its first file (if any) becomes the current revision. */
export async function createSheet(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const sheetNumber = str(form, "sheet_number");
  const title = str(form, "title");
  if (!sheetNumber || !title) return;
  const [sheet] = await db.insert(schema.exploreDrawingSheets).values({
    projectId: project.id, sheetNumber, title, discipline: str(form, "discipline"),
    drawingSet: str(form, "drawing_set"), notes: str(form, "notes"),
  }).returning();
  const file = form.get("file") as File | null;
  if (file && file.size > 0) await addRevisionRow(db, project.id, sheet.id, form, file);
  await audit(db, project.id, "drawing.created", "drawing", sheet.id, { sheet: sheetNumber });
  redirect(`/drawings/${sheet.id}`);
}

async function addRevisionRow(db: DB, projectId: string, sheetId: string, f: FormData, file: File) {
  const stored = await storeUpload(projectId, file, "drawings");
  await db.update(schema.exploreDrawingRevisions)
    .set({ isCurrent: false, supersededAt: new Date() })
    .where(and(eq(schema.exploreDrawingRevisions.sheetId, sheetId), eq(schema.exploreDrawingRevisions.isCurrent, true)));
  await db.insert(schema.exploreDrawingRevisions).values({
    projectId, sheetId, revisionLabel: str(f, "revision_label"), revisionDate: date(f, "revision_date"),
    issuePurpose: str(f, "issue_purpose"), approvalStatus: str(f, "approval_status"), notes: str(f, "notes"),
    ...stored, isCurrent: true,
  });
}

/** Uploads a new revision of a sheet. The previous current revision is marked superseded and kept. */
export async function addSheetRevision(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const sheet = await ownSheet(db, project.id, str(form, "sheet_id"));
  const file = form.get("file") as File | null;
  if (!sheet || !file || file.size === 0) return;
  await addRevisionRow(db, project.id, sheet.id, form, file);
  await audit(db, project.id, "drawing.revision_added", "drawing", sheet.id, { sheet: sheet.sheetNumber, revision: str(form, "revision_label") });
  refresh();
}

// ---------- documents ----------

async function addVersionRow(db: DB, projectId: string, docId: string, f: FormData, file: File | null) {
  const stored = file && file.size > 0 ? await storeUpload(projectId, file, "documents") : null;
  const existing = await db.select().from(schema.exploreDocumentVersions)
    .where(and(eq(schema.exploreDocumentVersions.documentId, docId), eq(schema.exploreDocumentVersions.projectId, projectId)));
  const versionNo = existing.reduce((m, v) => Math.max(m, v.versionNo), 0) + 1;
  await db.update(schema.exploreDocumentVersions)
    .set({ isCurrent: false, supersededAt: new Date() })
    .where(and(eq(schema.exploreDocumentVersions.documentId, docId), eq(schema.exploreDocumentVersions.isCurrent, true)));
  await db.insert(schema.exploreDocumentVersions).values({
    projectId, documentId: docId, versionNo,
    revisionLabel: str(f, "revision"), documentDate: date(f, "document_date"),
    issuePurpose: str(f, "issue_purpose"), approvalStatus: str(f, "approval_status"), notes: str(f, "notes"),
    fileName: stored?.fileName ?? null, filePath: stored?.filePath ?? null, mimeType: stored?.mimeType ?? null, fileSize: stored?.fileSize ?? null,
    isCurrent: true,
  });
  return versionNo;
}

/** Creates a document identity plus its first revision, and tags it to rooms. */
export async function createDocument(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const title = str(form, "title");
  if (!title) return;
  const [doc] = await db.insert(schema.exploreDocuments).values({
    projectId: project.id, title, documentNumber: str(form, "document_number"),
    folder: str(form, "category") ?? "OTHER", documentType: str(form, "document_type"),
    discipline: str(form, "discipline"), notes: str(form, "notes"),
  }).returning();
  await addVersionRow(db, project.id, doc.id, form, form.get("file") as File | null);
  await setTaggedRooms(db, project.id, doc.id, all(form, "room_ids"));
  await audit(db, project.id, "document.created", "document", doc.id, { title });
  redirect(`/documents/${doc.id}`);
}

export async function addDocumentRevision(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const doc = await ownDocument(db, project.id, str(form, "document_id"));
  if (!doc) return;
  const versionNo = await addVersionRow(db, project.id, doc.id, form, form.get("file") as File | null);
  await audit(db, project.id, "document.revision_added", "document", doc.id, { version: versionNo });
  refresh();
}

export async function saveDocumentIdentity(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const doc = await ownDocument(db, project.id, str(form, "id"));
  const title = str(form, "title");
  if (!doc || !title) return;
  await db.update(schema.exploreDocuments).set({
    title, documentNumber: str(form, "document_number"), folder: str(form, "category") ?? doc.folder,
    documentType: str(form, "document_type"), discipline: str(form, "discipline"),
    status: str(form, "status") ?? doc.status, notes: str(form, "notes"),
  }).where(eq(schema.exploreDocuments.id, doc.id));
  await audit(db, project.id, "document.updated", "document", doc.id, { title });
  refresh();
}

/** Replaces the rooms a document is tagged to. Other link types on the same document are kept. */
async function setTaggedRooms(db: DB, projectId: string, docId: string, roomIds: string[]) {
  await db.delete(schema.exploreRoomDocumentLinks).where(and(
    eq(schema.exploreRoomDocumentLinks.documentId, docId),
    eq(schema.exploreRoomDocumentLinks.projectId, projectId),
    eq(schema.exploreRoomDocumentLinks.relationshipType, "Tagged"),
  ));
  const rooms = await db.select({ id: schema.rooms.id }).from(schema.rooms).where(eq(schema.rooms.projectId, projectId));
  const valid = new Set(rooms.map((r) => r.id));
  const picked = roomIds.filter((r) => valid.has(r));
  if (picked.length) {
    await db.insert(schema.exploreRoomDocumentLinks).values(picked.map((roomId) => ({ projectId, roomId, documentId: docId, relationshipType: "Tagged" })));
  }
}

export async function saveDocumentRooms(form: FormData) {
  const project = await requireProject();
  const db = await getDb();
  const doc = await ownDocument(db, project.id, str(form, "document_id"));
  if (!doc) return;
  await setTaggedRooms(db, project.id, doc.id, all(form, "room_ids"));
  await audit(db, project.id, "document.tags_saved", "document", doc.id, {});
  refresh();
}

