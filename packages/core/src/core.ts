import type { SearchUrlService } from "./services/search-url.service";
import type { JobService } from "./services/job.service";
import type { ExcludedCompanyService } from "./services/excluded-company.service";
import type { ScraperService } from "./services/scraper.service";
import type { SearchUrl, Job, ExcludedCompany } from "./schema";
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

  async listPassedFilter(): Promise<Job[]> {
    return this.service.listPassedFilter();
  }

  async listApplied(): Promise<Job[]> {
    return this.service.listApplied();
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

  async updateStatus(id: number, status: string | null): Promise<Job | null> {
    return this.service.updateStatus(id, status);
  }
}

export class ExcludedCompanyFacade {
  constructor(private service: ExcludedCompanyService) {}

  async add(companyName: string): Promise<ExcludedCompany> {
    return this.service.add(companyName);
  }

  async remove(id: number): Promise<boolean> {
    return this.service.remove(id);
  }

  async list(): Promise<ExcludedCompany[]> {
    return this.service.list();
  }

  async isExcluded(companyName: string): Promise<boolean> {
    return this.service.isExcluded(companyName);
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

import { Database } from "bun:sqlite";

// ---------------------------------------------------------------------------
// Core
// ---------------------------------------------------------------------------

export interface CoreDependencies {
  searchUrlService: SearchUrlService;
  jobService: JobService;
  excludedCompanyService: ExcludedCompanyService;
  scraperService: ScraperService;
  databasePath: string;
}

export class JobSeekerCore {
  urls: SearchUrlFacade;
  jobs: JobFacade;
  excludedCompanies: ExcludedCompanyFacade;
  scraping: ScrapingFacade;
  private databasePath: string;

  constructor(deps: CoreDependencies) {
    this.urls = new SearchUrlFacade(deps.searchUrlService);
    this.jobs = new JobFacade(deps.jobService);
    this.excludedCompanies = new ExcludedCompanyFacade(deps.excludedCompanyService);
    this.scraping = new ScrapingFacade(deps.scraperService);
    this.databasePath = deps.databasePath;
  }

  async close(): Promise<void> {
    await this.scraping.close();
  }

  // Raw SQL query for advanced usage (CLI list command, etc.)
  async listJobsByQuery(sql: string): Promise<Job[]> {
    const sqlite = new Database(this.databasePath);
    try {
      const rows = sqlite.query(sql).all() as Job[];
      return rows;
    } finally {
      sqlite.close();
    }
  }
}
