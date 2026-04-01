import type { BrowserContext, Page } from "playwright-core";
import type { NewProgress } from "../schema";
import type { Platform } from "../types";
import type { SearchUrlRepository, JobRepository } from "../repositories";
import { createBrowserContext } from "../browser";
import { createScraper } from "../scrapers";
import { analyzeJobPosting } from "../llm/analyzer";
import { createLogger } from "./logger.service";

export interface ScrapeResult {
  searchUrlId: number;
  totalFound: number;
  newJobsCount: number;
  savedCount: number;
  errors: string[];
}

export class ScraperService {
  private logger = createLogger("ScraperService");
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private isLoggedIn = false;

  constructor(
    private searchUrlRepo: SearchUrlRepository,
    private jobRepo: JobRepository,
  ) {
    this.logger.info("ScraperService initialized");
  }

  /**
   * Ensure browser context is initialized
   */
  private async ensureBrowser(): Promise<void> {
    if (!this.context) {
      this.logger.info("Initializing browser context");
      this.context = await createBrowserContext();
      const pages = this.context.pages();
      this.page = pages.length > 0 ? pages[0]! : await this.context.newPage();
      this.logger.info("Browser context initialized", { 
        hasExistingPage: pages.length > 0 
      });
      this.isLoggedIn = false; // Reset login state
    }
  }

  /**
   * Check login status (only once per browser session)
   */
  private async ensureLoggedIn(platform: Platform): Promise<void> {
    if (this.isLoggedIn) {
      this.logger.debug("Already logged in, skipping login check");
      return;
    }

    if (!this.page) {
      throw new Error("Browser not initialized");
    }

    this.logger.info("Checking login status");
    const scraper = createScraper(platform, this.page);
    const status = await scraper.checkLoginStatus();
    
    this.logger.info("Login status check completed", { 
      isLoggedIn: status.isLoggedIn, 
      username: status.username 
    });

    if (!status.isLoggedIn) {
      this.logger.error("Not logged in - aborting scrape");
      throw new Error("Not logged in. Please login first.");
    }

    this.isLoggedIn = true;
  }

  async scrapeById(searchUrlId: number): Promise<ScrapeResult> {
    this.logger.info("Starting scrape by ID", { searchUrlId });
    
    const searchUrl = await this.searchUrlRepo.getSearchUrlById(searchUrlId);
    if (!searchUrl) {
      this.logger.error("Search URL not found", { searchUrlId });
      throw new Error(`Search URL with ID ${searchUrlId} not found`);
    }

    this.logger.info("Found search URL to scrape", { 
      searchUrlId, 
      url: searchUrl.url, 
      platform: searchUrl.platform 
    });

    return this.scrapeWithSession(searchUrl.url, searchUrl.platform as Platform, searchUrlId);
  }

  async scrapeByUrl(url: string, platform: Platform = "seek"): Promise<ScrapeResult> {
    this.logger.info("Starting scrape by URL", { url, platform });
    
    // Save or get search URL
    this.logger.debug("Saving/getting search URL record", { url, platform });
    const searchUrlRecord = await this.searchUrlRepo.saveSearchUrl({
      url,
      platform,
    });
    this.logger.info("Search URL record ready", { 
      searchUrlId: searchUrlRecord.id, 
      url, 
      platform 
    });

    return this.scrapeWithSession(url, platform, searchUrlRecord.id!);
  }

