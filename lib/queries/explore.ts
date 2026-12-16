import "server-only";
import { putFile } from "@/lib/storage";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema, type DB } from "@/lib/db/client";

// ---------- constants (generic UI vocabulary only; no house data) ----------

export const LOCATION_KINDS = ["interior", "exterior", "circulation", "stair", "utility", "roof", "site", "void", "other"] as const;
export const PLAN_REFERENCE_TYPES = ["plan", "elevation", "section", "detail", "schedule", "other"] as const;
export const ISSUE_PURPOSES = ["Reference", "Review", "Permit", "Bid", "Construction", "Record", "Closeout", "Other"] as const;
export const APPROVAL_STATUSES = ["Not Required", "Pending", "Approved", "Approved As Noted", "Rejected", "Revise Resubmit"] as const;
export const DOCUMENT_STATUSES = ["Active", "On Hold", "Archived"] as const;
export const DOCUMENT_TYPES = ["Drawing", "Specification", "Submittal", "Contract", "Estimate", "Budget", "Permit", "Financial", "Schedule", "Design", "Field", "Closeout", "Report", "Photo", "Other"] as const;
export const DOCUMENT_FOLDERS: { code: string; label: string }[] = [
  { code: "DRAW", label: "Drawings" }, { code: "SPEC", label: "Specifications" },
  { code: "SUBM", label: "Submittals / Shop Drawings" }, { code: "CONT", label: "Contracts / Agreements" },
  { code: "EST", label: "Estimates / Proposals" }, { code: "BUD", label: "Budget Sources" },
  { code: "PERM", label: "Permits / Approvals" }, { code: "FIN", label: "Invoices / Financial" },
  { code: "SCH", label: "Schedules" }, { code: "DSGN", label: "Design / Selections" },
  { code: "FIELD", label: "Field / Site Records" }, { code: "WORK", label: "Workflow Evidence" },
  { code: "CLOSE", label: "Closeout / Warranty" }, { code: "RPT", label: "Reports / Meeting Records" },
  { code: "OTHER", label: "Other" },
];
export const FOLDER_LABEL: Record<string, string> = Object.fromEntries(DOCUMENT_FOLDERS.map((f) => [f.code, f.label]));

/** Starter room-type taxonomy, inserted only when a house has none yet. */
const ROOM_TYPE_SEED: { name: string; kind: string; requiresArea: boolean }[] = [
  { name: "Bedroom", kind: "interior", requiresArea: true },
  { name: "Bathroom / Powder", kind: "interior", requiresArea: true },
  { name: "Kitchen", kind: "interior", requiresArea: true },
  { name: "Dining", kind: "interior", requiresArea: true },
  { name: "Living / Den", kind: "interior", requiresArea: true },
  { name: "Foyer / Entry", kind: "interior", requiresArea: true },
  { name: "Pantry", kind: "interior", requiresArea: true },
  { name: "Closet / Dressing", kind: "interior", requiresArea: true },
  { name: "Laundry", kind: "interior", requiresArea: true },
  { name: "Recreation / Theater / Gym", kind: "interior", requiresArea: true },
  { name: "Office", kind: "interior", requiresArea: true },
  { name: "Specialty Room", kind: "interior", requiresArea: true },
  { name: "Utility / Mechanical", kind: "utility", requiresArea: true },
  { name: "Storage", kind: "utility", requiresArea: true },
  { name: "Hall / Corridor", kind: "circulation", requiresArea: false },
  { name: "Stair / Landing", kind: "stair", requiresArea: false },
  { name: "Roof", kind: "roof", requiresArea: false },
  { name: "Void", kind: "void", requiresArea: false },
  { name: "Exterior / Façade", kind: "exterior", requiresArea: false },
  { name: "Site / Yard", kind: "site", requiresArea: false },
  { name: "Other", kind: "other", requiresArea: false },
];

/** Selection and pricing values treated as resolved (vocabulary from the Data Bridge finish sheet). */
const RESOLVED_SELECTION = ["selected", "approved", "chosen", "ordered", "installed", "final"];
const RESOLVED_PRICING = ["priced", "final", "ordered", "installed"];

