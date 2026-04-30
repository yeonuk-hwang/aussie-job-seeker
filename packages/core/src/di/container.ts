import { join } from "path";
import type { AppConfig, ScraperConfig } from "@aussie-job-seeker/config";
import { APP_PATHS } from "@aussie-job-seeker/config";
import { getDatabase } from "../db";
import {
  SQLiteSearchUrlRepository,
  SQLiteJobRepository,
  SQLiteExcludedCompanyRepository,
  SQLiteJobApplicationRepository,
  SQLiteApplicationStatusRepository,
  SQLiteGeneratedDocRepository,
} from "../repositories";
import { SearchUrlService } from "../services/search-url.service";
import { JobService } from "../services/job.service";
import { ExcludedCompanyService } from "../services/excluded-company.service";
import { JobApplicationService } from "../services/job-application.service";
import { ApplicationStatusService } from "../services/application-status.service";
import { GeneratedDocService } from "../services/generated-doc.service";
import { BrowserService } from "../services/browser.service";
import { JobProcessor } from "../services/job-processor";
import { ScraperService } from "../services/scraper.service";
import { Logger } from "../services/logger.service";
import { JobSeekerCore } from "../core";
import type { LLMProvider } from "../llm";
import { LogLevel } from "../types";
import { CVGenerator, CoverLetterGenerator } from "../cv";

export interface CoreConfig {
  databasePath: string;
  logLevel?: LogLevel;
  enableConsole?: boolean;
  browser?: {
    authSessionDir?: string;
  };
  scraping?: ScraperConfig;
  llmProvider?: LLMProvider;
  cv?: {
    jobApplicationsDir?: string;
    profilePath?: string;
    defaultTheme?: string;
    maxRendercvRetries?: number;
  };
  anthropicApiKey?: string;
}

function getDefaultAuthDir(): string {
  return join(APP_PATHS.data, "auth-session");
}

function getDefaultScrapingConfig(): ScraperConfig {
  return {
    navigationTimeout: 45000,
    elementTimeout: 15000,
    defaultMaxPages: 5,
    delayBetweenRequests: { min: 4000, max: 6000 },
    delayPageLoad: { min: 2000, max: 4000 },
    delayPageNavigation: { min: 3000, max: 5000 },
    retry: { maxRetries: 3, retryDelay: 5000 },
  };
}

function getDefaultLogDir(): string {
  return join(APP_PATHS.data, "logs");
}

export function createCore(
  config: CoreConfig,
  overrides?: {
    searchUrlRepo?: InstanceType<typeof SQLiteSearchUrlRepository>;
    jobRepo?: InstanceType<typeof SQLiteJobRepository>;
    excludedCompanyRepo?: InstanceType<typeof SQLiteExcludedCompanyRepository>;
    jobApplicationRepo?: InstanceType<typeof SQLiteJobApplicationRepository>;
    applicationStatusRepo?: InstanceType<typeof SQLiteApplicationStatusRepository>;
    generatedDocRepo?: InstanceType<typeof SQLiteGeneratedDocRepository>;
    searchUrlService?: SearchUrlService;
    jobService?: JobService;
    excludedCompanyService?: ExcludedCompanyService;
    jobApplicationService?: JobApplicationService;
    applicationStatusService?: ApplicationStatusService;
    generatedDocService?: GeneratedDocService;
    browserService?: BrowserService;
    jobProcessor?: JobProcessor;
    scraperService?: ScraperService;
  },
): JobSeekerCore {
  // Configure logger
  const logConfig: Parameters<typeof Logger.configure>[0] = {
    enableConsole: config.enableConsole ?? true,
    enableFile: true,
    logDir: getDefaultLogDir(),
  };
  if (config.logLevel) {
    logConfig.level = config.logLevel;
  }
  Logger.configure(logConfig);

  const db = getDatabase(config.databasePath);

  const searchUrlRepo =
    overrides?.searchUrlRepo ?? new SQLiteSearchUrlRepository(db);
  const jobRepo =
    overrides?.jobRepo ?? new SQLiteJobRepository(db);
  const excludedCompanyRepo =
    overrides?.excludedCompanyRepo ?? new SQLiteExcludedCompanyRepository(db);
  const jobApplicationRepo =
    overrides?.jobApplicationRepo ?? new SQLiteJobApplicationRepository(db);
  const applicationStatusRepo =
    overrides?.applicationStatusRepo ?? new SQLiteApplicationStatusRepository(db);
  const generatedDocRepo =
    overrides?.generatedDocRepo ?? new SQLiteGeneratedDocRepository(db);

  const searchUrlService =
    overrides?.searchUrlService ?? new SearchUrlService(searchUrlRepo);
  const excludedCompanyService =
    overrides?.excludedCompanyService ?? new ExcludedCompanyService(excludedCompanyRepo);
  const jobService =
    overrides?.jobService ?? new JobService(jobRepo, excludedCompanyRepo);
  const jobApplicationService =
    overrides?.jobApplicationService ?? new JobApplicationService(jobApplicationRepo, jobRepo);
  const applicationStatusService =
    overrides?.applicationStatusService ?? new ApplicationStatusService(applicationStatusRepo);
  const generatedDocService =
    overrides?.generatedDocService ?? new GeneratedDocService(generatedDocRepo);

  const authSessionDir =
    config.browser?.authSessionDir || getDefaultAuthDir();
  const browserService =
    overrides?.browserService ?? new BrowserService(authSessionDir);

  const scrapingConfig = config.scraping ?? getDefaultScrapingConfig();

  const jobProcessor =
    overrides?.jobProcessor ??
    new JobProcessor(jobRepo, config.llmProvider);

  const scraperService =
    overrides?.scraperService ??
    new ScraperService(searchUrlRepo, jobRepo, browserService, jobProcessor, scrapingConfig);

  const cvGenerator = config.cv
    ? new CVGenerator(jobService, {
        jobApplicationsDir: config.cv.jobApplicationsDir || join(APP_PATHS.data, "applications"),
        profilePath: config.cv.profilePath || join(APP_PATHS.data, "profile.md"),
        defaultTheme: config.cv.defaultTheme || "engineeringclassic",
        defaultDesignFile: join(import.meta.dir, "..", "cv", "designs", "design-cv.yaml"),
        maxRetries: config.cv.maxRendercvRetries ?? 3,
        anthropicApiKey: config.anthropicApiKey,
      })
    : undefined;

  const coverLetterGenerator = cvGenerator
    ? new CoverLetterGenerator(jobService, cvGenerator, {
        profilePath: config.cv?.profilePath || join(APP_PATHS.data, "profile.md"),
        maxRetries: config.cv?.maxRendercvRetries ?? 3,
        anthropicApiKey: config.anthropicApiKey,
      })
    : undefined;

  return new JobSeekerCore({
    searchUrlService,
    jobService,
    excludedCompanyService,
    jobApplicationService,
    applicationStatusService,
    generatedDocService,
    scraperService,
    cvGenerator,
    coverLetterGenerator,
    databasePath: config.databasePath,
  });
}