  async scrapeAllEnabled(): Promise<ScrapeResult[]> {
    this.logger.info("Starting scrape of all enabled URLs");
    
    const enabledUrls = await this.searchUrlRepo.getEnabledSearchUrls();
    this.logger.info("Found enabled URLs to scrape", { count: enabledUrls.length });

    if (enabledUrls.length === 0) {
      this.logger.info("No enabled URLs to scrape");
      return [];
    }

    // Initialize browser once for all URLs
    await this.ensureBrowser();

    const results: ScrapeResult[] = [];

    for (let i = 0; i < enabledUrls.length; i++) {
      const url = enabledUrls[i]!;
      this.logger.info(`Scraping URL ${i + 1}/${enabledUrls.length}`, { 
        searchUrlId: url.id, 
        url: url.url 
      });

      try {
        const result = await this.scrapeWithSession(
          url.url, 
          url.platform as Platform, 
          url.id!
        );
        results.push(result);
        this.logger.info(`Completed scraping URL ${i + 1}/${enabledUrls.length}`, {
          searchUrlId: url.id,
          totalFound: result.totalFound,
          newJobsCount: result.newJobsCount,
          savedCount: result.savedCount,
          errors: result.errors.length
        });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to scrape URL ${i + 1}/${enabledUrls.length}`, {
          searchUrlId: url.id,
          error: errorMessage
        });
        // Re-throw the error to fail fast
        throw error;
      }
    }

    this.logger.info("Completed scraping all enabled URLs", {
      totalUrls: enabledUrls.length,
      results: results.length
    });

    return results;
  }

  /**
   * Scrape using existing browser session
   */
  private async scrapeWithSession(
    url: string, 
    platform: Platform, 
    searchUrlId: number
  ): Promise<ScrapeResult> {
    this.logger.info("Starting scrape with session", { url, platform, searchUrlId });
    
    const errors: string[] = [];
    
    // Ensure browser is ready
    await this.ensureBrowser();
    await this.ensureLoggedIn(platform);

    if (!this.page) {
      throw new Error("Browser page not available");
    }

    let scrapeSuccessful = false;

    try {
      const scraper = createScraper(platform, this.page);
      
      this.logger.info("Starting search results scraping", { url });
      const result = await scraper.scrapeSearchResults(url);
      
      // Check if scraping had critical errors
      if (result.errors.length > 0) {
        this.logger.warn("Errors during search results scraping", { errors: result.errors });
        // If no jobs were found and there were errors, this is a critical failure
        if (result.jobs.length === 0) {
          const errorMsg = `Failed to scrape jobs: ${result.errors.join(', ')}`;
          this.logger.error(errorMsg);
          throw new Error(errorMsg);
        }
      }
      
      this.logger.info("Search results scraping completed", { 
        totalJobs: result.jobs.length, 
        pagesVisited: result.totalPagesVisited,
        errors: result.errors.length 
      });

      this.logger.info("Loading completed posting IDs", { platform });
      const completedPostingIds = await this.jobRepo.getCompletedPostingIdsByPlatform(platform);
      this.logger.info("Completed posting IDs loaded", { count: completedPostingIds.size });

      const newJobs = result.jobs.filter((j) => !completedPostingIds.has(j.posting_id));
      this.logger.info("Filtered new jobs", { 
        total: result.jobs.length, 
        new: newJobs.length, 
        alreadyCompleted: result.jobs.length - newJobs.length 
      });

      let savedCount = 0;
      for (let i = 0; i < newJobs.length; i++) {
        const job = newJobs[i]!;
        this.logger.info(`Processing job ${i + 1}/${newJobs.length}`, { 
          postingId: job.posting_id,
          company: job.company_name,
          position: job.position
        });

        try {
          this.logger.debug("Fetching job detail", { postingId: job.posting_id });
          const detailResult = await scraper.fetchJobDetail(job.posting_id);

          if (detailResult.detail) {
            this.logger.debug("Job detail fetched", { 
              postingId: job.posting_id, 
              detailLength: detailResult.detail.length 
            });

            this.logger.debug("Analyzing job with LLM", { postingId: job.posting_id });
            const analysis = await analyzeJobPosting(detailResult.detail);
            this.logger.info("LLM analysis completed", { 
              postingId: job.posting_id,
              isFiltered: analysis.isFiltered,
              techStack: analysis.techStack.slice(0, 5)
            });

            this.logger.debug("Saving job with analysis", { postingId: job.posting_id });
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
            this.logger.info("Job saved", { jobId: savedJob.id, postingId: job.posting_id });

            if (savedJob.id) {
              this.logger.debug("Linking job to search URL", { jobId: savedJob.id, searchUrlId });
              await this.jobRepo.linkJobToSearchUrl(savedJob.id, searchUrlId);
              this.logger.debug("Job linked to search URL", { jobId: savedJob.id, searchUrlId });
            }

            savedCount++;
            this.logger.info(`Progress: ${savedCount}/${newJobs.length} jobs saved`, {
              currentJob: i + 1,
              totalJobs: newJobs.length,
              savedCount
            });

            this.logger.debug("Saving progress", { searchUrlId, postingId: job.posting_id });
            await this.searchUrlRepo.saveProgress({
              search_url_id: searchUrlId,
              last_processed_posting_id: job.posting_id,
              completed_count: completedPostingIds.size + savedCount,
              total_count: result.jobs.length,
            } as NewProgress);
            this.logger.debug("Progress saved");
          } else {
            this.logger.warn("No detail fetched for job", { 
              postingId: job.posting_id,
              error: detailResult.error 
            });
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          this.logger.error(`Failed to process job ${i + 1}/${newJobs.length}`, {
            postingId: job.posting_id,
            error: errorMessage
          });
          errors.push(errorMessage);
        }
      }

      scrapeSuccessful = true;

      this.logger.info("Scrape completed", {
        searchUrlId,
        totalFound: result.jobs.length,
        newJobsCount: newJobs.length,
        savedCount,
        errors: errors.length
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
        error: error instanceof Error ? error.message : String(error)
      });
      throw error;
    }
  }

  /**
   * Close browser context
   */
  async close(): Promise<void> {
    if (this.context) {
      this.logger.info("Closing browser context");
      try {
        // Add timeout to context.close() to prevent hanging
        await Promise.race([
          this.context.close(),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Browser context close timeout')), 10000)
          )
        ]);
        this.logger.info("Browser context closed successfully");
      } catch (closeError) {
        this.logger.error("Failed to close browser context", closeError);
        // Don't force exit here, let the caller decide
        throw closeError;
      } finally {
        this.context = null;
        this.page = null;
        this.isLoggedIn = false;
      }
    }
  }
}
