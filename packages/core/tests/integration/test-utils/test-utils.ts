import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import * as schema from "../../../src/schema";
import { join } from "path";

// Create an in-memory database for testing
export function createMemoryDatabase(): ReturnType<typeof drizzle> {
  const sqlite = new Database(":memory:");
  const db = drizzle(sqlite, { schema });

  return db;
}

// Apply migrations from drizzle directory using drizzle-orm's migrator
export async function applyMigrations(
  db: ReturnType<typeof drizzle>,
): Promise<void> {
  const drizzleDir = join(__dirname, "../../../drizzle");
  await migrate(db, { migrationsFolder: drizzleDir });
}

// Helper function to create a fresh database with migrations applied
export async function createTestDatabase(): Promise<
  ReturnType<typeof drizzle>
> {
  const db = createMemoryDatabase();
  await applyMigrations(db);
  return db;
}
