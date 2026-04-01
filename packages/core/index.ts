// Database
export {
  getDatabase,
  createDatabase,
  createMemoryDatabase,
  schema,
} from "./src/db";

// Types from schema (inferred from Drizzle)
export type {
  Job,
  NewJob,
  SearchUrl,
  NewSearchUrl,
  JobSearchUrl,
  NewJobSearchUrl,
  Progress,
  NewProgress,
  WorkType,
  WorkModel,
  FilterCategory,
} from "./src/schema";

// Types from types.ts
export type {
  ScraperOptions,
  ScraperResult,
  JobDetailResult,
  LogEntry,
  Platform,
} from "./src/types";
export { LogLevel } from "./src/types";

// Browser
export { createBrowserContext } from "./src/browser";

// Config
export { config } from "./src/config";

// Scrapers
export { createScraper, SeekScraper } from "./src/scrapers";
export type { BaseScraper } from "./src/scrapers";

// Repository Interfaces
export * from "./src/repositories";

// Services
export {
  LoggerService,
  SearchUrlWorkflow,
  type SearchUrlInput,
  type SearchUrlListItem,
} from "./src/services";

// Runner
export { scrape } from "./src/runner";

// LLM Analyzer
export {
  analyzeJobPosting,
  JobAnalysisSchema,
  type JobAnalysisResult,
  type FilterCategory as LLMFilterCategory,
  type WorkType as LLMWorkType,
  type WorkModel as LLMWorkModel,
  FilterCategoryEnum,
  WorkTypeEnum,
  WorkModelEnum,
} from "./src/llm/analyzer";
