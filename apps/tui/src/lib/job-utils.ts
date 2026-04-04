import type { Job } from "@job-seeker/core";

export type ViewMode = "list" | "preview";

export interface VisibleRange {
  start: number;
  end: number;
}

/**
 * Format a job into a single-line display string
 */
export function formatJobLine(job: Job, maxWidth: number = 100): string {
  const platform = (job.platform || "N/A").padEnd(8);
  const company = truncate(job.company_name || "Unknown", 18).padEnd(20);
  const position = truncate(job.position || "N/A", 30).padEnd(32);
  const city = truncate(job.location_city || "N/A", 12).padEnd(14);
  const workType = truncate(formatWorkType(job.work_type), 10).padEnd(12);
  const workModel = truncate(formatWorkModel(job.work_model), 12).padEnd(14);
  const date = formatPostedDate(job.posted_at);

  return `${platform} │ ${company} │ ${position} │ ${city} │ ${workType} │ ${workModel} │ ${date}`;
}

/**
 * Format job as markdown for Neovim display
 */
export function formatJobToMarkdown(job: Job): string {
  const sections: string[] = [];

  // Title
  sections.push(`# ${job.position}`);
  sections.push("");

  // Company
  sections.push(`**Company:** ${job.company_name || "N/A"}`);
  sections.push(`**Platform:** ${job.platform || "N/A"}`);
  sections.push(`**Location:** ${job.location_city || "N/A"}${job.location_suburb ? ` (${job.location_suburb})` : ""}`);
  sections.push(`**Work Type:** ${formatWorkType(job.work_type)}`);
  sections.push(`**Work Model:** ${formatWorkModel(job.work_model)}`);
  sections.push(`**Posted:** ${formatPostedDate(job.posted_at)}`);
  sections.push("");

  // Company Summary
  if (job.company_summary) {
    sections.push("## Company Summary");
    sections.push(job.company_summary);
    sections.push("");
  }

  // Position Summary
  if (job.position_summary) {
    sections.push("## Position Summary");
    sections.push(job.position_summary);
    sections.push("");
  }

  // Requirements
  if (job.requirements_summary) {
    sections.push("## Requirements");
    sections.push(job.requirements_summary);
    sections.push("");
  }

  // Tech Stack
  if (job.tech_stack) {
    try {
      const techs = JSON.parse(job.tech_stack);
      if (Array.isArray(techs) && techs.length > 0) {
        sections.push("## Tech Stack");
        sections.push(techs.map(t => `- ${t}`).join("\n"));
        sections.push("");
      }
    } catch {
      // Ignore parsing errors
    }
  }

  // URL
  sections.push("## Application");
  sections.push(`[Apply Here](${job.url})`);

  return sections.join("\n");
}

/**
 * Calculate visible range for viewport with auto-scroll
 */
export function calculateVisibleRange(
  selectedIndex: number,
  visibleCount: number,
  totalCount: number,
  currentScrollOffset: number = 0
): VisibleRange {
  // If selection is below current viewport, scroll down
  if (selectedIndex >= currentScrollOffset + visibleCount) {
    const newStart = selectedIndex - visibleCount + 1;
    return {
      start: newStart,
      end: Math.min(newStart + visibleCount, totalCount),
    };
  }

  // If selection is above current viewport, scroll up
  if (selectedIndex < currentScrollOffset) {
    return {
      start: selectedIndex,
      end: Math.min(selectedIndex + visibleCount, totalCount),
    };
  }

  // Selection is within viewport, keep current scroll
  return {
    start: currentScrollOffset,
    end: Math.min(currentScrollOffset + visibleCount, totalCount),
  };
}

/**
 * Truncate text to max length
 */
function truncate(str: string, maxLength: number): string {
  if (!str) return "";
  if (str.length <= maxLength) return str;
  return str.slice(0, maxLength - 3) + "...";
}

/**
 * Format posted_at date (YYYY-MM-DD format) to string
 */
function formatPostedDate(postedAt: string | null): string {
  if (!postedAt) return "N/A";
  // posted_at is in YYYY-MM-DD format
  const date = new Date(postedAt);
  if (isNaN(date.getTime())) return "N/A";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/**
 * Format work type for display
 */
function formatWorkType(workType: string | null): string {
  if (!workType) return "N/A";
  return workType
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Format work model for display
 */
function formatWorkModel(workModel: string | null): string {
  if (!workModel) return "N/A";
  return workModel
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
