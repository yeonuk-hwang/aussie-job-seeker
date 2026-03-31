// Database
export { getDatabase, schema } from './src/db';

// Types from schema (inferred from Drizzle)
export type { 
  Job, 
  NewJob,
  JobAnalysis,
  NewJobAnalysis,
  SearchUrl,
  NewSearchUrl,
  JobSearchUrl,
  NewJobSearchUrl,
  Progress,
  NewProgress,
} from './src/schema';

// Types from types.ts
export type { 
  ScraperOptions, 
  ScraperResult, 
  JobDetailResult,
  LogEntry,
  Platform,
} from './src/types';
export { LogLevel } from './src/types';

// Browser
export { createBrowserContext } from './src/browser';

// Config
export { config } from './src/config';

// Scrapers
export { createScraper, SeekScraper } from './src/scrapers';
export type { BaseScraper } from './src/scrapers';

// Repository
export { JobRepository, JobAnalysisRepository, SearchUrlRepository } from './src/repositories';

// Services
export { LoggerService } from './src/services';

// Runner
export { scrape } from './src/runner';