export const isResolvedSelection = (s: string | null | undefined) => RESOLVED_SELECTION.includes((s ?? "").trim().toLowerCase());
export const isResolvedPricing = (s: string | null | undefined) => RESOLVED_PRICING.includes((s ?? "").trim().toLowerCase());
const num = (v: string | number | null | undefined) => (v == null || v === "" ? null : Number(v));
const isSite = (kind: string | null | undefined) => kind === "site" || kind === "exterior";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Owner-visible change log entry (actor is always "Owner" in this app). */
export async function audit(db: DB, projectId: string, action: string, entity: string, entityId: string | null, detail?: Record<string, unknown>) {
  await db.insert(schema.auditLog).values({ projectId, actor: "Owner", action, entity, entityId, detail: detail ?? null });
}

// ---------- levels & taxonomy ----------

export function levelCodeFrom(name: string) {
  return name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "LVL";
}

/** Registers any level name found on rooms (for example from a Data Bridge import) so it can be managed. */
export async function syncLevelsFromRooms(projectId: string) {
  const db = await getDb();
  const [rooms, levels] = await Promise.all([
    db.select({ level: schema.rooms.level }).from(schema.rooms).where(eq(schema.rooms.projectId, projectId)),
    db.select().from(schema.exploreLevels).where(eq(schema.exploreLevels.projectId, projectId)),
  ]);
  const known = new Set(levels.map((l) => l.name.trim().toLowerCase()));
  const names = [...new Set(rooms.map((r) => r.level?.trim()).filter((n): n is string => !!n))];
  let order = levels.reduce((m, l) => Math.max(m, l.sortOrder), -1) + 1;
  for (const name of names) {
    if (known.has(name.toLowerCase())) continue;
    known.add(name.toLowerCase());
    await db.insert(schema.exploreLevels).values({ projectId, code: levelCodeFrom(name), name, sortOrder: order++ });
  }
}

export async function listLevels(projectId: string) {
  await syncLevelsFromRooms(projectId);
  const db = await getDb();
  return db.select().from(schema.exploreLevels).where(eq(schema.exploreLevels.projectId, projectId)).orderBy(asc(schema.exploreLevels.sortOrder));
}

export async function listRoomTypes(projectId: string) {
  const db = await getDb();
  let types = await db.select().from(schema.exploreRoomTypes).where(eq(schema.exploreRoomTypes.projectId, projectId)).orderBy(asc(schema.exploreRoomTypes.sortOrder));
  if (types.length === 0) {
    await db.insert(schema.exploreRoomTypes).values(
      ROOM_TYPE_SEED.map((t, i) => ({ projectId, name: t.name, locationKind: t.kind, requiresArea: t.requiresArea, sortOrder: i + 1 })),
    );
    types = await db.select().from(schema.exploreRoomTypes).where(eq(schema.exploreRoomTypes.projectId, projectId)).orderBy(asc(schema.exploreRoomTypes.sortOrder));
  }
  return types;
}

/** Next location code for a level, e.g. CEL-04. Uses the level code, falling back to a code derived from the name. */
export async function nextRoomCode(projectId: string, levelName: string | null) {
  const db = await getDb();
  const level = (await listLevels(projectId)).find((l) => l.name === levelName);
  const prefix = level?.code ?? levelCodeFrom(levelName ?? "");
  const rooms = await db.select({ code: schema.rooms.code }).from(schema.rooms).where(eq(schema.rooms.projectId, projectId));
  const taken = rooms.map((r) => r.code ?? "").filter((c) => c.startsWith(prefix + "-")).map((c) => Number(c.slice(prefix.length + 1))).filter(Number.isFinite);
  const next = taken.length ? Math.max(...taken) + 1 : 1;
  return `${prefix}-${String(next).padStart(2, "0")}`;
}

// ---------- completeness ----------

export type CheckResult = { key: string; label: string; ok: boolean };

