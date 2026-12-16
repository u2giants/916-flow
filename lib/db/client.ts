import "server-only";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";

export type DB = PgliteDatabase<typeof schema>;
const g = globalThis as unknown as { __db?: Promise<DB> };

async function make(): Promise<DB> {
  if (process.env.DATABASE_URL) {
    // Hosted Postgres (e.g. Supabase) in production.
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const postgres = (await import("postgres")).default;
    return drizzle(postgres(process.env.DATABASE_URL, { prepare: false }), { schema }) as unknown as DB;
  }
  // Local development: embedded Postgres stored in ./.data/pglite
  const { PGlite } = await import("@electric-sql/pglite");
  return drizzlePglite(new PGlite(process.env.PGLITE_DIR ?? "./.data/pglite"), { schema });
}

export function getDb(): Promise<DB> {
  return (g.__db ??= make());
}
export { schema };
