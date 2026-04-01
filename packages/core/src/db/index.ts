import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "../schema";
import { config } from "../config";

// Production database instance (singleton)
let productionDb: ReturnType<typeof drizzle> | null = null;

export function getDatabase(): ReturnType<typeof drizzle> {
  if (!productionDb) {
    const sqlite = new Database(config.database.path);
    productionDb = drizzle(sqlite, { schema });

    sqlite.run("PRAGMA journal_mode = WAL;");
    sqlite.run("PRAGMA synchronous = NORMAL;");
  }
  return productionDb;
}

// Create a new database instance with a custom path
export function createDatabase(path: string): ReturnType<typeof drizzle> {
  const sqlite = new Database(path);
  const db = drizzle(sqlite, { schema });

  sqlite.run("PRAGMA journal_mode = WAL;");
  sqlite.run("PRAGMA synchronous = NORMAL;");
  return db;
}

// Create an in-memory database (for testing)
export function createMemoryDatabase(): ReturnType<typeof drizzle> {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema });

  sqlite.run("PRAGMA journal_mode = WAL;");
  sqlite.run("PRAGMA synchronous = NORMAL;");
  return db;
}

export { schema };
