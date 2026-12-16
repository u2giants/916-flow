"use server";
import { putFile } from "@/lib/storage";

import { revalidatePath } from "next/cache";
import { and, count, eq, max } from "drizzle-orm";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { audit, bool, date, int, n, nyLocalToDate, req, s } from "./form";

const MAX_UPLOAD = 25 * 1024 * 1024;

/** Stores one uploaded image under public/uploads/<projectId>/ and returns its metadata. */
async function storeUpload(projectId: string, file: File) {
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_UPLOAD) throw new Error(`"${file.name}" is larger than 25 MB.`);
  if (!file.type.startsWith("image/") && file.type !== "application/pdf") {
    throw new Error(`"${file.name}" is not an image or PDF.`);
  }
  return { fileName: file.name, filePath: await putFile(projectId, file), mimeType: file.type, sizeBytes: file.size };
}

function uploads(form: FormData, key: string) {
  return form.getAll(key).filter((v): v is File => v instanceof File && v.size > 0);
}

// ---- Site ----------------------------------------------------------------
export async function logBlocker(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.siteBlockers).values({
    projectId: p.id, title: req(form, "title", "Say what is blocked."),
    roomId: s(form, "room_id"), severity: s(form, "severity") ?? "High", description: s(form, "description"),
  }).returning();
  await audit(p.id, "blocker.logged", "site_blocker", row.id, { title: row.title });
  revalidatePath("/site");
}

export async function clearBlocker(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing blocker.");
  await db.update(schema.siteBlockers).set({ status: "Cleared", clearedAt: new Date() })
    .where(and(eq(schema.siteBlockers.id, id), eq(schema.siteBlockers.projectId, p.id)));
  await audit(p.id, "blocker.cleared", "site_blocker", id);
  revalidatePath("/site");
}

export async function raiseSiteChange(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.siteChangeRequests).values({
    projectId: p.id, title: req(form, "title", "Describe the change."),
    budgetLineId: s(form, "budget_line_id"), amount: n(form, "amount"),
    requestedBy: s(form, "requested_by"), reason: s(form, "reason"),
  }).returning();
  await audit(p.id, "change.raised", "site_change", row.id, { title: row.title, amount: row.amount });
  revalidatePath("/site");
}

export async function uploadSitePhotos(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const files = uploads(form, "photos");
  if (files.length === 0) throw new Error("Choose at least one photo.");
  const takenAt = nyLocalToDate(s(form, "taken_at"));
  for (const file of files) {
    const stored = await storeUpload(p.id, file);
    if (!stored) continue;
    await db.insert(schema.sitePhotos).values({
      projectId: p.id, photoRole: s(form, "photo_role") ?? "progress", floor: s(form, "floor"),
      roomId: s(form, "room_id"), vendorId: s(form, "vendor_id"), trade: s(form, "trade"),
      caption: s(form, "caption"), takenAt: takenAt ?? new Date(), ...stored,
    });
  }
  await audit(p.id, "photos.uploaded", "site_photo", null, { count: files.length });
  revalidatePath("/site");
  revalidatePath("/field/photos");
  revalidatePath("/field");
}

// ---- Scope & estimates ---------------------------------------------------
export async function addScopeCheck(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.scopeChecks).values({
    projectId: p.id, estimateId: s(form, "estimate_id"), category: s(form, "category"),
    title: req(form, "title", "Give the check a title."), description: s(form, "description"),
    costCodeId: s(form, "cost_code_id"), notes: s(form, "notes"),
    priority: s(form, "priority") ?? "Medium", responsibility: s(form, "responsibility") ?? "Tbd",
  }).returning();
  await audit(p.id, "scope.check_added", "scope_check", row.id, { title: row.title });
  revalidatePath("/scope");
}

export async function updateScopeCheck(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing scope check.");
  const status = s(form, "status") ?? "Not Reviewed";
  await db.update(schema.scopeChecks).set({
    status, priority: s(form, "priority") ?? "Medium", responsibility: s(form, "responsibility") ?? "Tbd",
    notes: s(form, "notes"), closedAt: status === "Resolved" ? new Date() : null,
  }).where(and(eq(schema.scopeChecks.id, id), eq(schema.scopeChecks.projectId, p.id)));
  await audit(p.id, "scope.check_updated", "scope_check", id, { status });
  revalidatePath("/scope");
}

export async function saveEstimateDetails(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const estimateId = req(form, "estimate_id", "Missing estimate.");
  const values = {
    projectId: p.id, estimateId,
    estimateNumber: s(form, "estimate_number"), jobNumber: s(form, "job_number"),
    issueDate: date(form, "issue_date"), validUntil: date(form, "valid_until"),
    revisionLabel: s(form, "revision_label"), status: s(form, "status"),
    scopeReviewStatus: s(form, "scope_review_status") ?? "In Review",
    subtotal: n(form, "subtotal"), profit: n(form, "profit"),
    additionalGeneralConditions: n(form, "additional_general_conditions"), total: n(form, "total"),
    notes: s(form, "notes"),
  };
  await db.insert(schema.estimateDetails).values(values).onConflictDoUpdate({
    target: schema.estimateDetails.estimateId, set: values,
  });
  await audit(p.id, "estimate.header_saved", "estimate", estimateId);
  revalidatePath(`/scope/estimates/${estimateId}`);
  revalidatePath("/scope");
}

