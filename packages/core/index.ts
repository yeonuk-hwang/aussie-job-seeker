// Core Facade
export {
  JobSeekerCore,
  SearchUrlFacade,
  JobFacade,
  JobApplicationFacade,
  ApplicationStatusFacade,
  ExcludedCompanyFacade,
  ScrapingFacade,
  CVFacade,
} from "./src/core";
export type { CoreConfig, CoreDependencies } from "./src/core";
export { createCore } from "./src/di/container";

// CV Generation
export {
  CVGenerator,
  parseProfile,
  mergeCV,
  GeminiProvider,
  CV_SYSTEM_PROMPT,
  generateCVUserPrompt,
  generateCVFixPrompt,
} from "./src/cv";
export type {
  CVGenerationOptions,
  CVGenerationResult,
  CVLLMProvider,
  ProfileHeader,
  ParsedProfile,
  MergeCVInput,
  CoverLetterGenerationResult,
} from "./src/cv";
export {
  CoverLetterGenerator,
  COVER_LETTER_SYSTEM_PROMPT,
  generateCoverLetterUserPrompt,
  generateCoverLetterFixPrompt,
} from "./src/cv";
export type { BothGenerationResult } from "./src/core";

// Public Types
export type {
  Job,
  SearchUrl,
  NewJob,
  NewSearchUrl,
  ExcludedCompany,
  NewExcludedCompany,
  ApplicationStatus,
  NewApplicationStatus,
  WorkType,
  WorkModel,
  FilterCategory,
  TechStack,
  NewTechStack,
  JobTechStack,
  NewJobTechStack,
} from "./src/schema";

export { LogLevel } from "./src/types";
export type {
  Platform,
  ScraperOptions,
  ScraperResult,
  LogEntry,
  LogTransport,
} from "./src/types";

// Logging
export {
  Logger,
  createLogger,
  ConsoleTransport,
  FileTransport,
} from "./src/services/logger.service";
export type {
  LoggerConfig,
  LogContext,
} from "./src/services/logger.service";

// LLM
export type { LLMProvider } from "./src/llm";
export { GoogleLLMProvider, analyzeJobPosting } from "./src/llm";
export type { JobAnalysisResult } from "./src/llm/schemas";

// Services
export type { ScrapeResult } from "./src/services/scraper.service";
export type { SearchUrlInput } from "./src/services/search-url.service";

// Repositories (for advanced usage / testing)
export type {
  JobRepository,
  SearchUrlRepository,
  ExcludedCompanyRepository,
} from "./src/repositories";
export {
  SQLiteJobRepository,
  SQLiteSearchUrlRepository,
  SQLiteExcludedCompanyRepository,
} from "./src/repositories";

// Scrapers
export { BaseScraper } from "./src/scrapers/base-scraper";
export {
  createScraper,
  registerPlatform,
  listRegisteredPlatforms,
} from "./src/scrapers";
export { SeekScraper } from "./src/scrapers/seek-scraper";
export { LinkedInScraper } from "./src/scrapers/linkedin-scraper";

// Test utilities
export {
  InMemoryJobRepository,
  InMemorySearchUrlRepository,
  InMemoryJobApplicationRepository,
} from "./src/test/in-memory-repositories";
