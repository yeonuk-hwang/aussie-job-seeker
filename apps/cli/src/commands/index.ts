import type { JobSeekerCore, Job } from "@job-seeker/core";
import { getQueryByAlias, listQueryAliases } from "@job-seeker/core";
import Table from "cli-table3";
import { spawn } from "child_process";
import { writeFileSync, mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { formatJobLine, formatJobPreview } from "../lib/job-format.js";

interface AddUrlArgs {
  url: string;
  title?: string;
}

export async function addUrl(core: JobSeekerCore, args: AddUrlArgs): Promise<void> {
  const { url, title } = args;
  
  try {
    const result = await core.addSearchUrl({ url, title });
    console.log(`✓ Added search URL:`);
    console.log(`  ID: ${result.id}`);
    console.log(`  URL: ${result.url}`);
    console.log(`  Title: ${result.title || "N/A"}`);
    console.log(`  Platform: ${result.platform}`);
    console.log(`  Enabled: ${result.enabled}`);
  } catch (error) {
    console.error("✗ Failed to add URL:", error);
    process.exit(1);
  }
}

export async function listUrls(core: JobSeekerCore): Promise<void> {
  try {
    const urls = await core.listSearchUrls();
    if (urls.length === 0) {
      console.log("No search URLs found.");
      return;
    }

    console.log(`\nFound ${urls.length} search URL(s):\n`);
    const table = new Table({
      head: ["ID", "Title", "URL", "Platform", "Enabled"],
      style: { head: ["cyan"], border: ["gray"] },
    });

    for (const u of urls) {
      table.push([u.id, u.title || "N/A", u.url, u.platform, u.enabled ? "✓" : "✗"]);
    }
    console.log(table.toString());
  } catch (error) {
    console.error("✗ Failed to list URLs:", error);
    process.exit(1);
  }
}

export async function toggleUrl(core: JobSeekerCore, id: number): Promise<void> {
  try {
    const result = await core.toggleSearchUrl(id);
    if (!result) {
      console.error(`✗ URL with ID ${id} not found`);
      process.exit(1);
    }
    console.log(`✓ Toggled URL ${id}: Enabled = ${result.enabled}`);
  } catch (error) {
    console.error("✗ Failed to toggle URL:", error);
    process.exit(1);
  }
}

export async function deleteUrl(core: JobSeekerCore, ids: number[]): Promise<void> {
  if (ids.length === 0) {
    console.error("✗ No IDs provided");
    process.exit(1);
  }

  try {
    for (const id of ids) {
      const success = await core.deleteSearchUrl(id);
      console.log(success ? `✓ Deleted URL ${id}` : `✗ Failed to delete ${id}`);
    }
  } catch (error) {
    console.error("✗ Failed to delete URL(s):", error);
    process.exit(1);
  }
}

export async function scrape(core: JobSeekerCore, id?: number, ids?: number[]): Promise<void> {
  try {
    if (ids !== undefined && ids.length > 0) {
      for (const targetId of ids) {
        const result = await core.scrape(targetId);
        console.log(`✓ Scraped URL ${targetId}:`);
        console.log(`  Total found: ${result.totalFound}`);
        console.log(`  New jobs: ${result.newJobsCount}`);
        console.log(`  Saved: ${result.savedCount}`);
        if (result.errors.length > 0) {
          console.log(`  Errors: ${result.errors.length}`);
          result.errors.forEach((e) => console.log(`    - ${e}`));
        }
      }
    } else if (id !== undefined) {
      const result = await core.scrape(id);
      console.log(`✓ Scraped URL ${id}:`);
      console.log(`  Total found: ${result.totalFound}`);
      console.log(`  New jobs: ${result.newJobsCount}`);
      console.log(`  Saved: ${result.savedCount}`);
      if (result.errors.length > 0) {
        console.log(`  Errors: ${result.errors.length}`);
        result.errors.forEach((e) => console.log(`    - ${e}`));
      }
    } else {
      const results = await core.scrapeAllEnabled();
      console.log(`✓ Scraped ${results.length} URL(s):`);
      for (const result of results) {
        console.log(`  URL ${result.searchUrlId}: ${result.savedCount}/${result.newJobsCount} jobs saved`);
        if (result.errors.length > 0) {
          console.log(`    Errors: ${result.errors.join(", ")}`);
        }
      }
    }
  } finally {
    await core.close();
  }
}

export async function listJobs(core: JobSeekerCore): Promise<void> {
  try {
    const jobs = await core.listJobs();
    if (jobs.length === 0) {
      console.log("No jobs found.");
      return;
    }

    console.log(`\nFound ${jobs.length} job(s):\n`);
    const table = new Table({
      head: ["ID", "Company", "Position", "Platform", "Filtered"],
      style: { head: ["cyan"], border: ["gray"] },
    });

    for (const job of jobs) {
      table.push([
        job.id,
        job.company_name || "N/A",
        job.position,
        job.platform,
        job.is_filtered ? "✓" : "✗",
      ]);
    }
    console.log(table.toString());
  } catch (error) {
    console.error("✗ Failed to list jobs:", error);
    process.exit(1);
  }
}

export async function applyJob(core: JobSeekerCore, id: number): Promise<void> {
  try {
    const job = await (core as any).jobService.markAsApplied(id);
    if (job) {
      console.log(`✓ Marked job ${id} as applied`);
    } else {
      console.error(`✗ Job ${id} not found`);
    }
  } catch (error) {
    console.error(`✗ Failed to mark job ${id} as applied:`, error);
    process.exit(1);
  }
}

export async function unapplyJob(core: JobSeekerCore, id: number): Promise<void> {
  try {
    const job = await (core as any).jobService.unmarkApplied(id);
    if (job) {
      console.log(`✓ Unmarked job ${id} as applied`);
    } else {
      console.error(`✗ Job ${id} not found`);
    }
  } catch (error) {
    console.error(`✗ Failed to unmark job ${id} as applied:`, error);
    process.exit(1);
  }
}

export async function copyJobDescription(core: JobSeekerCore, id: number): Promise<void> {
  try {
    const job = await (core as any).jobService.getById(id);
    if (!job) {
      console.error(`✗ Job ${id} not found`);
      process.exit(1);
    }

    if (!job.raw_detail) {
      console.error(`✗ Job ${id} has no description`);
      process.exit(1);
    }

    // Determine clipboard command based on platform
    const platform = process.platform;
    let cmd: string;
    let args: string[];

    if (platform === "darwin") {
      cmd = "pbcopy";
      args = [];
    } else {
      // Try wl-copy first (Wayland), then xclip (X11)
      const { spawnSync } = await import("child_process");
      const wlCheck = spawnSync("which", ["wl-copy"], { encoding: "utf-8" });
      if (wlCheck.status === 0) {
        cmd = "wl-copy";
        args = [];
      } else {
        cmd = "xclip";
        args = ["-selection", "clipboard"];
      }
    }

    const { spawn } = await import("child_process");
    const proc = spawn(cmd, args, { stdio: ["pipe", "inherit", "inherit"] });
    proc.stdin.write(job.raw_detail);
    proc.stdin.end();

    console.log(`✓ Copied job ${id} description to clipboard`);
  } catch (error) {
    console.error(`✗ Failed to copy job ${id} description:`, error);
    process.exit(1);
  }
}

export interface ListOptions {
  alias?: string;
  sql?: string;
}

export async function list(core: JobSeekerCore, opts: ListOptions = {}): Promise<void> {
  try {
    let sql: string | null = null;

    if (opts.sql) {
      sql = opts.sql;
    } else if (opts.alias) {
      sql = getQueryByAlias(opts.alias);
      if (!sql) {
        console.error(`✗ Unknown query alias: ${opts.alias}`);
        console.log("Available aliases: " + listQueryAliases().join(", "));
        await core.close();
        process.exit(1);
      }
    }

    if (sql) {
      const jobs = await core.listJobsByQuery(sql);
      await runFzf(jobs, core);
    } else {
      await selectQueryFromFzf(core);
    }
  } catch (error) {
    console.error("✗ Failed to list:", error);
    await core.close();
    process.exit(1);
  }
}

async function selectQueryFromFzf(core: JobSeekerCore): Promise<void> {
  const aliases = listQueryAliases();
  if (aliases.length === 0) {
    console.log("No saved queries found. Use --sql to run a direct query.");
    await core.close();
    return;
  }

  const lines = aliases.map((a) => a);
  const input = lines.join("\n");

  const selected = await runFzfSelect(input);
  if (!selected) {
    await core.close();
    return;
  }

  const sql = getQueryByAlias(selected);
  if (!sql) {
    console.error(`✗ Query not found: ${selected}`);
    await core.close();
    return;
  }

  const jobs = await core.listJobsByQuery(sql);
  await runFzf(jobs, core);
}

function runFzfSelect(input: string): Promise<string | null> {
  return new Promise((resolve) => {
    const fzf = spawn("fzf", ["--prompt=Select query> "], {
      stdio: ["pipe", "pipe", "inherit"],
    });

    fzf.stdin.write(input);
    fzf.stdin.end();

    let output = "";
    fzf.stdout.on("data", (data) => {
      output += data.toString();
    });

    fzf.on("close", (code) => {
      if (code === 0 && output.trim()) {
        resolve(output.trim());
      } else {
        resolve(null);
      }
    });
  });
}

async function runFzf(jobs: Job[], core: JobSeekerCore): Promise<void> {
  if (jobs.length === 0) {
    console.log("No jobs found for this query.");
    await core.close();
    return;
  }

  const lines = jobs.map((job) => {
    const formatted = formatJobLine(job);
    return `${job.id}\t${formatted}\t${job.url}`;  // URL as 3rd field (hidden)
  });
  const input = lines.join("\n");

  // Write job data and preview script to temp dir
  const tempDir = mkdtempSync(join(tmpdir(), "job-list-"));
  const dataFile = join(tempDir, "jobs.json");
  const previewScript = join(tempDir, "preview.ts");

  writeFileSync(dataFile, JSON.stringify(jobs), "utf-8");

  const previewScriptContent = `#!/usr/bin/env bun
import { readFileSync } from "fs";
const jobId = parseInt(process.argv[2] || "0", 10);
const dataFile = process.argv[3];
if (!jobId || !dataFile) { process.exit(0); }
let jobs;
try { jobs = JSON.parse(readFileSync(dataFile, "utf-8")); } catch { process.exit(0); }
const job = jobs.find((j) => j.id === jobId);
if (!job) { console.log("Job not found"); process.exit(0); }
const lines = [];
lines.push("Position: " + (job.position || "N/A"));
lines.push("");
lines.push("Company: " + (job.company_name || "N/A"));
lines.push("Platform: " + (job.platform || "N/A"));
const loc = job.location_city ? job.location_city + (job.location_suburb ? " (" + job.location_suburb + ")" : "") : "N/A";
lines.push("Location: " + loc);
lines.push("Work Type: " + (job.work_type ? job.work_type.replace(/_/g, " ") : "N/A"));
lines.push("Work Model: " + (job.work_model ? job.work_model.replace(/_/g, " ") : "N/A"));
lines.push("Posted: " + (job.posted_at || "N/A"));
lines.push("");
if (job.company_summary) { lines.push("Company Summary:"); lines.push(job.company_summary); lines.push(""); }
if (job.position_summary) { lines.push("Position Summary:"); lines.push(job.position_summary); lines.push(""); }
if (job.requirements_summary) { lines.push("Requirements:"); lines.push(job.requirements_summary); lines.push(""); }
if (job.tech_stack) {
  lines.push("Tech Stack:");
  try { const t = JSON.parse(job.tech_stack); lines.push(Array.isArray(t) ? t.join(", ") : job.tech_stack); } catch { lines.push(job.tech_stack); }
  lines.push("");
}
lines.push("URL: " + (job.url || "N/A"));
console.log(lines.join("\\n"));
`;
  writeFileSync(previewScript, previewScriptContent, "utf-8");

  const openCmd = process.platform === "darwin"
    ? "open"
    : process.platform === "win32"
      ? "start"
      : "xdg-open";

  // Get the CLI path for executing commands
  const cliPath = new URL(import.meta.url).pathname;

  const fzf = spawn(
    "fzf",
    [
      "--delimiter=\\t",
      "--with-nth=2..",
      "--preview", `bun ${previewScript} {1} ${dataFile}`,
      "--preview-window=right:50%:wrap:hidden",
      "--bind=ctrl-/:toggle-preview",
      `--bind=enter:execute-silent(${openCmd} {3} &)`,
      `--bind=ctrl-a:execute-silent(bun ${cliPath} apply {1})`,
      `--bind=ctrl-u:execute-silent(bun ${cliPath} unapply {1})`,
      `--bind=ctrl-y:execute-silent(bun ${cliPath} copy-desc {1})`,
      "--header=Enter:open URL | Ctrl-/:preview | Ctrl-a:apply | Ctrl-u:unapply | Ctrl-y:copy desc | Esc:quit",
      "--prompt=> ",
    ],
    {
      stdio: ["pipe", "pipe", "inherit"],
    },
  );

  fzf.stdin.write(input);
  fzf.stdin.end();

  await new Promise<void>((resolve) => {
    fzf.on("close", () => resolve());
  });

  try {
    rmSync(tempDir, { recursive: true, force: true });
  } catch {
    // ignore
  }

  await core.close();
}