export async function addEstimateLine(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const estimateId = req(form, "estimate_id", "Missing estimate.");
  const [{ c }] = await db.select({ c: count() }).from(schema.estimateLines)
    .where(and(eq(schema.estimateLines.estimateId, estimateId), eq(schema.estimateLines.projectId, p.id)));
  const [row] = await db.insert(schema.estimateLines).values({
    projectId: p.id, estimateId, lineNo: Number(c) + 1,
    itemName: s(form, "item_name"), description: req(form, "description", "Describe the line."),
    quantity: n(form, "quantity"), unit: s(form, "unit"), amount: n(form, "amount"),
    costCodeId: s(form, "cost_code_id"), responsibility: s(form, "responsibility"),
    scopeClassification: s(form, "scope_classification") ?? "included",
    reviewStatus: s(form, "review_status") ?? "Unverified",
  }).returning();
  await audit(p.id, "estimate.line_added", "estimate_line", row.id, { description: row.description });
  revalidatePath(`/scope/estimates/${estimateId}`);
  revalidatePath("/scope");
}

export async function updateEstimateLine(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing line.");
  const estimateId = req(form, "estimate_id", "Missing estimate.");
  await db.update(schema.estimateLines).set({
    scopeClassification: s(form, "scope_classification"), responsibility: s(form, "responsibility"),
    reviewStatus: s(form, "review_status"), hasOwnerExposure: bool(form, "has_owner_exposure"),
    amount: n(form, "amount"), quantity: n(form, "quantity"), unit: s(form, "unit"),
    costCodeId: s(form, "cost_code_id"),
  }).where(and(eq(schema.estimateLines.id, id), eq(schema.estimateLines.projectId, p.id)));
  await audit(p.id, "estimate.line_updated", "estimate_line", id);
  revalidatePath(`/scope/estimates/${estimateId}`);
  revalidatePath("/scope");
}

// ---- Takeoff -------------------------------------------------------------
const SHEET_AREA: Record<string, number> = { "4x8": 32, "4x10": 40, "4x12": 48 };
const num = (v: string | null) => (v === null ? null : Number(v));

/** Drywall quantities: sheets round up; blank prices leave the total unpriced. */
export async function saveTakeoffCalc(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const name = req(form, "name", "Name the estimate item.");
  const measured = num(n(form, "measured_sqft"));
  if (!measured || measured <= 0) throw new Error("Enter the measured square feet.");
  const sheetSize = s(form, "sheet_size") ?? "4x8";
  const wallSides = int(form, "wall_sides") ?? 1;
  const layers = int(form, "board_layers") ?? 1;
  const waste = num(n(form, "waste_percent")) ?? 0;
  const screwRate = num(n(form, "screws_per_sqft")) ?? 0;
  const galRate = num(n(form, "compound_gal_per_100")) ?? 0;
  const pricePerSheet = num(n(form, "price_per_sheet"));
  const pricePerScrew = num(n(form, "price_per_screw"));
  const pricePerGallon = num(n(form, "price_per_gallon"));
  const laborPerSqft = num(n(form, "labor_per_sqft"));

  const netArea = measured * wallSides;
  const sheets = Math.ceil((netArea * layers * (1 + waste / 100)) / (SHEET_AREA[sheetSize] ?? 32));
  const screws = Math.ceil(netArea * screwRate);
  const compoundGal = Math.ceil((netArea / 100) * galRate * 10) / 10;
  const part = (qty: number, price: number | null) => (qty === 0 ? 0 : price === null ? null : qty * price);
  const sheetCost = part(sheets, pricePerSheet);
  const screwCost = part(screws, pricePerScrew);
  const galCost = part(compoundGal, pricePerGallon);
  const laborCost = part(netArea, laborPerSqft);
  const parts = [sheetCost, screwCost, galCost, laborCost];
  const total = parts.some((x) => x === null) ? null : parts.reduce<number>((a, x) => a + (x ?? 0), 0);

  const [row] = await db.insert(schema.takeoffCalcs).values({
    projectId: p.id, name, calculation: "drywall", measuredSqft: String(measured), sheetSize,
    wallSides, boardLayers: layers, wastePercent: String(waste), screwsPerSqft: String(screwRate),
    compoundGalPer100: String(galRate), pricePerSheet: n(form, "price_per_sheet"), pricePerScrew: n(form, "price_per_screw"),
    pricePerGallon: n(form, "price_per_gallon"), laborPerSqft: n(form, "labor_per_sqft"),
    result: { netAreaSqft: netArea, sheets, screws, compoundGal, sheetCost, screwCost, galCost, laborCost, total },
  }).returning();

  const estimateId = s(form, "estimate_id");
  if (estimateId) {
    const [{ c }] = await db.select({ c: count() }).from(schema.estimateLines)
      .where(and(eq(schema.estimateLines.estimateId, estimateId), eq(schema.estimateLines.projectId, p.id)));
    await db.insert(schema.estimateLines).values({
      projectId: p.id, estimateId, lineNo: Number(c) + 1, itemName: name, description: name,
      quantity: String(netArea), unit: "sf", amount: total === null ? null : String(total),
      scopeClassification: "included", reviewStatus: "Needs Review",
    });
    await db.update(schema.takeoffCalcs).set({ estimateId, handedOffAt: new Date() }).where(eq(schema.takeoffCalcs.id, row.id));
  }
  await audit(p.id, "takeoff.calculated", "takeoff_calc", row.id, { name, handedOff: Boolean(estimateId) });
  revalidatePath("/takeoff/review");
  revalidatePath("/scope");
}

