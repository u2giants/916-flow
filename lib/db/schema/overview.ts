import { pgTable, text, date, boolean, jsonb, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { id, created, projectRef } from "./core";

// Tables owned by the overview module.

/** Owner follow-up on a computed attention alert. Source records stay authoritative. */
export const attentionFollowups = pgTable("attention_followups", {
  id: id(),
  projectId: projectRef(),
  alertKey: text("alert_key").notNull(),
  disposition: text("disposition").notNull().default("Open"), // Open | Acknowledged | Watching
  assignedTo: text("assigned_to"),
  snoozedUntil: date("snoozed_until"),
  ownerNote: text("owner_note"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("attention_followups_project_key").on(t.projectId, t.alertKey)]);

/** Frozen weekly owner-report checkpoint. Locked weeks are never refreshed. */
export const weeklySnapshots = pgTable("weekly_snapshots", {
  id: id(),
  projectId: projectRef(),
  weekStart: date("week_start").notNull(),
  status: text("status").notNull().default("Draft"), // Draft | Locked
  note: text("note"),
  payload: jsonb("payload").$type<Record<string, unknown>>().default({}),
  capturedAt: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
  createdAt: created(),
}, (t) => [uniqueIndex("weekly_snapshots_project_week").on(t.projectId, t.weekStart)]);

/** People with access to this house. Simple directory; no sign-in. */
export const projectUsers = pgTable("project_users", {
  id: id(),
  projectId: projectRef(),
  fullName: text("full_name").notNull(),
  email: text("email"),
  phone: text("phone"),
  title: text("title"),
  companyName: text("company_name"),
  role: text("role").notNull().default("Owner"),
  financialAccess: boolean("financial_access").notNull().default(false),
  canApprove: boolean("can_approve").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdAt: created(),
});
