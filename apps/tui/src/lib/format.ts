import type { Job } from "@aussie-job-seeker/core";

// Column widths shared between header and data rows
const COLS = {
  applied: 4,   // "[ ] " or "[✓] "
  platform: 8,
  company: 20,
  position: 32,
  city: 14,
  workType: 12,
  workModel: 14,
  posted: 6,
  analyzed: 8,
} as const;

const SEP = " │ ";

export function formatJobHeader(): string {
  const applied = "".padEnd(COLS.applied);
  const platform = "Platform".padEnd(COLS.platform);
  const company = "Company".padEnd(COLS.company);
  const position = "Position".padEnd(COLS.position);
  const city = "City".padEnd(COLS.city);
  const workType = "Work Type".padEnd(COLS.workType);
  const workModel = "Work Model".padEnd(COLS.workModel);
  const posted = "Posted".padEnd(COLS.posted);
  const analyzed = "Analyzed".padEnd(COLS.analyzed);
  return [
    applied, platform, company, position, city,
    workType, workModel, posted, analyzed,
  ].join(SEP);
}

export function formatJobLine(job: Job, isApplied?: boolean): string {
  const applied = isApplied ? "[✓] " : "[ ] ";
  const platform = (job.platform || "N/A").padEnd(COLS.platform);
  const company = truncate(job.company_name || "Unknown", COLS.company - 2).padEnd(COLS.company);
  const position = truncate(job.position || "N/A", COLS.position - 2).padEnd(COLS.position);
  const city = truncate(job.location_city || "N/A", COLS.city - 2).padEnd(COLS.city);
  const workType = truncate(fmtWorkType(job.work_type), COLS.workType - 2).padEnd(COLS.workType);
  const workModel = truncate(fmtWorkModel(job.work_model), COLS.workModel - 2).padEnd(COLS.workModel);
  const posted = fmtDate(job.posted_at).padEnd(COLS.posted);
  const analyzed = fmtDate(job.analyzed_at ? String(job.analyzed_at) : null).padEnd(COLS.analyzed);
  return [
    applied, platform, company, position, city,
    workType, workModel, posted, analyzed,
  ].join(SEP);
}

export function formatAppliedJobHeader(): string {
  const applied = "Applied".padEnd(COLS.applied + COLS.platform + 3); // combined with platform
  const company = "Company".padEnd(COLS.company);
  const position = "Position".padEnd(COLS.position);
  const city = "City".padEnd(COLS.city);
  const status = "Status".padEnd(14);
  const posted = "Posted".padEnd(COLS.posted);
  return [
    applied, company, position, city, status, posted,
  ].join(SEP);
}

export function formatAppliedJobLine(job: Job, status: string | null): string {
  const applied = fmtDate(job.analyzed_at ? String(job.analyzed_at) : null).padEnd(COLS.applied + COLS.platform + 3);
  const company = truncate(job.company_name || "Unknown", COLS.company - 2).padEnd(COLS.company);
  const position = truncate(job.position || "N/A", COLS.position - 2).padEnd(COLS.position);
  const city = truncate(job.location_city || "N/A", COLS.city - 2).padEnd(COLS.city);
  const statusStr = formatStatus(status).padEnd(14);
  const posted = fmtDate(job.posted_at).padEnd(COLS.posted);
  return [
    applied, company, position, city, statusStr, posted,
  ].join(SEP);
}

export function formatJobPreview(job: Job, status?: string | null): string[] {
  const lines: string[] = [];
  const appliedText = status
    ? `[✓ ${formatStatus(status)}]`
    : "[ ] Not applied yet";
  lines.push(`${appliedText}  ${job.position || "N/A"}`);
  lines.push(`ID: #${job.id}`);
  lines.push("");
  lines.push(`Company: ${job.company_name || "N/A"}`);
  lines.push(`Platform: ${job.platform || "N/A"}`);
  const loc = job.location_city
    ? `${job.location_city}${job.location_suburb ? ` (${job.location_suburb})` : ""}`
    : "N/A";
  lines.push(`Location: ${loc}`);
  lines.push(`Work Type: ${fmtWorkType(job.work_type)}`);
  lines.push(`Work Model: ${fmtWorkModel(job.work_model)}`);
  lines.push(`Posted: ${job.posted_at || "N/A"}`);
  lines.push(
    `Analyzed: ${job.analyzed_at ? new Date(job.analyzed_at).toLocaleDateString() : "N/A"}`,
  );
  if (status) {
    lines.push(`Status: ${formatStatus(status)}`);
  }
  lines.push("");
  if (job.company_summary) {
    lines.push("Company Summary:");
    lines.push(job.company_summary);
    lines.push("");
  }
  if (job.position_summary) {
    lines.push("Position Summary:");
    lines.push(job.position_summary);
    lines.push("");
  }
  if (job.requirements_summary) {
    lines.push("Requirements:");
    lines.push(job.requirements_summary);
    lines.push("");
  }
  if (job.tech_stack) {
    lines.push("Tech Stack:");
    try {
      const techs = JSON.parse(job.tech_stack);
      lines.push(Array.isArray(techs) ? techs.join(", ") : job.tech_stack);
    } catch {
      lines.push(job.tech_stack);
    }
    lines.push("");
  }
  lines.push(`URL: ${job.url || "N/A"}`);
  return lines;
}

// ---------------------------------------------------------------------------
// Status helpers
// ---------------------------------------------------------------------------

export function formatStatus(status: string | null): string {
  if (!status) return "Not applied";
  return status
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

function truncate(s: string, n: number): string {
  if (!s) return "";
  if (s.length <= n) return s;
  return s.slice(0, n - 2) + "..";
}

function fmtDate(d: string | null): string {
  if (!d) return "N/A";
  const dt = new Date(d);
  if (isNaN(dt.getTime())) return "N/A";
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fmtWorkType(w: string | null): string {
  if (!w) return "N/A";
  return w.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function fmtWorkModel(w: string | null): string {
  if (!w) return "N/A";
  return w.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
