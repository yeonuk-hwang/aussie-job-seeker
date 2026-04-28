import Fuse from "fuse.js";
import type { ExcludedCompany } from "@aussie-job-seeker/core";

export function filterCompanies(
  companies: ExcludedCompany[],
  query: string,
): ExcludedCompany[] {
  if (!query) return companies;
  const fuse = new Fuse(companies, {
    keys: ["company_name"],
    threshold: 0.4,
  });
  return fuse.search(query).map((r) => r.item);
}
