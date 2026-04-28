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
  DEBUG = "DEBUG",
  INFO = "INFO",
  WARN = "WARN",
  ERROR = "ERROR",
}

/**
 * Structured log entry — every log is a JSON-serializable object.
 */
export interface LogEntry {
  /** ISO 8601 timestamp */
  timestamp: string;
  level: LogLevel;
  /** Component/category that emitted the log (e.g. "CVGenerator") */
  category: string;
  message: string;
  /** Arbitrary structured context data */
  context?: Record<string, unknown>;
  /** Error details when logging an exception */
  error?: {
    message: string;
    stack?: string;
    name?: string;
  };
  /** Optional duration in milliseconds for timed operations */
  durationMs?: number;
}

/**
 * A log transport receives structured entries and decides how to persist them.
 * Apps (CLI, TUI) register transports; core only emits entries.
 */
export interface LogTransport {
  write(entry: LogEntry): void;
}
