import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as schema from "./schema";

const here = dirname(fileURLToPath(import.meta.url));
// Funciona tanto em src/db (dev) quanto em dist (build).
const migrationsFolder = [resolve(here, "../../drizzle"), resolve(here, "../drizzle")].find((p) =>
  existsSync(join(p, "meta", "_journal.json")),
) as string;

export function createDb(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder });
  return { db, sqlite };
}

export type Db = ReturnType<typeof createDb>["db"];