// ---- Schedule ------------------------------------------------------------
export async function addScheduleTask(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.scheduleTasks).values({
    projectId: p.id, taskCode: s(form, "task_code"), name: req(form, "name", "Name the activity."),
    taskType: s(form, "task_type") ?? "Activity", status: s(form, "status") ?? "Not Started",
    roomId: s(form, "room_id"), responsibleParty: s(form, "responsible_party"),
    baselineStartDate: date(form, "baseline_start_date"), baselineFinishDate: date(form, "baseline_finish_date"),
    startDate: date(form, "start_date"), finishDate: date(form, "finish_date"),
    durationDays: int(form, "duration_days"), totalFloatDays: int(form, "total_float_days"),
    percentComplete: n(form, "percent_complete"), critical: bool(form, "critical"),
    ownerDecisionRequired: bool(form, "owner_decision_required"),
    ownerDecisionDeadline: date(form, "owner_decision_deadline"), notes: s(form, "notes"),
  }).returning();
  await audit(p.id, "schedule.task_added", "schedule_task", row.id, { name: row.name });
  revalidatePath("/schedule");
  revalidatePath("/schedule/gantt");
}

export async function updateScheduleTask(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing activity.");
  await db.update(schema.scheduleTasks).set({
    status: s(form, "status") ?? undefined, startDate: date(form, "start_date"), finishDate: date(form, "finish_date"),
    totalFloatDays: int(form, "total_float_days"), percentComplete: n(form, "percent_complete"),
    critical: bool(form, "critical"), ownerDecisionDeadline: date(form, "owner_decision_deadline"),
    ownerDecisionRequired: bool(form, "owner_decision_required"),
  }).where(and(eq(schema.scheduleTasks.id, id), eq(schema.scheduleTasks.projectId, p.id)));
  await audit(p.id, "schedule.task_updated", "schedule_task", id);
  revalidatePath("/schedule");
  revalidatePath("/schedule/gantt");
  revalidatePath("/schedule/readiness");
}

export async function addScheduleDependency(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const predecessorId = req(form, "predecessor_task_id", "Choose the predecessor.");
  const successorId = req(form, "successor_task_id", "Choose the successor.");
  if (predecessorId === successorId) throw new Error("An activity cannot depend on itself.");
  await db.insert(schema.scheduleLinks).values({
    projectId: p.id, predecessorId, successorId, linkType: s(form, "dependency_type") ?? "FS", lagDays: int(form, "lag_days") ?? 0,
  });
  await audit(p.id, "schedule.dependency_added", "schedule_link", null, { predecessorId, successorId });
  revalidatePath("/schedule");
  revalidatePath("/schedule/gantt");
}

export async function registerScheduleSource(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  await db.insert(schema.scheduleSources).values({
    projectId: p.id, sourceName: req(form, "source_name", "Name the schedule source."),
    scheduleDate: date(form, "schedule_date"), revision: s(form, "revision"), notes: s(form, "notes"),
  });
  await audit(p.id, "schedule.source_registered", "schedule_source", null);
  revalidatePath("/schedule");
}

export async function linkProcurementToTask(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const procurementItemId = req(form, "procurement_item_id", "Missing procurement item.");
  const scheduleTaskId = req(form, "schedule_task_id", "Choose an activity.");
  await db.insert(schema.procurementTaskLinks).values({
    projectId: p.id, procurementItemId, scheduleTaskId,
    relationship: s(form, "relationship") ?? "Needed before start", bufferDays: int(form, "buffer_days") ?? 0,
  });
  await audit(p.id, "schedule.procurement_linked", "procurement_item", procurementItemId, { scheduleTaskId });
  revalidatePath("/schedule/links");
  revalidatePath("/schedule/readiness");
  revalidatePath("/procurement");
}

// ---- Field ---------------------------------------------------------------
export async function createDailyLog(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const logDate = req(form, "log_date", "Choose the log date.");
  const [existing] = await db.select({ id: schema.dailyLogs.id }).from(schema.dailyLogs)
    .where(and(eq(schema.dailyLogs.projectId, p.id), eq(schema.dailyLogs.logDate, logDate))).limit(1);
  if (existing) throw new Error("A daily record for that date already exists.");
  const [row] = await db.insert(schema.dailyLogs).values({
    projectId: p.id, logDate, status: "Draft",
    weatherCondition: s(form, "weather_condition"), temperatureLowF: n(form, "temperature_low_f"),
    temperatureHighF: n(form, "temperature_high_f"), precipitationIn: n(form, "precipitation_in"),
    windMph: int(form, "wind_mph"), siteConditions: s(form, "site_conditions"),
    workSummary: s(form, "work_summary"), noWorkDay: bool(form, "no_work_day"), noWorkReason: s(form, "no_work_reason"),
  }).returning();
  await audit(p.id, "field.log_created", "daily_log", row.id, { logDate });
  revalidatePath("/field");
  revalidatePath("/field/control");
}

