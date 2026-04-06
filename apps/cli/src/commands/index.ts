import type { JobSeekerCore } from "@job-seeker/core";
import Table from "cli-table3";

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