/**
 * Location completeness, from the original's footnote: code, taxonomy, source reference,
 * plan linkage, applicable area and design intent. Site / exterior control locations are
 * not expected to have a plan link yet. Only applicable checks are counted.
 */
export function locationChecks(input: {
  code: string | null; roomType: string | null; kind: string; requiresArea: boolean; areaSqft: number | null;
  sourceReference: string | null; planCount: number; designIntent: string | null;
}): CheckResult[] {
  const checks: CheckResult[] = [
    { key: "code", label: "Location code", ok: !!input.code },
    { key: "type", label: "Room type", ok: !!input.roomType },
    { key: "source", label: "Source reference", ok: !!input.sourceReference },
  ];
  if (!isSite(input.kind)) checks.push({ key: "plan", label: "Plan linked", ok: input.planCount > 0 });
  if (input.requiresArea) checks.push({ key: "area", label: "Area", ok: input.areaSqft != null && input.areaSqft > 0 });
  checks.push({ key: "intent", label: "Design intent", ok: !!input.designIntent });
  return checks;
}
export const percentOf = (checks: CheckResult[]) => (checks.length ? Math.round((checks.filter((c) => c.ok).length / checks.length) * 100) : 0);

// ---------- per-project aggregates ----------

type FinishRow = typeof schema.finishItems.$inferSelect;
type BudgetRow = typeof schema.budgetLines.$inferSelect;

/** A budget line counts its original amount, approved changes and allowance (contingency is excluded). */
export const lineBudget = (b: BudgetRow) => (num(b.originalBudget) ?? 0) + (num(b.approvedChanges) ?? 0) + (num(b.allowanceAmount) ?? 0);
/** A finish item has no price yet when it has neither an allowance nor a unit cost. */
export const finishNeedsBudget = (f: FinishRow) => num(f.budgetAllowance) == null && num(f.unitCost) == null;

function groupByRoom<T extends { roomId: string | null }>(rows: T[]) {
  const m = new Map<string, T[]>();
  for (const r of rows) if (r.roomId) m.set(r.roomId, [...(m.get(r.roomId) ?? []), r]);
  return m;
}
function countByRoom<T extends { roomId: string }>(rows: T[]) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.roomId, (m.get(r.roomId) ?? 0) + 1);
  return m;
}

async function loadAggregates(db: DB, projectId: string) {
  const [finishes, budgets, tasks, plans, docs] = await Promise.all([
    db.select().from(schema.finishItems).where(eq(schema.finishItems.projectId, projectId)),
    db.select().from(schema.budgetLines).where(eq(schema.budgetLines.projectId, projectId)),
    db.select().from(schema.scheduleTasks).where(eq(schema.scheduleTasks.projectId, projectId)),
    db.select().from(schema.exploreRoomPlanLinks).where(eq(schema.exploreRoomPlanLinks.projectId, projectId)),
    db.select().from(schema.exploreRoomDocumentLinks).where(eq(schema.exploreRoomDocumentLinks.projectId, projectId)),
  ]);
  return {
    finishes: groupByRoom(finishes),
    budgets: groupByRoom(budgets),
    tasks: groupByRoom(tasks),
    planCounts: countByRoom(plans),
    docCounts: countByRoom(docs),
  };
}

// ---------- locations ----------