export async function updateDailyLog(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing daily record.");
  const [existing] = await db.select().from(schema.dailyLogs)
    .where(and(eq(schema.dailyLogs.id, id), eq(schema.dailyLogs.projectId, p.id))).limit(1);
  if (!existing) throw new Error("Daily record not found in this house.");
  if (existing.status === "Locked") throw new Error("This record is locked and cannot change.");
  const status = s(form, "status") ?? existing.status;
  // Only the fields this form submitted are written; the rest keep their saved values.
  await db.update(schema.dailyLogs).set({
    status,
    ...(form.has("weather_condition") ? { weatherCondition: s(form, "weather_condition") } : {}),
    ...(form.has("temperature_low_f") ? { temperatureLowF: n(form, "temperature_low_f") } : {}),
    ...(form.has("temperature_high_f") ? { temperatureHighF: n(form, "temperature_high_f") } : {}),
    ...(form.has("precipitation_in") ? { precipitationIn: n(form, "precipitation_in") } : {}),
    ...(form.has("wind_mph") ? { windMph: int(form, "wind_mph") } : {}),
    ...(form.has("site_conditions") ? { siteConditions: s(form, "site_conditions") } : {}),
    ...(form.has("work_summary") ? { workSummary: s(form, "work_summary") } : {}),
    ...(form.has("workers") ? { workers: int(form, "workers") ?? 0 } : {}),
    ...(form.has("labor_hours") ? { laborHours: n(form, "labor_hours") ?? "0" } : {}),
    ...(form.has("no_work_day") ? { noWorkDay: bool(form, "no_work_day"), noWorkReason: s(form, "no_work_reason") } : {}),
  }).where(eq(schema.dailyLogs.id, id));
  await audit(p.id, "field.log_updated", "daily_log", id, { status });
  revalidatePath("/field");
  revalidatePath("/field/control");
}

export async function addFieldNote(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.fieldNotes).values({
    projectId: p.id, noteDate: req(form, "note_date", "Choose the date.") ,
    noteType: s(form, "note_type") ?? "General", floor: s(form, "floor"), roomId: s(form, "room_id"),
    title: s(form, "title"), body: s(form, "body"),
  }).returning();
  await audit(p.id, "field.note_added", "field_note", row.id);
  revalidatePath("/field");
  revalidatePath("/field/control");
}

export async function addObservation(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.observations).where(eq(schema.observations.projectId, p.id));
  const [row] = await db.insert(schema.observations).values({
    projectId: p.id, observationNo: Number(c) + 1, title: req(form, "title", "Give the observation a title."),
    description: s(form, "description"), observationType: s(form, "observation_type") ?? "Quality",
    severity: s(form, "severity") ?? "Normal", floor: s(form, "floor"), roomId: s(form, "room_id"),
    vendorId: s(form, "vendor_id"), scheduleTaskId: s(form, "schedule_task_id"),
    responsibleParty: s(form, "responsible_party"), dueDate: date(form, "due_date"),
  }).returning();
  await audit(p.id, "observation.added", "observation", row.id, { title: row.title });
  revalidatePath("/field");
  revalidatePath("/field/observations");
}

export async function updateObservation(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing observation.");
  const status = s(form, "status") ?? "Open";
  const closed = status === "Closed" || status === "Void";
  await db.update(schema.observations).set({
    status, closedAt: closed ? new Date() : null,
    ...(form.has("severity") ? { severity: s(form, "severity") ?? "Normal" } : {}),
    ...(form.has("responsible_party") ? { responsibleParty: s(form, "responsible_party") } : {}),
    ...(form.has("due_date") ? { dueDate: date(form, "due_date") } : {}),
    ...(form.has("closure_note") ? { closureNote: s(form, "closure_note") } : {}),
  }).where(and(eq(schema.observations.id, id), eq(schema.observations.projectId, p.id)));
  await audit(p.id, "observation.updated", "observation", id, { status });
  revalidatePath("/field");
  revalidatePath("/field/observations");
}

export async function addInspection(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  await db.insert(schema.inspections).values({
    projectId: p.id, title: req(form, "title", "Name the inspection."),
    inspectionType: s(form, "inspection_type") ?? "Building", status: s(form, "status") ?? "Draft",
    floor: s(form, "floor"), roomId: s(form, "room_id"), vendorId: s(form, "vendor_id"),
    scheduleTaskId: s(form, "schedule_task_id"), authority: s(form, "authority"), inspector: s(form, "inspector_name"),
    requestedDate: date(form, "requested_date"), scheduledDate: date(form, "scheduled_date"),
  });
  await audit(p.id, "inspection.added", "inspection", null);
  revalidatePath("/field");
}

export async function updateInspection(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing inspection.");
  await db.update(schema.inspections).set({
    status: s(form, "status") ?? "Draft", result: s(form, "result") ?? "Pending",
    ...(form.has("scheduled_date") ? { scheduledDate: date(form, "scheduled_date") } : {}),
  }).where(and(eq(schema.inspections.id, id), eq(schema.inspections.projectId, p.id)));
  await audit(p.id, "inspection.updated", "inspection", id);
  revalidatePath("/field");
}

export async function addPunchItem(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.punchItems).where(eq(schema.punchItems.projectId, p.id));
  const [row] = await db.insert(schema.punchItems).values({
    projectId: p.id, punchNo: Number(c) + 1, title: req(form, "title", "Describe the punch item."),
    category: s(form, "category") ?? "Quality", priority: s(form, "priority") ?? "Normal",
    floor: s(form, "floor"), roomId: s(form, "room_id"), vendorId: s(form, "vendor_id"),
    scheduleTaskId: s(form, "schedule_task_id"), costCodeId: s(form, "cost_code_id"),
    description: s(form, "description"), responsibleParty: s(form, "responsible_party"), dueDate: date(form, "due_date"),
  }).returning();
  await audit(p.id, "punch.added", "punch_item", row.id, { title: row.title });
  revalidatePath("/field");
}

