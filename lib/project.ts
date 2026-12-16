import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "./db/client";

export const PROJECT_COOKIE = "hb_project";

export async function listProjects() {
  const db = await getDb();
  return db.select().from(schema.projects).orderBy(asc(schema.projects.createdAt));
}

/** The house currently being viewed, or null when none exist yet. */
export async function getCurrentProject() {
  const db = await getDb();
  const wanted = (await cookies()).get(PROJECT_COOKIE)?.value;
  if (wanted) {
    const [p] = await db.select().from(schema.projects).where(eq(schema.projects.id, wanted)).limit(1);
    if (p) return p;
  }
  const [first] = await db.select().from(schema.projects).orderBy(asc(schema.projects.createdAt)).limit(1);
  return first ?? null;
}

/** Use in every project page: sends the visitor to create a house first if none exists. */
export async function requireProject() {
  const p = await getCurrentProject();
  if (!p) redirect("/projects/new");
  return p;
}
