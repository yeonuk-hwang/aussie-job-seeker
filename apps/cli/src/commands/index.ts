import type { JobSeekerCore, Job } from "@aussie-job-seeker/core";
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
    const result = await core.urls.add({ url, title });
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
    const urls = await core.urls.list();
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
    const result = await core.urls.toggle(id);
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
      const success = await core.urls.delete(id);
      console.log(success ? `✓ Deleted URL ${id}` : `✗ Failed to delete ${id}`);
    }
  } catch (error) {
    console.error("✗ Failed to delete URL(s):", error);
    process.exit(1);
  }
}

export async function scrape(core: JobSeekerCore, id?: number, ids?: number[], maxPages?: number): Promise<void> {
  try {
    if (ids !== undefined && ids.length > 0) {
      for (const targetId of ids) {
        const result = await core.scraping.scrape(targetId, maxPages);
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
      const result = await core.scraping.scrape(id, maxPages);
      console.log(`✓ Scraped URL ${id}:`);
      console.log(`  Total found: ${result.totalFound}`);
      console.log(`  New jobs: ${result.newJobsCount}`);
      console.log(`  Saved: ${result.savedCount}`);
      if (result.errors.length > 0) {
        console.log(`  Errors: ${result.errors.length}`);
        result.errors.forEach((e) => console.log(`    - ${e}`));
      }
    } else {
      const results = await core.scraping.scrapeAllEnabled(maxPages);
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
    const jobs = await core.jobs.list();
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
    await core.jobApplications.transitionStatus(id, "APPLIED");
    console.log(`✓ Marked job ${id} as applied`);
  } catch (error) {
    console.error(`✗ Failed to mark job ${id} as applied:`, error);
    process.exit(1);
  }
}

export async function unapplyJob(core: JobSeekerCore, id: number): Promise<void> {
  try {
    await core.jobApplications.transitionStatus(id, null);
    console.log(`✓ Unmarked job ${id} as applied`);
  } catch (error) {
    console.error(`✗ Failed to unmark job ${id} as applied:`, error);
    process.exit(1);
  }
}

export async function generateCv(core: JobSeekerCore, jobId: number, theme?: string): Promise<void> {
  let docId: number | null = null;

  try {
    console.log(`Generating CV & Cover Letter for job ${jobId}...`);

    // Record generation start in DB so TUI can track progress
    const job = await core.jobs.getById(jobId);
    if (!job) {
      console.error(`✗ Job ${jobId} not found`);
      process.exit(1);
    }
    const outputDir = core.cv.computeOutputDir(job);
    const doc = await core.generatedDocs.start(jobId, outputDir);
    docId = doc.id;

    const result = await core.cv.generateBoth(jobId, { theme });

    // Mark generation as complete
    await core.generatedDocs.complete(
      docId,
      result.cv.pdfPath,
      result.cv.yamlPath,
      result.coverLetter.pdfPath,
      result.coverLetter.typPath,
    );

    console.log("✓ CV generated successfully!");
    console.log(`  Output directory: ${result.cv.outputDir}`);
    console.log(`  YAML file:        ${result.cv.yamlPath}`);
    console.log(`  PDF file:         ${result.cv.pdfPath}`);

    console.log("✓ Cover Letter generated successfully!");
    console.log(`  Typ file:         ${result.coverLetter.typPath}`);
    console.log(`  PDF file:         ${result.coverLetter.pdfPath}`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`✗ Failed to generate docs for job ${jobId}:`, error);

    // Mark generation as failed in DB
    if (docId !== null) {
      try {
        await core.generatedDocs.fail(docId, msg);
      } catch {
        // Ignore DB errors during error handling
      }
    }

    process.exit(1);
  }
}

export async function generateFromFile(core: JobSeekerCore, filePath: string, title: string): Promise<void> {
  try {
    const { readFileSync } = await import("fs");
    const rawDetail = readFileSync(filePath, "utf-8");
    if (!rawDetail.trim()) {
      console.error("✗ File is empty");
      process.exit(1);
    }

    console.log(`Generating CV and Cover Letter from file: ${filePath}`);
    console.log(`Title: ${title}`);

    const result = await core.cv.generateBothFromRaw(rawDetail, title);

    console.log("✓ CV generated successfully!");
    console.log(`  Output directory: ${result.cv.outputDir}`);
    console.log(`  YAML file:        ${result.cv.yamlPath}`);
    console.log(`  PDF file:         ${result.cv.pdfPath}`);

    console.log("✓ Cover Letter generated successfully!");
    console.log(`  Typ file:         ${result.coverLetter.typPath}`);
    console.log(`  PDF file:         ${result.coverLetter.pdfPath}`);
  } catch (error) {
    console.error(`✗ Failed to generate from file ${filePath}:`, error);
    process.exit(1);
  }
}

export async function copyJobDescription(core: JobSeekerCore, id: number): Promise<void> {
  try {
    const job = await core.jobs.getById(id);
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