export async function updatePunchItem(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing punch item.");
  const status = s(form, "status") ?? "Open";
  await db.update(schema.punchItems).set({
    status, closedAt: status === "Closed" ? new Date() : null,
    ...(form.has("before_note") ? { beforeNote: s(form, "before_note") } : {}),
    ...(form.has("after_note") ? { afterNote: s(form, "after_note") } : {}),
  }).where(and(eq(schema.punchItems.id, id), eq(schema.punchItems.projectId, p.id)));
  await audit(p.id, "punch.updated", "punch_item", id, { status });
  revalidatePath("/field");
}

// ---- Procurement ---------------------------------------------------------
export async function addProcurementItem(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.procurementItems).values({
    projectId: p.id, itemName: req(form, "item_name", "Name the item."), status: s(form, "status") ?? "Need Identified",
    finishItemId: s(form, "finish_item_id"), vendorId: s(form, "vendor_id"), roomId: s(form, "room_id"),
    leadTimeDays: int(form, "lead_time_days"), requiredOnSiteDate: date(form, "required_on_site_date"),
    expectedShipDate: date(form, "expected_ship_date"), expectedDeliveryDate: date(form, "expected_delivery_date"),
    deliveryAddress: s(form, "delivery_address"), notes: s(form, "notes"),
  }).returning();
  await db.insert(schema.procurementDetails).values({
    projectId: p.id, procurementItemId: row.id, budgetLineId: s(form, "budget_line_id"),
    bidPackageId: s(form, "bid_package_id"),
  });
  await audit(p.id, "procurement.item_added", "procurement_item", row.id, { itemName: row.itemName });
  revalidatePath("/procurement");
  revalidatePath("/procurement/readiness");
}

export async function updateProcurementItem(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing procurement item.");
  await db.update(schema.procurementItems).set({
    status: s(form, "status") ?? undefined, vendorId: s(form, "vendor_id"), poNumber: s(form, "po_number"),
    orderedAmount: n(form, "ordered_amount"), quotedAmount: n(form, "quoted_amount"),
    expectedDeliveryDate: date(form, "expected_delivery_date"), trackingNumber: s(form, "tracking_number"),
    installReady: bool(form, "install_ready"),
  }).where(and(eq(schema.procurementItems.id, id), eq(schema.procurementItems.projectId, p.id)));
  const budgetLineId = s(form, "budget_line_id");
  const [detail] = await db.select({ id: schema.procurementDetails.id }).from(schema.procurementDetails)
    .where(eq(schema.procurementDetails.procurementItemId, id)).limit(1);
  if (detail) {
    await db.update(schema.procurementDetails).set({ budgetLineId }).where(eq(schema.procurementDetails.id, detail.id));
  } else {
    await db.insert(schema.procurementDetails).values({ projectId: p.id, procurementItemId: id, budgetLineId });
  }
  await audit(p.id, "procurement.item_updated", "procurement_item", id, { status: s(form, "status") });
  revalidatePath("/procurement");
  revalidatePath("/procurement/readiness");
}

// ---- Vendors -------------------------------------------------------------
export async function addVendor(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [v] = await db.insert(schema.vendors).values({
    projectId: p.id, name: req(form, "company_name", "Enter the company name."), vendorType: s(form, "vendor_type"),
    trade: s(form, "trade"), contactName: s(form, "contact_name"), email: s(form, "email"), phone: s(form, "phone"),
    website: s(form, "website"), address: s(form, "address"), notes: s(form, "notes"),
  }).returning();
  await db.insert(schema.vendorProfiles).values({
    projectId: p.id, vendorId: v.id, preferredStatus: s(form, "preferred_status") ?? "Neutral",
    complianceStatus: s(form, "compliance_status") ?? "Unknown", paymentTerms: s(form, "payment_terms"),
  });
  await audit(p.id, "vendor.added", "vendor", v.id, { name: v.name });
  revalidatePath("/vendors");
}

export async function updateVendor(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing vendor.");
  await db.update(schema.vendors).set({
    name: req(form, "company_name", "Enter the company name."), vendorType: s(form, "vendor_type"),
    trade: s(form, "trade"), contactName: s(form, "contact_name"), email: s(form, "email"), phone: s(form, "phone"),
    website: s(form, "website"), address: s(form, "address"), notes: s(form, "notes"),
  }).where(and(eq(schema.vendors.id, id), eq(schema.vendors.projectId, p.id)));
  const values = {
    projectId: p.id, vendorId: id, preferredStatus: s(form, "preferred_status") ?? "Neutral",
    complianceStatus: s(form, "compliance_status") ?? "Unknown", paymentTerms: s(form, "payment_terms"),
  };
  await db.insert(schema.vendorProfiles).values(values).onConflictDoUpdate({ target: schema.vendorProfiles.vendorId, set: values });
  await audit(p.id, "vendor.updated", "vendor", id);
  revalidatePath("/vendors");
}

// ---- Bids & quotes -------------------------------------------------------
async function nextPackageNo(projectId: string) {
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.bidPackages).where(eq(schema.bidPackages.projectId, projectId));
  return `BP-${String(Number(c) + 1).padStart(3, "0")}`;
}

