import type { drizzle } from "drizzle-orm/bun-sqlite";
import type { NewProgress } from "../schema";
import type { Platform } from "../types";
import type { SearchUrlRepository, JobRepository } from "../repositories";
import { createBrowserContext } from "../browser";
import { createScraper } from "../scrapers";
import { analyzeJobPosting } from "../llm/analyzer";

export interface ScrapeResult {
  searchUrlId: number;
  totalFound: number;
  newJobsCount: number;
  savedCount: number;
  errors: string[];
}

export class ScraperService {
  constructor(
    private searchUrlRepo: SearchUrlRepository,
    private jobRepo: JobRepository,
  ) {}

  async scrapeById(searchUrlId: number): Promise<ScrapeResult> {
    const searchUrl = await this.searchUrlRepo.getSearchUrlById(searchUrlId);
    if (!searchUrl) {
      throw new Error(`Search URL with ID ${searchUrlId} not found`);
    }

    return this.scrape(searchUrl.url, searchUrl.platform as Platform, searchUrlId);
  }

  async scrapeByUrl(url: string, platform: Platform = "seek"): Promise<ScrapeResult> {
    // Save or get search URL
    const searchUrlRecord = await this.searchUrlRepo.saveSearchUrl({
      url,
      platform,
    });

    return this.scrape(url, platform, searchUrlRecord.id!);
  }

  async scrapeAllEnabled(): Promise<ScrapeResult[]> {
    const enabledUrls = await this.searchUrlRepo.getEnabledSearchUrls();
    const results: ScrapeResult[] = [];

    for (const url of enabledUrls) {
      try {
        const result = await this.scrapeById(url.id!);
        results.push(result);
      } catch (error) {
        results.push({
          searchUrlId: url.id!,
          totalFound: 0,
          newJobsCount: 0,
          savedCount: 0,
          errors: [error instanceof Error ? error.message : String(error)],
        });
      }
    }

    return results;
  }

  private async scrape(url: string, platform: Platform, searchUrlId: number): Promise<ScrapeResult> {
    const errors: string[] = [];
    const context = await createBrowserContext();
    const pages = context.pages();
    const page = pages.length > 0 ? pages[0]! : await context.newPage();

    try {
      const scraper = createScraper(platform, page);
      const status = await scraper.checkLoginStatus();

      if (!status.isLoggedIn) {
        throw new Error("Not logged in. Please login first.");
      }

      const result = await scraper.scrapeSearchResults(url);
      const completedPostingIds = await this.jobRepo.getCompletedPostingIdsByPlatform(platform);
      const newJobs = result.jobs.filter((j) => !completedPostingIds.has(j.posting_id));

      let savedCount = 0;
      for (const job of newJobs) {
        try {
          const detailResult = await scraper.fetchJobDetail(job.posting_id);

          if (detailResult.detail) {
            const analysis = await analyzeJobPosting(detailResult.detail);

            const savedJob = await this.jobRepo.saveJobWithAnalysis(
              {
                posting_id: job.posting_id,
                platform: job.platform,
                company_name: job.company_name,
                position: job.position,
                url: job.url,
                raw_detail: detailResult.detail,
              },
              analysis,
            );

            if (savedJob.id) {
              await this.jobRepo.linkJobToSearchUrl(savedJob.id, searchUrlId);
            }

            savedCount++;

            await this.searchUrlRepo.saveProgress({
              search_url_id: searchUrlId,
              last_processed_posting_id: job.posting_id,
              completed_count: completedPostingIds.size + savedCount,
              total_count: result.jobs.length,
            } as NewProgress);
          }
        } catch (error) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }

      return {
        searchUrlId,
        totalFound: result.jobs.length,
        newJobsCount: newJobs.length,
        savedCount,
        errors,
      };
    } finally {
      await context.close();
    }
  }
}
