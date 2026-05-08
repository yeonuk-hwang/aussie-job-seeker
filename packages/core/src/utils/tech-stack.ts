/**
 * Normalizes a tech stack name for deduplication.
 * Converts to lowercase and removes non-alphanumeric characters.
 * Examples:
 *   "React" -> "react"
 *   "Node.js" -> "nodejs"
 *   "C++" -> "c"
 *   ".NET" -> "net"
 */
export function normalizeTechStackName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Derives a canonical display name from a raw tech stack name.
 * Keeps the original casing but trims whitespace.
 */
export function canonicalTechStackName(name: string): string {
  return name.trim();
}