export async function addBidPackage(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [row] = await db.insert(schema.bidPackages).values({
    projectId: p.id, packageNo: s(form, "package_no") ?? (await nextPackageNo(p.id)),
    title: req(form, "title", "Give the package a title."), status: s(form, "status") ?? "Draft",
    budgetLineId: s(form, "budget_line_id"), costCodeId: s(form, "cost_code_id"), roomId: s(form, "room_id"),
    bidDueDate: date(form, "bid_due_date"), targetAwardDate: date(form, "target_award_date"),
    requiredOnSiteDate: date(form, "required_on_site_date"), description: s(form, "description"), notes: s(form, "notes"),
  }).returning();
  await audit(p.id, "bid.package_added", "bid_package", row.id, { title: row.title });
  revalidatePath("/bids");
}

export async function updateBidPackage(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing package.");
  await db.update(schema.bidPackages).set({
    title: req(form, "title", "Give the package a title."), status: s(form, "status") ?? "Draft",
    bidDueDate: date(form, "bid_due_date"), targetAwardDate: date(form, "target_award_date"),
    requiredOnSiteDate: date(form, "required_on_site_date"), description: s(form, "description"),
    awardRecommendation: s(form, "award_recommendation"), notes: s(form, "notes"),
    awardedVendorId: s(form, "awarded_vendor_id"),
  }).where(and(eq(schema.bidPackages.id, id), eq(schema.bidPackages.projectId, p.id)));
  await audit(p.id, "bid.package_updated", "bid_package", id, { status: s(form, "status") });
  revalidatePath(`/bids/${id}`);
  revalidatePath(`/bids/${id}/preview`);
  revalidatePath("/bids");
}

export async function inviteVendor(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const bidPackageId = req(form, "package_id", "Missing package.");
  await db.insert(schema.bidInvites).values({
    projectId: p.id, bidPackageId, vendorId: req(form, "vendor_id", "Choose a vendor."),
    status: s(form, "status") ?? "Planned", responseDueDate: date(form, "response_due_date"), notes: s(form, "notes"),
  });
  await audit(p.id, "bid.vendor_invited", "bid_package", bidPackageId);
  revalidatePath(`/bids/${bidPackageId}`);
}

export async function updateInvite(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing invitation.");
  const bidPackageId = req(form, "package_id", "Missing package.");
  await db.update(schema.bidInvites).set({ status: s(form, "status") ?? "Planned" })
    .where(and(eq(schema.bidInvites.id, id), eq(schema.bidInvites.projectId, p.id)));
  await audit(p.id, "bid.invite_updated", "bid_invite", id);
  revalidatePath(`/bids/${bidPackageId}`);
}

export async function recordQuote(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const bidPackageId = req(form, "package_id", "Missing package.");
  const vendorId = req(form, "vendor_id", "Choose the vendor who quoted.");
  const [{ rev }] = await db.select({ rev: max(schema.bidQuotes.revision) }).from(schema.bidQuotes)
    .where(and(eq(schema.bidQuotes.bidPackageId, bidPackageId), eq(schema.bidQuotes.vendorId, vendorId)));
  const recommended = bool(form, "recommended");
  if (recommended) {
    await db.update(schema.bidQuotes).set({ recommended: false, status: "Shortlisted" })
      .where(eq(schema.bidQuotes.bidPackageId, bidPackageId));
  }
  const [row] = await db.insert(schema.bidQuotes).values({
    projectId: p.id, bidPackageId, vendorId, revision: Number(rev ?? 0) + 1,
    status: recommended ? "Recommended" : (s(form, "status") ?? "Received"),
    quoteNumber: s(form, "quote_number"), quoteDate: date(form, "quote_date"), validUntil: date(form, "valid_until"),
    leadTimeDays: int(form, "lead_time_days"), subtotal: n(form, "subtotal"), taxAmount: n(form, "tax_amount"),
    freightAmount: n(form, "freight_amount"), installationAmount: n(form, "installation_amount"),
    otherAmount: n(form, "other_amount"), depositAmount: n(form, "deposit_amount"), paymentTerms: s(form, "payment_terms"),
    scopeComplete: bool(form, "scope_complete"), recommended, recommendationReason: s(form, "recommendation_reason"),
    notes: s(form, "notes"),
  }).returning();
  await audit(p.id, "bid.quote_recorded", "bid_quote", row.id, { revision: row.revision });
  revalidatePath(`/bids/${bidPackageId}`);
  revalidatePath(`/bids/${bidPackageId}/preview`);
}

export async function updateQuote(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing quote.");
  const bidPackageId = req(form, "package_id", "Missing package.");
  const status = s(form, "status") ?? "Received";
  await db.update(schema.bidQuotes).set({
    status, scopeComplete: bool(form, "scope_complete"), recommended: status === "Recommended",
  }).where(and(eq(schema.bidQuotes.id, id), eq(schema.bidQuotes.projectId, p.id)));
  await audit(p.id, "bid.quote_updated", "bid_quote", id, { status });
  revalidatePath(`/bids/${bidPackageId}`);
}

export async function addBidScopeNote(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const bidPackageId = req(form, "package_id", "Missing package.");
  await db.insert(schema.bidScopeNotes).values({
    projectId: p.id, bidPackageId, vendorId: s(form, "vendor_id"), noteType: s(form, "note_type") ?? "Exclusion",
    description: req(form, "description", "Describe the inclusion, exclusion or clarification."), impact: s(form, "impact"),
  });
  await audit(p.id, "bid.scope_note_added", "bid_package", bidPackageId);
  revalidatePath(`/bids/${bidPackageId}`);
  revalidatePath(`/bids/${bidPackageId}/preview`);
}

