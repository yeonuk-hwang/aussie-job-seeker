import type { ScraperResult, JobDetailResult } from '../types';
import { LogLevel, type LogEntry } from '../types';

export class LoggerService {
  private logs: LogEntry[] = [];

  log(level: LogLevel, category: string, message: string, data?: any): void {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      data,
    };
    
    this.logs.push(entry);
    this.printLog(entry);
  }

  private printLog(entry: LogEntry): void {
    console.log(`[${entry.timestamp}] [${entry.level}] [${entry.category}] ${entry.message}`);
    if (entry.data) {
      console.log(JSON.stringify(entry.data, null, 2));
    }
  }

  logScrapingResult(result: ScraperResult): void {
    this.log(LogLevel.INFO, 'Scraping', `Scraping result`, {
      total_jobs: result.jobs.length,
      pages_visited: result.totalPagesVisited,
      errors: result.errors.length,
    });
  }

  logDetailFetch(postingId: string, result: JobDetailResult): void {
    this.log(LogLevel.INFO, 'Detail', `Detail fetched`, {
      posting_id: postingId,
      detail_length: result.detail?.length,
      has_error: result.error !== undefined,
    });
  }

  logProgress(current: number, total: number, postingId: string): void {
    this.log(LogLevel.INFO, 'Progress', `Processing job ${current}/${total}`, {
      posting_id: postingId,
      percentage: Math.round((current / total) * 100),
    });
  }

  getLogs(): LogEntry[] {
    return this.logs;
  }

  clearLogs(): void {
    this.logs = [];
  }
}