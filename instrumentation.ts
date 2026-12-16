/** Runs once when the server starts: brings a hosted database up to date. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { runMigrations } = await import("./lib/db/migrate");
    await runMigrations(process.env.DATABASE_URL);
  }
}
