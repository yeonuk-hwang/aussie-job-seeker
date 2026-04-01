import { getDatabase } from "./db";
import { SQLiteSearchUrlRepository, SQLiteJobRepository } from "./repositories";
import { SearchUrlService, type SearchUrlInput } from "./services/search-url.service";
import { JobService } from "./services/job.service";
import { ScraperService, type ScrapeResult } from "./services/scraper.service";
import type { SearchUrl, Job } from "./schema";

export interface CoreConfig {
  databasePath: string;
}

export interface SearchUrlListItem {
  id: number;
  title: string | null;
  url: string;
  platform: string;
  enabled: boolean;
  createdAt: Date;
}

export class JobSeekerCore {
  private searchUrlService: SearchUrlService;
  private jobService: JobService;
  private scraperService: ScraperService;

  constructor(config: CoreConfig) {
    const db = getDatabase(config.databasePath);
    const searchUrlRepo = new SQLiteSearchUrlRepository(db);
    const jobRepo = new SQLiteJobRepository(db);

    this.searchUrlService = new SearchUrlService(searchUrlRepo);
    this.jobService = new JobService(jobRepo);
    this.scraperService = new ScraperService(searchUrlRepo, jobRepo);
  }

  // Search URL Management
  async addSearchUrl(input: SearchUrlInput): Promise<SearchUrl> {
    return this.searchUrlService.add(input);
  }

  async listSearchUrls(): Promise<SearchUrlListItem[]> {
    return this.searchUrlService.list();
  }

  async toggleSearchUrl(id: number): Promise<SearchUrl | null> {
    return this.searchUrlService.toggle(id);
  }

  async deleteSearchUrl(id: number): Promise<boolean> {
    return this.searchUrlService.delete(id);
  }

  // Scraping
  async scrape(id: number): Promise<ScrapeResult> {
    return this.scraperService.scrapeById(id);
  }

  async scrapeAllEnabled(): Promise<ScrapeResult[]> {
    return this.scraperService.scrapeAllEnabled();
  }

  // Job Queries
  async listJobs(): Promise<Job[]> {
    return this.jobService.list();
  }

  async listJobsBySearchUrl(searchUrlId: number): Promise<Job[]> {
    return this.jobService.listBySearchUrl(searchUrlId);
  }
}

export function createCore(config: CoreConfig): JobSeekerCore {
  return new JobSeekerCore(config);
}