export async function updateBidScopeNote(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing note.");
  const bidPackageId = req(form, "package_id", "Missing package.");
  await db.update(schema.bidScopeNotes).set({ status: s(form, "status") ?? "Open" })
    .where(and(eq(schema.bidScopeNotes.id, id), eq(schema.bidScopeNotes.projectId, p.id)));
  await audit(p.id, "bid.scope_note_updated", "bid_scope_note", id);
  revalidatePath(`/bids/${bidPackageId}`);
}

// ---- RFQs ----------------------------------------------------------------
export async function addRfq(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.rfqs).where(eq(schema.rfqs.projectId, p.id));
  const [row] = await db.insert(schema.rfqs).values({
    projectId: p.id, rfqNo: `RFQ-${String(Number(c) + 1).padStart(3, "0")}`,
    title: req(form, "title", "Name the RFQ."), dueDate: date(form, "due_date"), notes: s(form, "notes"),
  }).returning();
  await audit(p.id, "rfq.added", "rfq", row.id, { title: row.title });
  revalidatePath("/rfqs");
}

export async function updateRfqStatus(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing RFQ.");
  await db.update(schema.rfqs).set({ status: s(form, "status") ?? "Draft" })
    .where(and(eq(schema.rfqs.id, id), eq(schema.rfqs.projectId, p.id)));
  await audit(p.id, "rfq.status_changed", "rfq", id, { status: s(form, "status") });
  revalidatePath("/rfqs");
}

export async function addRfqRecipient(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  await db.insert(schema.rfqRecipients).values({
    projectId: p.id, rfqId: req(form, "rfq_id", "Missing RFQ."), vendorId: req(form, "vendor_id", "Choose a vendor."),
    status: s(form, "status") ?? "Planned",
  });
  revalidatePath("/rfqs");
}

export async function updateRfqRecipient(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing recipient.");
  const status = s(form, "status") ?? "Planned";
  await db.update(schema.rfqRecipients).set({
    status, responseAmount: n(form, "response_amount"), respondedAt: status === "Responded" ? new Date() : null,
  }).where(and(eq(schema.rfqRecipients.id, id), eq(schema.rfqRecipients.projectId, p.id)));
  await audit(p.id, "rfq.recipient_updated", "rfq_recipient", id, { status });
  revalidatePath("/rfqs");
}

// ---- Project controls ----------------------------------------------------
export async function addRfi(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.rfis).where(eq(schema.rfis.projectId, p.id));
  const [row] = await db.insert(schema.rfis).values({
    projectId: p.id, rfiNo: `RFI-${String(Number(c) + 1).padStart(3, "0")}`,
    title: req(form, "title", "Give the RFI a subject."), question: s(form, "question"),
    responsibleParty: s(form, "responsible_party") ?? "Tbd", dueDate: date(form, "due_date"),
    roomId: s(form, "room_id"), budgetLineId: s(form, "budget_line_id"), scheduleTaskId: s(form, "schedule_task_id"),
    costImpactStatus: s(form, "cost_impact_status") ?? "None", status: "Open",
  }).returning();
  await audit(p.id, "rfi.created", "rfi", row.id, { title: row.title });
  revalidatePath("/decisions/rfis");
  revalidatePath("/decisions");
}

export async function updateRfi(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing RFI.");
  const status = s(form, "status") ?? "Open";
  await db.update(schema.rfis).set({
    status, responsibleParty: s(form, "responsible_party") ?? "Tbd", dueDate: date(form, "due_date"),
    costImpactStatus: s(form, "cost_impact_status") ?? "None", officialResponse: s(form, "official_response"),
    answeredAt: status === "Answered" ? new Date() : null, closedAt: status === "Closed" ? new Date() : null,
  }).where(and(eq(schema.rfis.id, id), eq(schema.rfis.projectId, p.id)));
  await audit(p.id, "rfi.updated", "rfi", id, { status });
  revalidatePath("/decisions/rfis");
  revalidatePath("/decisions");
}

export async function addSubmittal(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.submittals).where(eq(schema.submittals.projectId, p.id));
  const [row] = await db.insert(schema.submittals).values({
    projectId: p.id, submittalNo: `SUB-${String(Number(c) + 1).padStart(3, "0")}`,
    title: req(form, "title", "Give the submittal a title."), submittalType: s(form, "submittal_type") ?? "Shop Drawing",
    vendorId: s(form, "vendor_id"), architectStatus: s(form, "architect_status") ?? "Not Required",
    designerStatus: s(form, "designer_status") ?? "Not Required", ownerStatus: s(form, "owner_status") ?? "Not Required",
    notes: s(form, "notes"), status: "Submitted",
  }).returning();
  await audit(p.id, "submittal.created", "submittal", row.id, { title: row.title });
  revalidatePath("/decisions/submittals");
  revalidatePath("/decisions");
}

export async function updateSubmittal(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing submittal.");
  const status = s(form, "status") ?? "Draft";
  await db.update(schema.submittals).set({
    status, architectStatus: s(form, "architect_status") ?? "Not Required",
    designerStatus: s(form, "designer_status") ?? "Not Required", ownerStatus: s(form, "owner_status") ?? "Not Required",
    dueDate: date(form, "due_date"), notes: s(form, "notes"), closedAt: status === "Closed" ? new Date() : null,
  }).where(and(eq(schema.submittals.id, id), eq(schema.submittals.projectId, p.id)));
  await audit(p.id, "submittal.updated", "submittal", id, { status });
  revalidatePath("/decisions/submittals");
  revalidatePath("/decisions");
}

