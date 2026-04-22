export function formatJobLine(job: {
  applied_at: any;
  platform: string | null;
  company_name: string | null;
  position: string | null;
  location_city: string | null;
  location_suburb: string | null;
  work_type: string | null;
  work_model: string | null;
  posted_at: string | null;
  analyzed_at: any;
}): string {
  const marker = job.applied_at ? "[✓]" : "[ ]";
  const platform = (job.platform || "N/A").padEnd(8);
  const company = truncate(job.company_name || "Unknown", 18).padEnd(20);
  const position = truncate(job.position || "N/A", 30).padEnd(32);
  const city = truncate(job.location_city || "N/A", 12).padEnd(14);
  const workType = truncate(fmtWorkType(job.work_type), 10).padEnd(12);
  const workModel = truncate(fmtWorkModel(job.work_model), 12).padEnd(14);
  const posted = fmtDate(job.posted_at).padEnd(6);
  const analyzed = fmtDate(job.analyzed_at);
  return `${marker} ${platform} │ ${company} │ ${position} │ ${city} │ ${workType} │ ${workModel} │ ${posted} │ ${analyzed}`;
}

export function formatPreview(job: any): string {
  const lines: string[] = [];
  const appliedText = job.applied_at ? `[✓ APPLIED on ${new Date(job.applied_at).toLocaleDateString()}]` : "[ ] Not applied yet";
  lines.push(`${appliedText}  ${job.position || "N/A"}`);
  lines.push("");
  lines.push(`Company: ${job.company_name || "N/A"}`);
  lines.push(`Platform: ${job.platform || "N/A"}`);
  const loc = job.location_city ? `${job.location_city}${job.location_suburb ? ` (${job.location_suburb})` : ""}` : "N/A";
  lines.push(`Location: ${loc}`);
  lines.push(`Work Type: ${job.work_type ? job.work_type.replace(/_/g, " ") : "N/A"}`);
  lines.push(`Work Model: ${job.work_model ? job.work_model.replace(/_/g, " ") : "N/A"}`);
  lines.push(`Posted: ${job.posted_at || "N/A"}`);
  lines.push(`Analyzed: ${job.analyzed_at ? new Date(job.analyzed_at).toLocaleDateString() : "N/A"}`);
  lines.push("");
  if (job.company_summary) { lines.push("Company Summary:"); lines.push(job.company_summary); lines.push(""); }
  if (job.position_summary) { lines.push("Position Summary:"); lines.push(job.position_summary); lines.push(""); }
  if (job.requirements_summary) { lines.push("Requirements:"); lines.push(job.requirements_summary); lines.push(""); }
  if (job.tech_stack) {
    lines.push("Tech Stack:");
    try { const t = JSON.parse(job.tech_stack); lines.push(Array.isArray(t) ? t.join(", ") : job.tech_stack); } catch { lines.push(job.tech_stack); }
    lines.push("");
  }
  lines.push(`URL: ${job.url || "N/A"}`);
  return lines.join("\n");
}

function truncate(s: string, n: number): string {
  return !s ? "" : s.length <= n ? s : s.slice(0, n - 2) + "..";
}

function fmtDate(d: string | null): string {
  if (!d) return "N/A";
  const dt = new Date(d);
  return isNaN(dt.getTime()) ? "N/A" : dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fmtWorkType(w: string | null): string {
  if (!w) return "N/A";
  return w.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function fmtWorkModel(w: string | null): string {
  if (!w) return "N/A";
  return w.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}