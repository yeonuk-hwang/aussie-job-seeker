import { LogLevel, type LogEntry } from "../types";
import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";

export type LogContext = Record<string, any>;

export interface LoggerConfig {
  level: LogLevel;
  enableConsole: boolean;
  enableFile: boolean;
  logDir: string;
  enableTimestamp: boolean;
}

export class Logger {
  private category: string;
  private context: LogContext;
  private static config: LoggerConfig = {
    level: LogLevel.INFO,
    enableConsole: true,
    enableFile: false,
    logDir: "",
    enableTimestamp: true,
  };

  constructor(category: string, context: LogContext = {}) {
    this.category = category;
    this.context = context;
  }

  static configure(config: Partial<LoggerConfig>): void {
    Logger.config = { ...Logger.config, ...config };
    if (Logger.config.enableFile && Logger.config.logDir) {
      mkdirSync(Logger.config.logDir, { recursive: true });
    }
  }

  static getLevel(): LogLevel {
    return Logger.config.level;
  }

  private shouldLog(level: LogLevel): boolean {
    const levels = [
      LogLevel.DEBUG,
      LogLevel.INFO,
      LogLevel.WARN,
      LogLevel.ERROR,
    ];
    const currentIndex = levels.indexOf(Logger.config.level);
    const messageIndex = levels.indexOf(level);
    return messageIndex >= currentIndex;
  }

  private formatMessage(level: LogLevel, message: string, data?: any): string {
    const parts: string[] = [];

    if (Logger.config.enableTimestamp) {
      parts.push(`[${new Date().toISOString()}]`);
    }

    parts.push(`[${level.padEnd(5)}]`);
    parts.push(`[${this.category}]`);

    if (Object.keys(this.context).length > 0) {
      parts.push(`[${JSON.stringify(this.context)}]`);
    }

    parts.push(message);

    if (data !== undefined) {
      if (typeof data === "object") {
        parts.push("\n" + JSON.stringify(data, null, 2));
      } else {
        parts.push(String(data));
      }
    }

    return parts.join(" ");
  }

  private getLogFilePath(): string {
    const date = new Date().toISOString().split("T")[0];
    const fileName =
      this.category === "ScraperService"
        ? `scrape-${date}.log`
        : `app-${date}.log`;
    return join(Logger.config.logDir, fileName);
  }

  private log(level: LogLevel, message: string, data?: any): void {
    if (!this.shouldLog(level)) return;

    const formatted = this.formatMessage(level, message, data);

    if (Logger.config.enableConsole) {
      if (level === LogLevel.ERROR) {
        console.error(formatted);
      } else if (level === LogLevel.WARN) {
        console.warn(formatted);
      } else {
        console.log(formatted);
      }
    }

    if (Logger.config.enableFile && Logger.config.logDir) {
      try {
        appendFileSync(this.getLogFilePath(), formatted + "\n");
      } catch {
        // Silently fail if file logging is unavailable
      }
    }
  }

  debug(message: string, data?: any): void {
    this.log(LogLevel.DEBUG, message, data);
  }

  info(message: string, data?: any): void {
    this.log(LogLevel.INFO, message, data);
  }

  warn(message: string, data?: any): void {
    this.log(LogLevel.WARN, message, data);
  }

  error(message: string, error?: Error | any): void {
    const errorData =
      error instanceof Error
        ? { message: error.message, stack: error.stack }
        : error;
    this.log(LogLevel.ERROR, message, errorData);
  }

  child(context: LogContext): Logger {
    return new Logger(this.category, { ...this.context, ...context });
  }

  withContext(context: LogContext): void {
    this.context = { ...this.context, ...context };
  }
}

// Global logger instance factory
export function createLogger(category: string, context?: LogContext): Logger {
  return new Logger(category, context);
}
