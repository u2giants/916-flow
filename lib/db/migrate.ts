import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

/** Applies the SQL files in ./drizzle that the database has not seen yet. */
export async function runMigrations(url: string) {
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    await migrate(drizzle(sql), { migrationsFolder: path.join(/* turbopackIgnore: true */ process.cwd(), "drizzle") });
  } finally {
    await sql.end();
  }
}
