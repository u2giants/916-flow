"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb, schema } from "@/lib/db/client";
import { requireProject } from "@/lib/project";
import { getOwnerSnapshot, snapshotPayload, weekStartOf, todayIso, getSnapshot } from "@/lib/queries/overview";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const text = (form: FormData, k: string) => {
  const v = String(form.get(k) ?? "").trim();
  return v === "" ? null : v;
};
const dateOrNull = (form: FormData, k: string) => {
  const v = text(form, k);
  return v && DATE.test(v) ? v : null;
};
const boolField = (form: FormData, k: string) => form.get(k) === "on" || form.get(k) === "true";

async function audit(projectId: string, action: string, entity: string, entityId: string | null, detail: Record<string, unknown>) {
  const db = await getDb();
  await db.insert(schema.auditLog).values({ projectId, actor: "Owner", action, entity, entityId, detail });
}

/** Assign, acknowledge, watch or snooze one attention alert. Source records are not changed. */
export async function saveFollowup(form: FormData) {
  const project = await requireProject();
  const alertKey = text(form, "alertKey");
  if (!alertKey || alertKey.length > 200) throw new Error("Alert is missing.");
  const disposition = ["Open", "Acknowledged", "Watching"].includes(String(form.get("disposition")))
    ? String(form.get("disposition")) : "Open";
  const assigned = text(form, "assignedTo");
  const assignedTo = assigned && UUID.test(assigned) ? assigned : null;
  const snoozedUntil = dateOrNull(form, "snoozedUntil");
  const ownerNote = text(form, "ownerNote");
  const db = await getDb();
  await db.insert(schema.attentionFollowups)
    .values({ projectId: project.id, alertKey, disposition, assignedTo, snoozedUntil, ownerNote })
    .onConflictDoUpdate({
      target: [schema.attentionFollowups.projectId, schema.attentionFollowups.alertKey],
      set: { disposition, assignedTo, snoozedUntil, ownerNote, updatedAt: new Date() },
    });
  await audit(project.id, "Updated", "Attention Follow-up", alertKey, { disposition, assignedTo, snoozedUntil, ownerNote });
  revalidatePath("/attention");
  revalidatePath("/dashboard");
  revalidatePath("/collaboration");
}

/** Capture the live week as a draft snapshot (or refresh an existing draft). Locked weeks are never changed. */
export async function saveWeeklySnapshot() {
  const project = await requireProject();
  const today = todayIso();
  const weekStart = weekStartOf(today);
  const snap = await getOwnerSnapshot(project.id);
  const payload = snapshotPayload(snap);
  const db = await getDb();
  const [existing] = await db.select().from(schema.weeklySnapshots)
    .where(and(eq(schema.weeklySnapshots.projectId, project.id), eq(schema.weeklySnapshots.weekStart, weekStart)))
    .limit(1);
  if (existing?.status === "Locked") return;
  if (existing) {
    await db.update(schema.weeklySnapshots).set({ payload, capturedAt: new Date() }).where(eq(schema.weeklySnapshots.id, existing.id));
    await audit(project.id, "Updated", "Owner Weekly Snapshot", existing.id, { weekStart });
  } else {
    const [row] = await db.insert(schema.weeklySnapshots).values({ projectId: project.id, weekStart, status: "Draft", payload }).returning();
    await audit(project.id, "Created", "Owner Weekly Snapshot", row.id, { weekStart });
  }
  revalidatePath("/reports");
  revalidatePath("/reports/history");
}

/** Lock a captured week so it can no longer be refreshed. */
export async function lockSnapshot(form: FormData) {
  const project = await requireProject();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const row = await getSnapshot(project.id, id);
  if (!row) return;
  const db = await getDb();
  await db.update(schema.weeklySnapshots).set({ status: "Locked" })
    .where(and(eq(schema.weeklySnapshots.id, id), eq(schema.weeklySnapshots.projectId, project.id)));
  await audit(project.id, "Updated", "Owner Weekly Snapshot", id, { status: "Locked" });
  revalidatePath("/reports/history");
  revalidatePath(`/reports/history/${id}`);
}

/** Edit the current house's project fields. Only the projects row is changed; extra fields go in its settings. */
export async function saveProjectProfile(form: FormData) {
  const project = await requireProject();
  const name = text(form, "name");
  if (!name) throw new Error("Project name is required.");
  const current = project.settings ?? {};
  const settings = {
    ...current,
    postalCode: text(form, "postalCode"),
    projectType: text(form, "projectType") ?? "Renovation",
    notes: text(form, "notes"),
    taxRatePercent: text(form, "taxRatePercent"),
    contingencyPercent: text(form, "contingencyPercent"),
    defaultMarkupPercent: text(form, "defaultMarkupPercent"),
    defaultScopeResponsibility: text(form, "defaultScopeResponsibility"),
    timezone: text(form, "timezone"),
    keyAssumptions: text(form, "keyAssumptions"),
  };
  const db = await getDb();
  await db.update(schema.projects).set({
    name,
    shortName: text(form, "shortName"),
    address: text(form, "address"),
    city: text(form, "city"),
    state: text(form, "state"),
    phase: text(form, "phase"),
    ownerName: text(form, "ownerName"),
    startDate: dateOrNull(form, "startDate"),
    targetCompletion: dateOrNull(form, "targetCompletion"),
    settings,
  }).where(eq(schema.projects.id, project.id));
  await audit(project.id, "Updated", "Project", project.id, { fields: ["name", "address", "phase", "startDate", "targetCompletion"] });
  revalidatePath("/", "layout");
}

const ROLES = ["Owner", "Admin", "Owner's Rep", "Project Manager", "General Contractor", "Architect", "Designer", "Vendor", "Read Only"];
const userFields = (form: FormData) => ({
  fullName: text(form, "fullName") ?? "",
  email: text(form, "email"),
  phone: text(form, "phone"),
  title: text(form, "title"),
  companyName: text(form, "companyName"),
  role: ROLES.includes(String(form.get("role"))) ? String(form.get("role")) : "Read Only",
  financialAccess: boolField(form, "financialAccess"),
  canApprove: boolField(form, "canApprove"),
  active: boolField(form, "active"),
});

export async function addUser(form: FormData) {
  const project = await requireProject();
  const f = userFields(form);
  if (!f.fullName) throw new Error("Name is required.");
  const db = await getDb();
  const [row] = await db.insert(schema.projectUsers).values({ ...f, projectId: project.id }).returning();
  await audit(project.id, "Created", "Project Member", row.id, { role: f.role });
  revalidatePath("/admin/users");
  revalidatePath("/attention");
}

export async function saveUser(form: FormData) {
  const project = await requireProject();
  const id = String(form.get("id") ?? "");
  if (!UUID.test(id)) return;
  const f = userFields(form);
  const db = await getDb();
  const [existing] = await db.select().from(schema.projectUsers)
    .where(and(eq(schema.projectUsers.id, id), eq(schema.projectUsers.projectId, project.id))).limit(1);
  if (!existing) return;
  await db.update(schema.projectUsers).set(f).where(eq(schema.projectUsers.id, id));
  await audit(project.id, "Updated", "Project Member", id, { role: f.role, active: f.active });
  revalidatePath("/admin/users");
  revalidatePath("/attention");
}

export async function refreshCollaboration() {
  await requireProject();
  revalidatePath("/collaboration");
}