export async function getLocationMatrix(projectId: string) {
  const db = await getDb();
  const [rooms, profiles, types, levels, agg] = await Promise.all([
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)),
    db.select().from(schema.exploreRoomProfiles).where(eq(schema.exploreRoomProfiles.projectId, projectId)),
    listRoomTypes(projectId),
    listLevels(projectId),
    loadAggregates(db, projectId),
  ]);
  const profileBy = new Map(profiles.map((p) => [p.roomId, p]));
  const typeBy = new Map(types.map((t) => [t.name.toLowerCase(), t]));
  const levelOrder = new Map(levels.map((l) => [l.name.toLowerCase(), l.sortOrder]));
  const rows = rooms.map((r) => {
    const p = profileBy.get(r.id);
    const kind = p?.locationKind ?? "interior";
    const type = r.roomType ? typeBy.get(r.roomType.toLowerCase()) : undefined;
    const planCount = agg.planCounts.get(r.id) ?? 0;
    const area = num(r.areaSqft);
    const checks = locationChecks({
      code: r.code, roomType: r.roomType, kind, requiresArea: !!type?.requiresArea, areaSqft: area,
      sourceReference: p?.sourceReference ?? null, planCount, designIntent: p?.designIntent ?? null,
    });
    return {
      id: r.id, code: r.code, name: r.name, level: r.level, roomType: r.roomType, kind, active: r.active,
      areaSqft: area, planCount, docCount: agg.docCounts.get(r.id) ?? 0,
      scopeCount: (agg.tasks.get(r.id) ?? []).length,
      budget: (agg.budgets.get(r.id) ?? []).reduce((s, b) => s + lineBudget(b), 0),
      finishCount: (agg.finishes.get(r.id) ?? []).length,
      complete: percentOf(checks), checks,
      sortKey: [levelOrder.get((r.level ?? "").toLowerCase()) ?? 999, r.sortOrder ?? 0, r.code ?? ""] as const,
    };
  });
  rows.sort((a, b) => a.sortKey[0] - b.sortKey[0] || a.sortKey[1] - b.sortKey[1] || a.sortKey[2].localeCompare(b.sortKey[2]));
  return { rows, levels, types };
}

export async function getRoomPlanLinks(projectId: string, roomId: string) {
  const db = await getDb();
  const links = await db.select().from(schema.exploreRoomPlanLinks)
    .where(and(eq(schema.exploreRoomPlanLinks.roomId, roomId), eq(schema.exploreRoomPlanLinks.projectId, projectId)));
  const sheets = await db.select().from(schema.exploreDrawingSheets).where(eq(schema.exploreDrawingSheets.projectId, projectId));
  const by = new Map(sheets.map((s) => [s.id, s]));
  return links.map((l) => ({ ...l, sheet: by.get(l.sheetId) ?? null })).filter((l) => l.sheet);
}

export async function getRoomDocLinks(projectId: string, roomId: string) {
  const db = await getDb();
  const links = await db.select().from(schema.exploreRoomDocumentLinks)
    .where(and(eq(schema.exploreRoomDocumentLinks.roomId, roomId), eq(schema.exploreRoomDocumentLinks.projectId, projectId)));
  const docs = await db.select().from(schema.exploreDocuments).where(eq(schema.exploreDocuments.projectId, projectId));
  const by = new Map(docs.map((d) => [d.id, d]));
  return links.map((l) => ({ ...l, document: by.get(l.documentId) ?? null })).filter((l) => l.document);
}

export async function getLocationRoom(projectId: string, roomId: string) {
  if (!UUID_RE.test(roomId)) return null;
  const db = await getDb();
  const [room] = await db.select().from(schema.rooms).where(and(eq(schema.rooms.id, roomId), eq(schema.rooms.projectId, projectId))).limit(1);
  if (!room) return null;
  const [profile] = await db.select().from(schema.exploreRoomProfiles).where(eq(schema.exploreRoomProfiles.roomId, roomId)).limit(1);
  const types = await listRoomTypes(projectId);
  const levels = await listLevels(projectId);
  const planLinks = await getRoomPlanLinks(projectId, roomId);
  const docLinks = await getRoomDocLinks(projectId, roomId);
  const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId));
  const sheets = await db.select().from(schema.exploreDrawingSheets).where(eq(schema.exploreDrawingSheets.projectId, projectId));
  const documents = await db.select().from(schema.exploreDocuments).where(eq(schema.exploreDocuments.projectId, projectId));
  const type = room.roomType ? types.find((t) => t.name.toLowerCase() === room.roomType!.toLowerCase()) : undefined;
  const kind = profile?.locationKind ?? "interior";
  const checks = locationChecks({
    code: room.code, roomType: room.roomType, kind, requiresArea: !!type?.requiresArea, areaSqft: num(room.areaSqft),
    sourceReference: profile?.sourceReference ?? null, planCount: planLinks.length, designIntent: profile?.designIntent ?? null,
  });
  const finishes = await db.select().from(schema.finishItems)
    .where(and(eq(schema.finishItems.roomId, roomId), eq(schema.finishItems.projectId, projectId)));
  const budgets = await db.select().from(schema.budgetLines)
    .where(and(eq(schema.budgetLines.roomId, roomId), eq(schema.budgetLines.projectId, projectId)));
  const tasks = await db.select().from(schema.scheduleTasks)
    .where(and(eq(schema.scheduleTasks.roomId, roomId), eq(schema.scheduleTasks.projectId, projectId)));
  return {
    room, profile: profile ?? null, types, levels, planLinks, docLinks, rooms, sheets, documents,
    kind, checks, complete: percentOf(checks), finishes, budgets, tasks,
    budgetTotal: budgets.reduce((s, b) => s + lineBudget(b), 0),
  };
}

