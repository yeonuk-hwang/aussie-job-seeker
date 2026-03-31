import type {
  NewSearchUrl,
  NewProgress,
  NewJob,
  NewJobAnalysis,
} from "./schema";
import type { Platform } from "./types";
import {
  JobRepository,
  JobAnalysisRepository,
  SearchUrlRepository,
} from "./repositories";
import { createBrowserContext } from "./browser";
import { createScraper } from "./scrapers";
import { config } from "./config";
import { getDatabase } from "./db";

export async function scrape(
  url: string,
  platform: Platform = "seek",
): Promise<void> {
  const jobRepo = new JobRepository();
  const analysisRepo = new JobAnalysisRepository();
  const searchUrlRepo = new SearchUrlRepository();

  console.log(`Starting scrape for: ${url}`);

  // Initialize database
  getDatabase();

  // Save search URL
  const searchUrlRecord = await searchUrlRepo.saveSearchUrl({
    url,
    platform,
  });

  const searchUrlId = searchUrlRecord.id;
  if (!searchUrlId) {
    throw new Error("Failed to create/get search URL record");
  }

  // Launch browser and create scraper
  const context = await createBrowserContext();
  const pages = context.pages();
  const page = pages.length > 0 ? pages[0]! : await context.newPage();

  try {
    const scraper = createScraper(platform, page);
    const status = await scraper.checkLoginStatus();

    if (!status.isLoggedIn) {
      console.log("✗ Not logged in. Please login first.");
      return;
    }

    console.log(`✓ Logged in as: ${status.username}\n`);

    // Scrape search results
    const result = await scraper.scrapeSearchResults(url);
    console.log(`Found ${result.jobs.length} jobs total`);

    if (result.errors.length > 0) {
      result.errors.forEach((err: string) => console.error(`Error: ${err}`));
    }

    // Load completed posting IDs for this platform
    const completedPostingIds = await jobRepo.getCompletedPostingIdsByPlatform(platform);
    console.log(`Found ${completedPostingIds.size} completed jobs for platform: ${platform}`);

    // Filter new jobs
    const newJobs = result.jobs.filter(
      (j) => !completedPostingIds.has(j.posting_id),
    );
    console.log(`Processing ${newJobs.length} new jobs`);

    // Process each job
    let successCount = 0;
    for (let i = 0; i < newJobs.length; i++) {
      const job = newJobs[i];
      if (!job) continue;

      console.log(
        `[${i + 1}/${newJobs.length}] Processing ${job.posting_id}...`,
      );

      try {
        const detailResult = await scraper.fetchJobDetail(job.posting_id);

        if (detailResult.detail) {
          // Save job
          const savedJob = await jobRepo.saveJob({
            posting_id: job.posting_id,
            platform: job.platform,
            company_name: job.company_name,
            position: job.position,
            url: job.url,
          } as NewJob);

          // Save analysis
          if (savedJob.id) {
            await jobRepo.linkJobToSearchUrl(savedJob.id, searchUrlId);

            await analysisRepo.saveAnalysis({
              job_id: savedJob.id,
              detail: detailResult.detail,
            } as NewJobAnalysis);
          }

          successCount++;
          console.log(`  ✓ Saved job ${job.posting_id}`);

          // Save progress
          await searchUrlRepo.saveProgress({
            search_url_id: searchUrlId,
            last_processed_posting_id: job.posting_id,
            completed_count: completedPostingIds.size + successCount,
            total_count: result.jobs.length,
          } as NewProgress);

          // Delay between requests
          if (i < newJobs.length - 1) {
            const delay =
              config.scraping.delayBetweenRequests.min +
              Math.random() *
                (config.scraping.delayBetweenRequests.max -
                  config.scraping.delayBetweenRequests.min);
            await new Promise((resolve) => setTimeout(resolve, delay));
          }
        } else {
          console.log(`  ✗ No detail: ${detailResult.error}`);
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`  ✗ Failed: ${message}`);
      }
    }

    console.log(`\n✓ Completed: ${successCount}/${newJobs.length} jobs saved`);
  } finally {
    await context.close();
  }
}

