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
const EXCLUDED_COMPANIES_PATH = join(__dirname, "../../data/excluded-companies.json");

export function loadExcludedCompanies(): string[] {
  if (!existsSync(EXCLUDED_COMPANIES_PATH)) return [];
  const raw = readFileSync(EXCLUDED_COMPANIES_PATH, "utf-8");
  return JSON.parse(raw) as string[];
}

function buildExclusionClause(): string {
  const companies = loadExcludedCompanies();
  if (companies.length === 0) return "";
  const quoted = companies.map((c) => `'${c.replace(/'/g, "''")}'`).join(", ");
  return ` AND company_name NOT IN (${quoted})`;
}

function applyExclusions(sql: string): string {
  // Simple heuristic: if there's a WHERE clause, add exclusions before ORDER BY, GROUP BY, LIMIT, or end
  const exclusionClause = buildExclusionClause();
  if (!exclusionClause) return sql;

  // Find WHERE clause position
  const whereMatch = sql.match(/\bWHERE\b/i);
  if (!whereMatch) return sql; // No WHERE, can't safely add

  // Find position to insert (before ORDER BY, GROUP BY, LIMIT, or end)
  const insertPositions = [
    sql.match(/\bORDER\s+BY\b/i)?.index,
    sql.match(/\bGROUP\s+BY\b/i)?.index,
    sql.match(/\bLIMIT\b/i)?.index,
    sql.match(/\bOFFSET\b/i)?.index,
    sql.length,
  ].filter((i) => i !== undefined) as number[];

  const insertPos = Math.min(...insertPositions);
  return sql.slice(0, insertPos) + exclusionClause + sql.slice(insertPos);
}

export function loadSavedQueries(): SavedQuery[] {
  if (!existsSync(QUERIES_PATH)) return [];
  const raw = readFileSync(QUERIES_PATH, "utf-8");
  const entries = JSON.parse(raw) as Record<string, string>;
  return Object.entries(entries).map(([alias, sql]) => ({
    alias,
    sql: applyExclusions(sql),
  }));
}

export function getQueryByAlias(alias: string): string | null {
  const queries = loadSavedQueries();
  const found = queries.find((q) => q.alias === alias);
  return found ? found.sql : null;
}

export function listQueryAliases(): string[] {
  return loadSavedQueries().map((q) => q.alias);
}