// ---------- rooms, room detail and handoff ----------

export async function getRoomCards(projectId: string) {
  const db = await getDb();
  const [rooms, levels, agg] = await Promise.all([
    db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)),
    listLevels(projectId),
    loadAggregates(db, projectId),
  ]);
  const levelOrder = new Map(levels.map((l) => [l.name.toLowerCase(), l.sortOrder]));
  const cards = rooms.map((r) => {
    const finishes = agg.finishes.get(r.id) ?? [];
    const budgets = agg.budgets.get(r.id) ?? [];
    return {
      id: r.id, code: r.code, name: r.name, level: r.level,
      total: finishes.length,
      chosen: finishes.filter((f) => isResolvedSelection(f.status)).length,
      knownBudget: budgets.reduce((s, b) => s + lineBudget(b), 0),
      needBudget: finishes.filter(finishNeedsBudget).length,
      sortKey: [levelOrder.get((r.level ?? "").toLowerCase()) ?? 999, r.sortOrder ?? 0, r.code ?? ""] as const,
    };
  });
  cards.sort((a, b) => a.sortKey[0] - b.sortKey[0] || a.sortKey[1] - b.sortKey[1] || a.sortKey[2].localeCompare(b.sortKey[2]));
  return { cards, levels };
}

/**
 * Room design package: the six sign-off blockers (plan, finish coverage, selections,
 * pricing, area, quantities) and three non-blocking review counts.
 */
export async function getRoomDetail(projectId: string, roomId: string) {
  const base = await getLocationRoom(projectId, roomId);
  if (!base) return null;
  const db = await getDb();
  const [signoff] = await db.select().from(schema.exploreRoomSignoffs).where(eq(schema.exploreRoomSignoffs.roomId, roomId)).limit(1);
  const procurementItems = await db.select().from(schema.procurementItems)
    .where(and(eq(schema.procurementItems.roomId, roomId), eq(schema.procurementItems.projectId, projectId)));
  const { room, finishes, budgets, tasks, kind, planLinks, types } = base;
  const type = room.roomType ? types.find((t) => t.name.toLowerCase() === room.roomType!.toLowerCase()) : undefined;

  const unresolvedSelections = finishes.filter((f) => !isResolvedSelection(f.status)).length;
  const unresolvedPricing = finishes.filter((f) => !isResolvedPricing(f.pricingStatus)).length;
  const unverifiedQty = finishes.filter((f) => !((num(f.baseQuantity) ?? 0) > 0)).length;
  const blockers = [
    { key: "plan", label: "Plan linked to this room", ok: planLinks.length > 0, applicable: !isSite(kind), count: 0 },
    { key: "coverage", label: "Finish items recorded", ok: finishes.length > 0, applicable: true, count: 0 },
    { key: "selections", label: "Selections resolved", ok: unresolvedSelections === 0, applicable: true, count: unresolvedSelections },
    { key: "pricing", label: "Pricing resolved", ok: unresolvedPricing === 0, applicable: true, count: unresolvedPricing },
    { key: "area", label: "Area recorded", ok: (num(room.areaSqft) ?? 0) > 0, applicable: !!type?.requiresArea, count: 0 },
    { key: "quantities", label: "Quantities verified", ok: unverifiedQty === 0, applicable: true, count: unverifiedQty },
  ].filter((b) => b.applicable);
  const reviews = [
    { label: "Resolved selections missing a price, photo or source link", count: finishes.filter((f) => isResolvedSelection(f.status) && (num(f.unitCost) == null || (!f.imageUrl && !f.productUrl))).length },
    { label: "Purchase items not yet install ready", count: procurementItems.filter((p) => !p.installReady).length },
    { label: "Schedule tasks without a start or finish date", count: tasks.filter((t) => !t.startDate || !t.finishDate).length },
  ];
  return {
    ...base, finishItems: finishes, budgetLines: budgets, scheduleTasks: tasks,
    signoff: signoff ?? null, procurementItems, blockers,
    openBlockers: blockers.filter((b) => !b.ok), reviews,
    chosen: finishes.length - unresolvedSelections,
    knownBudget: budgets.reduce((s, b) => s + lineBudget(b), 0),
    needBudget: finishes.filter(finishNeedsBudget).length,
  };
}

