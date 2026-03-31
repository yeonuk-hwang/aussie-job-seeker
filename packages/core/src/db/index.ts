import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "../schema";
import { config } from "../config";

export function getDatabase() {
  const sqlite = new Database(config.database.path);
  const db = drizzle(sqlite, { schema });

  sqlite.run("PRAGMA journal_mode = WAL;");
  sqlite.run("PRAGMA synchronous = NORMAL;");
  return db;
}

export { schema };
