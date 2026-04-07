import { readFileSync, existsSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export interface SavedQuery {
  alias: string;
  sql: string;
}

const QUERIES_PATH = join(__dirname, "../../data/queries.json");

export function loadSavedQueries(): SavedQuery[] {
  if (!existsSync(QUERIES_PATH)) return [];
  const raw = readFileSync(QUERIES_PATH, "utf-8");
  const entries = JSON.parse(raw) as Record<string, string>;
  return Object.entries(entries).map(([alias, sql]) => ({ alias, sql }));
}

export function getQueryByAlias(alias: string): string | null {
  const queries = loadSavedQueries();
  const found = queries.find((q) => q.alias === alias);
  return found ? found.sql : null;
}

export function listQueryAliases(): string[] {
  return loadSavedQueries().map((q) => q.alias);
}