// ---------- drawings ----------

export async function listSheets(projectId: string, f: { q?: string; discipline?: string; availability?: string }) {
  const db = await getDb();
  const [sheets, revs, plans] = await Promise.all([
    db.select().from(schema.exploreDrawingSheets).where(eq(schema.exploreDrawingSheets.projectId, projectId)).orderBy(asc(schema.exploreDrawingSheets.sheetNumber)),
    db.select().from(schema.exploreDrawingRevisions).where(eq(schema.exploreDrawingRevisions.projectId, projectId)),
    db.select().from(schema.exploreRoomPlanLinks).where(eq(schema.exploreRoomPlanLinks.projectId, projectId)),
  ]);
  const q = (f.q ?? "").trim().toLowerCase();
  const rows = sheets.map((s) => {
    const current = revs.find((r) => r.sheetId === s.id && r.isCurrent) ?? null;
    return { ...s, current, revisionCount: revs.filter((r) => r.sheetId === s.id).length, roomCount: plans.filter((p) => p.sheetId === s.id).length };
  }).filter((s) => {
    if (f.discipline && s.discipline !== f.discipline) return false;
    if (f.availability === "viewer" && !s.current?.filePath) return false;
    if (f.availability === "metadata" && s.current?.filePath) return false;
    if (q && !`${s.sheetNumber} ${s.title} ${s.discipline ?? ""} ${s.drawingSet ?? ""} ${s.current?.revisionLabel ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const disciplines = [...new Set(sheets.map((s) => s.discipline).filter((d): d is string => !!d))].sort();
  return { rows, disciplines, total: sheets.length };
}

export async function getSheetDetail(projectId: string, sheetId: string) {
  if (!UUID_RE.test(sheetId)) return null;
  const db = await getDb();
  const [sheet] = await db.select().from(schema.exploreDrawingSheets)
    .where(and(eq(schema.exploreDrawingSheets.id, sheetId), eq(schema.exploreDrawingSheets.projectId, projectId))).limit(1);
  if (!sheet) return null;
  const revisions = await db.select().from(schema.exploreDrawingRevisions)
    .where(and(eq(schema.exploreDrawingRevisions.sheetId, sheetId), eq(schema.exploreDrawingRevisions.projectId, projectId)));
  revisions.sort((a, b) => +b.createdAt - +a.createdAt);
  const links = await db.select().from(schema.exploreRoomPlanLinks)
    .where(and(eq(schema.exploreRoomPlanLinks.sheetId, sheetId), eq(schema.exploreRoomPlanLinks.projectId, projectId)));
  const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)).orderBy(asc(schema.rooms.code));
  const by = new Map(rooms.map((r) => [r.id, r]));
  return {
    sheet, revisions, current: revisions.find((r) => r.isCurrent) ?? null,
    roomLinks: links.map((l) => ({ ...l, room: by.get(l.roomId) ?? null })).filter((l) => l.room),
    rooms,
  };
}

// ---------- documents ----------

export async function listDocuments(projectId: string, f: { q?: string; category?: string; type?: string; purpose?: string; approval?: string; state?: string }) {
  const db = await getDb();
  const [docs, versions] = await Promise.all([
    db.select().from(schema.exploreDocuments).where(eq(schema.exploreDocuments.projectId, projectId)).orderBy(asc(schema.exploreDocuments.title)),
    db.select().from(schema.exploreDocumentVersions).where(eq(schema.exploreDocumentVersions.projectId, projectId)),
  ]);
  const q = (f.q ?? "").trim().toLowerCase();
  const rows = docs.map((d) => {
    const current = versions.find((v) => v.documentId === d.id && v.isCurrent) ?? null;
    return { ...d, current, versionCount: versions.filter((v) => v.documentId === d.id).length };
  }).filter((d) => {
    if (f.category && d.folder !== f.category) return false;
    if (f.type && d.documentType !== f.type) return false;
    if (f.purpose && d.current?.issuePurpose !== f.purpose) return false;
    if (f.approval && d.current?.approvalStatus !== f.approval) return false;
    if (f.state === "attention" && !["Pending", "Rejected", "Revise Resubmit"].includes(d.current?.approvalStatus ?? "")) return false;
    if (f.state === "missing" && d.current?.filePath) return false;
    if (q && !`${d.documentNumber ?? ""} ${d.title} ${d.discipline ?? ""} ${d.current?.revisionLabel ?? ""}`.toLowerCase().includes(q)) return false;
    return true;
  });
  return { rows, total: docs.length };
}

export async function getDocumentDetail(projectId: string, docId: string) {
  if (!UUID_RE.test(docId)) return null;
  const db = await getDb();
  const [doc] = await db.select().from(schema.exploreDocuments)
    .where(and(eq(schema.exploreDocuments.id, docId), eq(schema.exploreDocuments.projectId, projectId))).limit(1);
  if (!doc) return null;
  const versions = await db.select().from(schema.exploreDocumentVersions)
    .where(and(eq(schema.exploreDocumentVersions.documentId, docId), eq(schema.exploreDocumentVersions.projectId, projectId)));
  versions.sort((a, b) => b.versionNo - a.versionNo);
  const roomLinks = await getDocRoomLinks(projectId, docId);
  const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId)).orderBy(asc(schema.rooms.code));
  const trail = await db.select().from(schema.auditLog)
    .where(and(eq(schema.auditLog.projectId, projectId), eq(schema.auditLog.entity, "document"), eq(schema.auditLog.entityId, docId)))
    .orderBy(asc(schema.auditLog.createdAt));
  return { doc, versions, current: versions.find((v) => v.isCurrent) ?? null, roomLinks, rooms, trail };
}

export async function getDocRoomLinks(projectId: string, docId: string) {
  const db = await getDb();
  const links = await db.select().from(schema.exploreRoomDocumentLinks)
    .where(and(eq(schema.exploreRoomDocumentLinks.documentId, docId), eq(schema.exploreRoomDocumentLinks.projectId, projectId)));
  const rooms = await db.select().from(schema.rooms).where(eq(schema.rooms.projectId, projectId));
  const by = new Map(rooms.map((r) => [r.id, r]));
  return links.map((l) => ({ ...l, room: by.get(l.roomId) ?? null })).filter((l) => l.room);
}

// ---------- uploads and formatting ----------

/** Stores an uploaded file under public/uploads/<projectId>/<subdir>/ and returns its metadata. */
export async function storeUpload(projectId: string, file: File, subdir: "drawings" | "documents") {
  return { filePath: await putFile(projectId, file, { subdir }), fileName: file.name, mimeType: file.type || null, fileSize: file.size };
}

export const fmtMoney = (n: number | null | undefined) => (n == null ? "Not set" : n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }));
export const fmtNum = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: 2 }));