export async function addMeetingSeries(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  await db.insert(schema.meetingSeries).values({
    projectId: p.id, name: req(form, "name", "Name the series."), cadenceNote: s(form, "cadence_note"),
    ownerName: s(form, "owner_name"),
  });
  await audit(p.id, "meeting.series_added", "meeting_series", null);
  revalidatePath("/decisions/meetings");
}

export async function addMeeting(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  await db.insert(schema.meetings).values({
    projectId: p.id, title: req(form, "title", "Name the meeting."), seriesId: s(form, "series_id"),
    meetingAt: nyLocalToDate(s(form, "meeting_at")), location: s(form, "location"), chairName: s(form, "chair_name"),
    agenda: s(form, "agenda"), status: "Scheduled",
  });
  await audit(p.id, "meeting.added", "meeting", null);
  revalidatePath("/decisions/meetings");
}

export async function updateMeeting(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing meeting.");
  const status = s(form, "status") ?? "Scheduled";
  await db.update(schema.meetings).set({
    status, minutes: s(form, "minutes"), issuedAt: status === "Issued" ? new Date() : null,
  }).where(and(eq(schema.meetings.id, id), eq(schema.meetings.projectId, p.id)));
  await audit(p.id, "meeting.updated", "meeting", id, { status });
  revalidatePath("/decisions/meetings");
}

export async function addCorrespondence(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.correspondence).where(eq(schema.correspondence.projectId, p.id));
  const [row] = await db.insert(schema.correspondence).values({
    projectId: p.id, correspondenceNo: `COR-${String(Number(c) + 1).padStart(3, "0")}`,
    correspondenceType: s(form, "correspondence_type") ?? "Letter", direction: s(form, "direction") ?? "Outgoing",
    subject: req(form, "subject", "Give the correspondence a subject."), body: s(form, "body"),
    senderName: s(form, "sender_name"), dueDate: date(form, "due_date"), responseRequested: bool(form, "response_requested"),
    roomId: s(form, "room_id"), budgetLineId: s(form, "budget_line_id"), scheduleTaskId: s(form, "schedule_task_id"),
    status: "Draft",
  }).returning();
  await audit(p.id, "correspondence.drafted", "correspondence", row.id, { subject: row.subject });
  revalidatePath("/decisions/correspondence");
}

export async function updateCorrespondence(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing correspondence.");
  const status = s(form, "status") ?? "Draft";
  await db.update(schema.correspondence).set({
    status, issuedAt: status === "Issued" || status === "Distributed" ? new Date() : null,
  }).where(and(eq(schema.correspondence.id, id), eq(schema.correspondence.projectId, p.id)));
  await audit(p.id, "correspondence.updated", "correspondence", id, { status });
  revalidatePath("/decisions/correspondence");
  revalidatePath("/decisions");
}

export async function addProjectDecision(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const [{ c }] = await db.select({ c: count() }).from(schema.projectDecisions).where(eq(schema.projectDecisions.projectId, p.id));
  const [row] = await db.insert(schema.projectDecisions).values({
    projectId: p.id, decisionNo: `DEC-${String(Number(c) + 1).padStart(3, "0")}`,
    title: req(form, "title", "State the decision needed."), context: s(form, "context"),
    responsibleParty: s(form, "responsible_party") ?? "Owner", dueDate: date(form, "due_date"),
    roomId: s(form, "room_id"), budgetLineId: s(form, "budget_line_id"), scheduleTaskId: s(form, "schedule_task_id"),
    costImpactStatus: s(form, "cost_impact_status") ?? "None", status: "Open",
  }).returning();
  await audit(p.id, "decision.created", "project_decision", row.id, { title: row.title });
  revalidatePath("/decisions/project-decisions");
  revalidatePath("/decisions");
}

export async function updateProjectDecision(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const id = req(form, "id", "Missing decision.");
  const status = s(form, "status") ?? "Open";
  await db.update(schema.projectDecisions).set({
    status, decision: s(form, "decision"), responsibleParty: s(form, "responsible_party") ?? "Owner",
    dueDate: date(form, "due_date"), costImpactStatus: s(form, "cost_impact_status") ?? "None",
    decidedAt: status === "Decided" ? new Date() : null,
  }).where(and(eq(schema.projectDecisions.id, id), eq(schema.projectDecisions.projectId, p.id)));
  await audit(p.id, "decision.updated", "project_decision", id, { status });
  revalidatePath("/decisions/project-decisions");
  revalidatePath("/decisions");
}

export async function uploadEvidence(form: FormData) {
  const p = await requireProject();
  const db = await getDb();
  const linkType = req(form, "link_type", "Choose the record type.");
  const linkId = req(form, "link_id", "Choose the record this evidence supports.");
  const files = uploads(form, "evidence");
  if (files.length === 0) throw new Error("Choose at least one file.");
  for (const file of files) {
    const stored = await storeUpload(p.id, file);
    if (!stored) continue;
    await db.insert(schema.evidenceFiles).values({ projectId: p.id, linkType, linkId, caption: s(form, "caption"), ...stored });
  }
  await audit(p.id, "evidence.uploaded", linkType, linkId, { count: files.length });
  revalidatePath("/decisions/files");
}
