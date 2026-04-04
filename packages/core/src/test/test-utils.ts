import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "../schema";
import { readFileSync } from "fs";
import { join } from "path";

// Create an in-memory database for testing
export function createMemoryDatabase(): ReturnType<typeof drizzle> {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema });

  sqlite.run("PRAGMA journal_mode = WAL;");
  sqlite.run("PRAGMA synchronous = NORMAL;");
  return db;
}

// Apply migrations from drizzle directory
export function applyMigrations(db: ReturnType<typeof drizzle>): void {
  const sqlite = (db as any).$client as Database;

  // Read and execute migration SQL
  // For now, we'll use the schema initialization from the migration file
  const migrationSQL = readFileSync(
    join(__dirname, "../../drizzle/0000_lowly_arachne.sql"),
    "utf-8",
  );

  // Split by statement-breakpoint and execute each statement
  const statements = migrationSQL
    .split("--> statement-breakpoint")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const statement of statements) {
    sqlite.exec(statement);
  }
}

// Clear all data from tables (for test isolation)
export function clearDatabase(db: ReturnType<typeof drizzle>): void {
  const sqlite = (db as any).$client as Database;
  sqlite.exec("DELETE FROM job_search_urls;");
  sqlite.exec("DELETE FROM scraping_progress;");
  sqlite.exec("DELETE FROM jobs;");
  sqlite.exec("DELETE FROM search_urls;");
  sqlite.exec(
    "DELETE FROM sqlite_sequence WHERE name IN ('jobs', 'search_urls', 'job_search_urls', 'scraping_progress');",
  );
}
