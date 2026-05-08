import type { SearchUrlService } from "./services/search-url.service";
import type { JobService } from "./services/job.service";
import type { ExcludedCompanyService } from "./services/excluded-company.service";
import type { JobApplicationService } from "./services/job-application.service";
import type { ApplicationStatusService } from "./services/application-status.service";
import type { GeneratedDocService } from "./services/generated-doc.service";
import type { ScraperService } from "./services/scraper.service";
import type { SearchUrl, Job, ExcludedCompany, ApplicationStatus, GeneratedDoc } from "./schema";
import type { SearchUrlInput } from "./services/search-url.service";
import type { ScrapeResult } from "./services/scraper.service";
import { LogLevel } from "./types";
import type { CVGenerator, CVGenerationOptions, CVGenerationResult } from "./cv";
import type { CoverLetterGenerator, CoverLetterGenerationResult } from "./cv";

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

  async update(id: number, input: Partial<SearchUrlInput>): Promise<SearchUrl | null> {
    return this.service.update(id, input);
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

  async listBySearchUrl(searchUrlId: number): Promise<Job[]> {
    return this.service.listBySearchUrl(searchUrlId);
  }

  async getById(id: number): Promise<Job | null> {
    return this.service.getById(id);
  }
}

export class JobApplicationFacade {
  constructor(private service: JobApplicationService) {}

  async listAppliedJobs(): Promise<Job[]> {
    return this.service.listAppliedJobs();
  }

  async getCurrentStatus(jobId: number): Promise<string | null> {
    return this.service.getCurrentStatus(jobId);
  }

  async transitionStatus(
    jobId: number,
    newStatus: string | null,
    notes?: string,
  ): Promise<void> {
    return this.service.transitionStatus(jobId, newStatus, notes);
  }

  async getHistory(jobId: number) {
    return this.service.getHistory(jobId);
  }

  async isApplied(jobId: number): Promise<boolean> {
    return this.service.isApplied(jobId);
  }
}

export class ApplicationStatusFacade {
  constructor(private service: ApplicationStatusService) {}

  async list(): Promise<ApplicationStatus[]> {
    return this.service.list();
  }

  async getByName(name: string): Promise<ApplicationStatus | null> {
    return this.service.getByName(name);
  }

  async add(name: string, displayName?: string): Promise<ApplicationStatus> {
    return this.service.add(name, displayName);
  }

  async remove(name: string): Promise<boolean> {
    return this.service.remove(name);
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

  async scrape(id: number, maxPages?: number): Promise<ScrapeResult> {
    return this.service.scrapeById(id, maxPages);
  }

  async scrapeAllEnabled(maxPages?: number): Promise<ScrapeResult[]> {
    return this.service.scrapeAllEnabled(maxPages);
  }

  async close(): Promise<void> {
    return this.service.close();
  }
}

export class GeneratedDocFacade {
  constructor(private service: GeneratedDocService) {}

  async start(jobId: number, outputDir: string): Promise<GeneratedDoc> {
    return this.service.start(jobId, outputDir);
  }

  async complete(
    id: number,
    cvPdfPath: string,
    cvYamlPath: string,
    coverLetterPdfPath: string,
    coverLetterTypPath: string,
  ): Promise<void> {
    return this.service.complete(id, cvPdfPath, cvYamlPath, coverLetterPdfPath, coverLetterTypPath);
  }

  async fail(id: number, errorMessage: string): Promise<void> {
    return this.service.fail(id, errorMessage);
  }

  async getByJobId(jobId: number): Promise<GeneratedDoc | null> {
    return this.service.getByJobId(jobId);
  }

  async listAll(): Promise<GeneratedDoc[]> {
    return this.service.listAll();
  }

  async deleteById(id: number): Promise<void> {
    return this.service.deleteById(id);
  }

  async deleteByJobId(jobId: number): Promise<void> {
    return this.service.deleteByJobId(jobId);
  }

  async clearAll(): Promise<void> {
    return this.service.clearAll();
  }
}

export interface BothGenerationResult {
  cv: CVGenerationResult;
  coverLetter: CoverLetterGenerationResult;
}

export class CVFacade {
  constructor(
    private generator: CVGenerator,
    private coverLetterGenerator?: CoverLetterGenerator,
  ) {}

  async generate(
    jobId: number,
    options?: CVGenerationOptions,
  ): Promise<CVGenerationResult> {
    return this.generator.generate(jobId, options);
  }

  async generateBoth(
    jobId: number,
    options?: CVGenerationOptions,
  ): Promise<BothGenerationResult> {
    if (!this.coverLetterGenerator) {
      throw new Error("CoverLetterGenerator not configured");
    }
    const [cvResult, coverLetterResult] = await Promise.all([
      this.generator.generate(jobId, options),
      this.coverLetterGenerator.generate(jobId),
    ]);
    return { cv: cvResult, coverLetter: coverLetterResult };
  }

  async generateFromRaw(
    rawDetail: string,
    title: string,
    options?: CVGenerationOptions,
  ): Promise<CVGenerationResult> {
    return this.generator.generateFromRaw(rawDetail, title, options);
  }

  async generateBothFromRaw(
    rawDetail: string,
    title: string,
    options?: CVGenerationOptions,
  ): Promise<BothGenerationResult> {
    if (!this.coverLetterGenerator) {
      throw new Error("CoverLetterGenerator not configured");
    }
    const [cvResult, coverLetterResult] = await Promise.all([
      this.generator.generateFromRaw(rawDetail, title, options),
      this.coverLetterGenerator.generateFromRaw(rawDetail, title),
    ]);
    return { cv: cvResult, coverLetter: coverLetterResult };
  }

  computeOutputDir(job: Job): string {
    return this.generator.computeOutputDir(job);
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
  jobApplicationService: JobApplicationService;
  applicationStatusService: ApplicationStatusService;
  generatedDocService: GeneratedDocService;
  scraperService: ScraperService;
  cvGenerator?: CVGenerator;
  coverLetterGenerator?: CoverLetterGenerator;
  databasePath: string;
}

export class JobSeekerCore {
  urls: SearchUrlFacade;
  jobs: JobFacade;
  excludedCompanies: ExcludedCompanyFacade;
  jobApplications: JobApplicationFacade;
  applicationStatuses: ApplicationStatusFacade;
  generatedDocs: GeneratedDocFacade;
  scraping: ScrapingFacade;
  cv: CVFacade;
  private databasePath: string;

  constructor(deps: CoreDependencies) {
    this.urls = new SearchUrlFacade(deps.searchUrlService);
    this.jobs = new JobFacade(deps.jobService);
    this.excludedCompanies = new ExcludedCompanyFacade(deps.excludedCompanyService);
    this.jobApplications = new JobApplicationFacade(deps.jobApplicationService);
    this.applicationStatuses = new ApplicationStatusFacade(deps.applicationStatusService);
    this.generatedDocs = new GeneratedDocFacade(deps.generatedDocService);
    this.scraping = new ScrapingFacade(deps.scraperService);
    this.cv = deps.cvGenerator
      ? new CVFacade(deps.cvGenerator, deps.coverLetterGenerator)
      : { generate: async () => { throw new Error("CVGenerator not configured"); }, generateBoth: async () => { throw new Error("CVGenerator not configured"); } } as unknown as CVFacade;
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
