export type Platform = "seek" | "linkedin";

export interface ScraperOptions {
  searchUrl?: string;
  maxPages?: number;
}

export interface ScraperResult {
  jobs: Array<{
    company_name: string | null;
    position: string;
    url: string;
    posting_id: string;
    platform: Platform;
  }>;
  totalPagesVisited: number;
  errors: string[];
}

export interface JobDetailResult {
  detail: string | null;
  error?: string;
}

export enum LogLevel {
  INFO = "INFO",
  WARN = "WARN",
  ERROR = "ERROR",
  DEBUG = "DEBUG",
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  category: string;
  message: string;
  data?: any;
}