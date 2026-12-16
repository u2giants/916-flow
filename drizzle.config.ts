import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL;
export default url
  ? defineConfig({ dialect: "postgresql", schema: "./lib/db/schema/index.ts", out: "./drizzle", dbCredentials: { url } })
  : defineConfig({ dialect: "postgresql", driver: "pglite", schema: "./lib/db/schema/index.ts", out: "./drizzle", dbCredentials: { url: process.env.PGLITE_DIR ?? "./.data/pglite" } });
