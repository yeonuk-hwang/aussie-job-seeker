import Fuse from "fuse.js";

const DEFAULT_KEYS = [
  { name: "position", weight: 0.4 },
  { name: "company_name", weight: 0.4 },
  { name: "location_city", weight: 0.08 },
  { name: "tech_stack", weight: 0.04 },
  { name: "platform", weight: 0.03 },
  { name: "work_type", weight: 0.03 },
  { name: "work_model", weight: 0.02 },
];

const APPLIED_KEYS = [
  { name: "position", weight: 0.35 },
  { name: "company_name", weight: 0.35 },
  { name: "status", weight: 0.12 },
  { name: "location_city", weight: 0.07 },
  { name: "tech_stack", weight: 0.04 },
  { name: "platform", weight: 0.03 },
  { name: "work_type", weight: 0.02 },
  { name: "work_model", weight: 0.02 },
];

/**
 * Multi-token fuzzy search.
 * Space-separated tokens act as AND across all fields.
 * Each token is searched sequentially, narrowing results.
 */
export function fuzzySearch<T>(
  items: T[],
  query: string,
  keys: Fuse.FuseOptionKey<T>[],
  threshold = 0.4,
): T[] {
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return items;

  let results = items;
  for (const token of tokens) {
    const fuse = new Fuse(results, { keys, threshold });
    const searchResults = fuse.search(token);
    if (searchResults.length === 0) return [];
    results = searchResults.map((r) => r.item);
  }
  return results;
}

export function fuzzySearchJobs<T extends Record<string, unknown>>(
  jobs: T[],
  query: string,
): T[] {
  return fuzzySearch(jobs, query, DEFAULT_KEYS as Fuse.FuseOptionKey<T>[]);
}

export function fuzzySearchAppliedJobs<T extends Record<string, unknown>>(
  docs: T[],
  query: string,
): T[] {
  return fuzzySearch(docs, query, APPLIED_KEYS as Fuse.FuseOptionKey<T>[]);
}
