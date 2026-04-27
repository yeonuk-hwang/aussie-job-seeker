import type { SearchUrlService } from "./services/search-url.service";
import type { JobService } from "./services/job.service";
import type { ScraperService } from "./services/scraper.service";
import type { SearchUrl, Job } from "./schema";
import type { SearchUrlInput } from "./services/search-url.service";
import type { ScrapeResult } from "./services/scraper.service";
import { LogLevel } from "./types";

export { LogLevel };
export type { CoreConfig } from "./di/container";
export { createCore } from "./di/container";

// ---------------------------------------------------------------------------
// Facades
// ---------------------------------------------------------------------------

export class SearchUrlFacade {
  constructor(private service: SearchUrlService) {}

  async add(input: SearchUrlInput): Promise<SearchUrl> {
    return this.service.add(input);
  }

  async list(): Promise<
    Array<{
      id: number;
      title: string | null;
      url: string;
      platform: string;
      enabled: boolean;
      createdAt: Date;
    }>
  > {
    return this.service.list();
  }

  async toggle(id: number): Promise<SearchUrl | null> {
    return this.service.toggle(id);
  }

  async delete(id: number): Promise<boolean> {
    return this.service.delete(id);
  }
}

export class JobFacade {
  constructor(private service: JobService) {}

  async list(): Promise<Job[]> {
    return this.service.list();
  }

  async listBySearchUrl(searchUrlId: number): Promise<Job[]> {
    return this.service.listBySearchUrl(searchUrlId);
  }

  async getById(id: number): Promise<Job | null> {
    return this.service.getById(id);
  }

  async markAsApplied(id: number): Promise<Job | null> {
    return this.service.markAsApplied(id);
  }

  async unmarkApplied(id: number): Promise<Job | null> {
    return this.service.unmarkApplied(id);
  }
}

export class ScrapingFacade {
  constructor(private service: ScraperService) {}

  async scrape(id: number): Promise<ScrapeResult> {
    return this.service.scrapeById(id);
  }

  async scrapeAllEnabled(): Promise<ScrapeResult[]> {
    return this.service.scrapeAllEnabled();
  }

  async close(): Promise<void> {
    return this.service.close();
  }
}

// ---------------------------------------------------------------------------
// Core
// ---------------------------------------------------------------------------

export interface CoreDependencies {
  searchUrlService: SearchUrlService;
  jobService: JobService;
  scraperService: ScraperService;
}

export class JobSeekerCore {
  urls: SearchUrlFacade;
  jobs: JobFacade;
  scraping: ScrapingFacade;

  constructor(deps: CoreDependencies) {
    this.urls = new SearchUrlFacade(deps.searchUrlService);
    this.jobs = new JobFacade(deps.jobService);
    this.scraping = new ScrapingFacade(deps.scraperService);
  }

  async close(): Promise<void> {
    await this.scraping.close();
  }
}
