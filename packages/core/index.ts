// Core Facade - 딱 하나만 export
export { JobSeekerCore, createCore } from "./src/core";
export type { CoreConfig, SearchUrlListItem } from "./src/core";

// Public Types
export type {
  Job,
  SearchUrl,
  NewJob,
  NewSearchUrl,
  WorkType,
  WorkModel,
  FilterCategory,
} from "./src/schema";

export {
  LogLevel,
} from "./src/types";

export type {
  Platform,
  ScraperOptions,
  ScraperResult,
} from "./src/types";

// Service Types
export type { SearchUrlInput } from "./src/services/search-url.service";
export type { ScrapeResult } from "./src/services/scraper.service";

// Query Service
export { loadSavedQueries, getQueryByAlias, listQueryAliases } from "./src/services/query.service";
export type { SavedQuery } from "./src/services/query.service";
