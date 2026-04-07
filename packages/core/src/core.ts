import { getDatabase } from "./db";
import { SQLiteSearchUrlRepository, SQLiteJobRepository } from "./repositories";
import { SearchUrlService, type SearchUrlInput } from "./services/search-url.service";
import { JobService } from "./services/job.service";
import { ScraperService, type ScrapeResult } from "./services/scraper.service";
import { createLogger, Logger } from "./services/logger.service";
import type { SearchUrl, Job } from "./schema";
import { LogLevel } from "./types";
import { Database } from "bun:sqlite";

export interface CoreConfig {
  databasePath: string;
  logLevel?: LogLevel;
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
  private logger: Logger;
  private databasePath: string;

  constructor(config: CoreConfig) {
    // Configure logger first
    if (config.logLevel) {
      Logger.configure({ level: config.logLevel });
    }
    
    this.logger = createLogger("JobSeekerCore");
    this.databasePath = config.databasePath;
    this.logger.info("Initializing JobSeekerCore", { databasePath: config.databasePath });

    this.logger.debug("Creating database connection");
    const db = getDatabase(config.databasePath);
    this.logger.debug("Database connection established");

    this.logger.debug("Creating repositories");
    const searchUrlRepo = new SQLiteSearchUrlRepository(db);
    const jobRepo = new SQLiteJobRepository(db);
    this.logger.debug("Repositories created");

    this.logger.debug("Creating services");
    this.searchUrlService = new SearchUrlService(searchUrlRepo);
    this.jobService = new JobService(jobRepo);
    this.scraperService = new ScraperService(searchUrlRepo, jobRepo);
    this.logger.info("JobSeekerCore initialized successfully");
  }

  // Search URL Management
  async addSearchUrl(input: SearchUrlInput): Promise<SearchUrl> {
    this.logger.info("addSearchUrl called", { url: input.url, title: input.title });
    try {
      const result = await this.searchUrlService.add(input);
      this.logger.info("addSearchUrl completed successfully", { id: result.id });
      return result;
    } catch (error) {
      this.logger.error("addSearchUrl failed", error);
      throw error;
    }
  }

  async listSearchUrls(): Promise<SearchUrlListItem[]> {
    this.logger.info("listSearchUrls called");
    try {
      const result = await this.searchUrlService.list();
      this.logger.info("listSearchUrls completed", { count: result.length });
      return result;
    } catch (error) {
      this.logger.error("listSearchUrls failed", error);
      throw error;
    }
  }

  async toggleSearchUrl(id: number): Promise<SearchUrl | null> {
    this.logger.info("toggleSearchUrl called", { id });
    try {
      const result = await this.searchUrlService.toggle(id);
      this.logger.info("toggleSearchUrl completed", { id, found: result !== null });
      return result;
    } catch (error) {
      this.logger.error("toggleSearchUrl failed", { id, error });
      throw error;
    }
  }

  async deleteSearchUrl(id: number): Promise<boolean> {
    this.logger.info("deleteSearchUrl called", { id });
    try {
      const result = await this.searchUrlService.delete(id);
      this.logger.info("deleteSearchUrl completed", { id, success: result });
      return result;
    } catch (error) {
      this.logger.error("deleteSearchUrl failed", { id, error });
      throw error;
    }
  }

  // Scraping
  async scrape(id: number): Promise<ScrapeResult> {
    this.logger.info("scrape called", { id });
    try {
      const result = await this.scraperService.scrapeById(id);
      this.logger.info("scrape completed", { 
        id, 
        totalFound: result.totalFound,
        newJobs: result.newJobsCount,
        saved: result.savedCount
      });
      return result;
    } catch (error) {
      this.logger.error("scrape failed", { id, error });
      throw error;
    }
  }

  async scrapeAllEnabled(): Promise<ScrapeResult[]> {
    this.logger.info("scrapeAllEnabled called");
    try {
      const results = await this.scraperService.scrapeAllEnabled();
      this.logger.info("scrapeAllEnabled completed", { 
        urlCount: results.length,
        totalSaved: results.reduce((sum, r) => sum + r.savedCount, 0)
      });
      return results;
    } catch (error) {
      this.logger.error("scrapeAllEnabled failed", error);
      throw error;
    }
  }

  // Job Queries
  async listJobs(): Promise<Job[]> {
    this.logger.info("listJobs called");
    try {
      const result = await this.jobService.list();
      this.logger.info("listJobs completed", { count: result.length });
      return result;
    } catch (error) {
      this.logger.error("listJobs failed", error);
      throw error;
    }
  }

  async listJobsBySearchUrl(searchUrlId: number): Promise<Job[]> {
    this.logger.info("listJobsBySearchUrl called", { searchUrlId });
    try {
      const result = await this.jobService.listBySearchUrl(searchUrlId);
      this.logger.info("listJobsBySearchUrl completed", { searchUrlId, count: result.length });
      return result;
    } catch (error) {
      this.logger.error("listJobsBySearchUrl failed", { searchUrlId, error });
      throw error;
    }
  }

  async close(): Promise<void> {
    this.logger.info("close called");
    try {
      await this.scraperService.close();
      this.logger.info("close completed");
    } catch (error) {
      this.logger.error("close failed", error);
      throw error;
    }
  }

  // Raw SQL query - returns jobs matching the query
  async listJobsByQuery(sql: string): Promise<Job[]> {
    this.logger.info("listJobsByQuery called", { sql });
    try {
      const sqlite = new Database(this.databasePath);
      const rows = sqlite.query(sql).all() as Job[];
      sqlite.close();
      this.logger.info("listJobsByQuery completed", { count: rows.length });
      return rows;
    } catch (error) {
      this.logger.error("listJobsByQuery failed", { sql, error });
      throw error;
    }
  }
}

export function createCore(config: CoreConfig): JobSeekerCore {
  return new JobSeekerCore(config);
}
