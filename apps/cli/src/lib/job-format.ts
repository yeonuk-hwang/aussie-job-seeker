import type { Job } from "@job-seeker/core";

export function formatJobLine(job: Job): string {
  const applied = job.applied_at ? "[✓] " : "[ ] ";
  const platform = (job.platform || "N/A").padEnd(8);
  const company = truncate(job.company_name || "Unknown", 18).padEnd(20);
  const position = truncate(job.position || "N/A", 30).padEnd(32);
  const city = truncate(job.location_city || "N/A", 12).padEnd(14);
  const workType = truncate(formatWorkType(job.work_type), 10).padEnd(12);
  const workModel = truncate(formatWorkModel(job.work_model), 12).padEnd(14);
  const posted = formatPostedDate(job.posted_at).padEnd(6);
  const analyzed = job.analyzed_at ? new Date(job.analyzed_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "N/A";

  return `${applied}${platform} │ ${company} │ ${position} │ ${city} │ ${workType} │ ${workModel} │ ${posted} │ ${analyzed}`;
}

export function formatJobPreview(job: Job): string {
  const lines: string[] = [];
  const appliedText = job.applied_at ? `[✓ APPLIED on ${new Date(job.applied_at).toLocaleDateString()}]` : "[ ] Not applied yet";
  lines.push(`${appliedText} ${job.position || "N/A"}`);
  lines.push("");
  lines.push(`Company: ${job.company_name || "N/A"}`);
  lines.push(`Platform: ${job.platform || "N/A"}`);
  const loc = job.location_city
    ? `${job.location_city}${job.location_suburb ? ` (${job.location_suburb})` : ""}`
    : "N/A";
  lines.push(`Location: ${loc}`);
  lines.push(
    `Work Type: ${job.work_type ? job.work_type.replace(/_/g, " ") : "N/A"}`,
  );
  lines.push(
    `Work Model: ${job.work_model ? job.work_model.replace(/_/g, " ") : "N/A"}`,
  );
  lines.push(`Posted: ${job.posted_at || "N/A"}`);
  lines.push(`Analyzed: ${job.analyzed_at ? new Date(job.analyzed_at).toLocaleDateString() : "N/A"}`);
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
  return lines.join("\n");
}

function truncate(str: string, maxLength: number): string {
  if (!str) return "";
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + "...";
}

function formatPostedDate(postedAt: string | null): string {
  if (!postedAt) return "N/A";
  const date = new Date(postedAt);
  if (isNaN(date.getTime())) return "N/A";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatWorkType(workType: string | null): string {
  if (!workType) return "N/A";
  return workType
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatWorkModel(workModel: string | null): string {
  if (!workModel) return "N/A";
  return workModel
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
