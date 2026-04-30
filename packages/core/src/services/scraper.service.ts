import type { Platform } from "../types";
import type { SearchUrlRepository, JobRepository } from "../repositories";
import type { ScraperConfig } from "@aussie-job-seeker/config";
import { createScraper } from "../scrapers";
import { createLogger } from "./logger.service";
import { BrowserService } from "./browser.service";
import { JobProcessor } from "./job-processor";

export interface ScrapeResult {
  searchUrlId: number;
  totalFound: number;
  newJobsCount: number;
  savedCount: number;
  errors: string[];
}

export class ScraperService {
  private logger = createLogger("ScraperService");

  constructor(
    private searchUrlRepo: SearchUrlRepository,
    private jobRepo: JobRepository,
    private browserService: BrowserService,
    private jobProcessor: JobProcessor,
    private scraperConfig: ScraperConfig,
  ) {
    this.logger.info("ScraperService initialized");
  }

  async scrapeById(searchUrlId: number, maxPages?: number): Promise<ScrapeResult> {
    this.logger.info("Starting scrape by ID", { searchUrlId, maxPages });

    const searchUrl = await this.searchUrlRepo.getSearchUrlById(searchUrlId);
    if (!searchUrl) {
      this.logger.error("Search URL not found", { searchUrlId });
      throw new Error(`Search URL with ID ${searchUrlId} not found`);
    }

    this.logger.info("Found search URL to scrape", {
      searchUrlId,
      url: searchUrl.url,
      platform: searchUrl.platform,
    });

    return this.scrapeWithSession(
      searchUrl.url,
      searchUrl.platform as Platform,
      searchUrlId,
      maxPages,
    );
  }

  async scrapeAllEnabled(maxPages?: number): Promise<ScrapeResult[]> {
    this.logger.info("Starting scrape of all enabled URLs", { maxPages });

    const enabledUrls = await this.searchUrlRepo.getEnabledSearchUrls();
    this.logger.info("Found enabled URLs to scrape", {
      count: enabledUrls.length,
    });

    if (enabledUrls.length === 0) {
      this.logger.info("No enabled URLs to scrape");
      return [];
    }

    await this.browserService.ensureBrowser();

    const results: ScrapeResult[] = [];

    for (let i = 0; i < enabledUrls.length; i++) {
      const url = enabledUrls[i]!;
      this.logger.info(`Scraping URL ${i + 1}/${enabledUrls.length}`, {
        searchUrlId: url.id,
        url: url.url,
      });

      try {
        const result = await this.scrapeWithSession(
          url.url,
          url.platform as Platform,
          url.id!,
          maxPages,
        );
        results.push(result);
        this.logger.info(
          `Completed scraping URL ${i + 1}/${enabledUrls.length}`,
          {
            searchUrlId: url.id,
            totalFound: result.totalFound,
            newJobsCount: result.newJobsCount,
            savedCount: result.savedCount,
            errors: result.errors.length,
          },
        );
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        this.logger.error(
          `Failed to scrape URL ${i + 1}/${enabledUrls.length}`,
          {
            searchUrlId: url.id,
            error: errorMessage,
          },
        );
        throw error;
      }
    }

    this.logger.info("Completed scraping all enabled URLs", {
      totalUrls: enabledUrls.length,
      results: results.length,
    });

    return results;
  }

  private async scrapeWithSession(
    url: string,
    platform: Platform,
    searchUrlId: number,
    maxPages?: number,
  ): Promise<ScrapeResult> {
    this.logger.info("Starting scrape with session", {
      url,
      platform,
      searchUrlId,
      maxPages,
    });

    const errors: string[] = [];

    await this.browserService.ensureBrowser();

    const page = this.browserService.getPage();
    if (!page) {
      throw new Error("Browser page not available");
    }

    const scraper = createScraper(platform, page, this.scraperConfig);
    await this.browserService.ensureLoggedIn(platform, scraper);

    const effectiveMaxPages = Math.min(
      maxPages ?? this.scraperConfig.defaultMaxPages,
      5,
    );

    try {
      this.logger.info("Starting search results scraping", { url, effectiveMaxPages });
      const result = await scraper.scrapeSearchResults(url, {
        maxPages: effectiveMaxPages,
      });

      if (result.errors.length > 0) {
        this.logger.warn("Errors during search results scraping", {
          errors: result.errors,
        });
        if (result.jobs.length === 0) {
          const errorMsg = `Failed to scrape jobs: ${result.errors.join(", ")}`;
          this.logger.error(errorMsg);
          throw new Error(errorMsg);
        }
      }

      this.logger.info("Search results scraping completed", {
        totalJobs: result.jobs.length,
        pagesVisited: result.totalPagesVisited,
        errors: result.errors.length,
      });

      this.logger.info("Loading completed posting IDs", { platform });
      const completedPostingIds =
        await this.jobRepo.getCompletedPostingIdsByPlatform(platform);
      this.logger.info("Completed posting IDs loaded", {
        count: completedPostingIds.size,
      });

      const newJobs = result.jobs.filter(
        (j) => !completedPostingIds.has(j.posting_id),
      );
      this.logger.info("Filtered new jobs", {
        total: result.jobs.length,
        new: newJobs.length,
        alreadyCompleted: result.jobs.length - newJobs.length,
      });

      let savedCount = 0;
      for (let i = 0; i < newJobs.length; i++) {
        const job = newJobs[i]!;
        this.logger.info(`Processing job ${i + 1}/${newJobs.length}`, {
          postingId: job.posting_id,
          company: job.company_name,
          position: job.position,
        });

        const processResult = await this.jobProcessor.process(
          job,
          scraper,
          searchUrlId,
        );

        if (processResult.saved) {
          savedCount++;
          this.logger.info(
            `Progress: ${savedCount}/${newJobs.length} jobs saved`,
            {
              currentJob: i + 1,
              totalJobs: newJobs.length,
              savedCount,
            },
          );
        } else {
          if (processResult.error) {
            errors.push(processResult.error);
          }
        }
      }

      this.logger.info("Scrape completed", {
        searchUrlId,
        totalFound: result.jobs.length,
        newJobsCount: newJobs.length,
        savedCount,
        errors: errors.length,
      });

      return {
        searchUrlId,
        totalFound: result.jobs.length,
        newJobsCount: newJobs.length,
        savedCount,
        errors,
      };
    } catch (error) {
      this.logger.error("Fatal error during scrape", {
        searchUrlId,
        url,
        platform,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async close(): Promise<void> {
    await this.browserService.close();
  }
}
