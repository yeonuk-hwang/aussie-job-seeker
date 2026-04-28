import { appendFileSync, mkdirSync } from "fs";
import { join } from "path";
import { LogLevel, type LogEntry, type LogTransport } from "../types";

export type LogContext = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Transports
// ---------------------------------------------------------------------------

/**
 * Console transport — human-readable for development, NDJSON for production.
 */
export class ConsoleTransport implements LogTransport {
  constructor(private json = false) {}

  write(entry: LogEntry): void {
    if (this.json) {
      const line = JSON.stringify(entry);
      if (entry.level === LogLevel.ERROR) {
        console.error(line);
      } else if (entry.level === LogLevel.WARN) {
        console.warn(line);
      } else {
        console.log(line);
      }
      return;
    }

    // Human-readable format
    const ts = entry.timestamp.slice(11, 23); // HH:mm:ss.mmm
    const levelColor = this.colorForLevel(entry.level);
    const reset = "\x1b[0m";

    let msg = `${levelColor}[${ts}] [${entry.level.padEnd(5)}] [${entry.category}]${reset} ${entry.message}`;

    if (entry.context && Object.keys(entry.context).length > 0) {
      msg += ` ${this.dim(JSON.stringify(entry.context))}`;
    }

    if (entry.error) {
      msg += ` \n  ${this.dim(`Error: ${entry.error.message}`)}`;
      if (entry.error.stack) {
        const lines = entry.error.stack.split("\n").slice(1, 4);
        msg += `\n  ${lines.map((l) => this.dim(l.trim())).join("\n  ")}`;
      }
    }

    if (entry.durationMs !== undefined) {
      msg += ` ${this.dim(`(${entry.durationMs}ms)`)}`;
    }

    if (entry.level === LogLevel.ERROR) {
      console.error(msg);
    } else if (entry.level === LogLevel.WARN) {
      console.warn(msg);
    } else {
      console.log(msg);
    }
  }

  private colorForLevel(level: LogLevel): string {
    switch (level) {
      case LogLevel.ERROR:
        return "\x1b[31m"; // red
      case LogLevel.WARN:
        return "\x1b[33m"; // yellow
      case LogLevel.INFO:
        return "\x1b[36m"; // cyan
      case LogLevel.DEBUG:
        return "\x1b[90m"; // gray
      default:
        return "\x1b[0m";
    }
  }

  private dim(text: string): string {
    return `\x1b[90m${text}\x1b[0m`;
  }
}

/**
 * File transport — appends NDJSON lines to a dated log file.
 */
export class FileTransport implements LogTransport {
  private logDir: string;
  private fileName: string;

  constructor(logDir: string, fileName = "app") {
    this.logDir = logDir;
    this.fileName = fileName;
    mkdirSync(logDir, { recursive: true });
  }

  write(entry: LogEntry): void {
    try {
      const date = entry.timestamp.slice(0, 10); // YYYY-MM-DD
      const path = join(this.logDir, `${this.fileName}-${date}.log`);
      appendFileSync(path, JSON.stringify(entry) + "\n");
    } catch {
      // Silently fail if file logging is unavailable — avoid infinite loops
    }
  }
}

// ---------------------------------------------------------------------------
// Logger
// ---------------------------------------------------------------------------

/**
 * Backward-compatible logger configuration.
 * Internally creates transports. Prefer addTransport() for new code.
 */
export interface LoggerConfig {
  level: LogLevel;
  enableConsole: boolean;
  enableFile: boolean;
  logDir: string;
  enableTimestamp: boolean;
}

/**
 * Structured logger.
 *
 * Core packages emit structured entries. Apps (CLI, TUI) register transports
 * that decide where logs go (console, file, TUI pane, etc.).
 */
export class Logger {
  private category: string;
  private context: LogContext;

  private static transports: LogTransport[] = [];
  private static minLevel: LogLevel = LogLevel.INFO;
  private static levelOrder = [
    LogLevel.DEBUG,
    LogLevel.INFO,
    LogLevel.WARN,
    LogLevel.ERROR,
  ];

  constructor(category: string, context: LogContext = {}) {
    this.category = category;
    this.context = context;
  }

  // --- Global transport management ---

  static addTransport(transport: LogTransport): void {
    Logger.transports.push(transport);
  }

  static removeAllTransports(): void {
    Logger.transports = [];
  }

  static setMinLevel(level: LogLevel): void {
    Logger.minLevel = level;
  }

  static getMinLevel(): LogLevel {
    return Logger.minLevel;
  }

  /**
   * Backward-compatible configuration.
   * Creates ConsoleTransport and/or FileTransport internally.
   */
  static configure(config: Partial<LoggerConfig>): void {
    if (config.level !== undefined) {
      Logger.minLevel = config.level;
    }

    if (config.enableConsole) {
      // In production (NODE_ENV=production), output NDJSON; otherwise human-readable
      const isProd =
        (typeof process !== "undefined" && process.env.NODE_ENV === "production") ||
        (typeof Bun !== "undefined" && Bun.env.NODE_ENV === "production");
      Logger.addTransport(new ConsoleTransport(isProd));
    }

    if (config.enableFile && config.logDir) {
      Logger.addTransport(new FileTransport(config.logDir));
    }
  }

  // --- Instance methods ---

  debug(message: string, context?: LogContext): void {
    this.emit(LogLevel.DEBUG, message, context);
  }

  info(message: string, context?: LogContext): void {
    this.emit(LogLevel.INFO, message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.emit(LogLevel.WARN, message, context);
  }

  error(
    message: string,
    errorOrContext?: Error | unknown | LogContext,
    context?: LogContext,
  ): void {
    let errorPayload: LogEntry["error"] | undefined;
    let ctx: LogContext | undefined;

    if (errorOrContext instanceof Error) {
      errorPayload = {
        message: errorOrContext.message,
        stack: errorOrContext.stack,
        name: errorOrContext.name,
      };
      ctx = context;
    } else if (
      errorOrContext !== undefined &&
      typeof errorOrContext === "object" &&
      !(errorOrContext instanceof Error)
    ) {
      // Backward-compat: treat plain object as context, not error
      ctx = errorOrContext as LogContext;
    } else if (errorOrContext !== undefined) {
      errorPayload = { message: String(errorOrContext) };
      ctx = context;
    }

    this.emit(LogLevel.ERROR, message, ctx, errorPayload);
  }

  /**
   * Log a timed operation. Measures duration and includes it in the entry.
   */
  async timed<T>(
    label: string,
    fn: () => Promise<T> | T,
    context?: LogContext,
  ): Promise<T> {
    const start = Date.now();
    try {
      const result = await fn();
      this.emit(LogLevel.INFO, `${label} completed`, context, undefined, Date.now() - start);
      return result;
    } catch (err) {
      this.emit(LogLevel.ERROR, `${label} failed`, context, err instanceof Error ? { message: err.message, stack: err.stack, name: err.name } : { message: String(err) }, Date.now() - start);
      throw err;
    }
  }

  child(context: LogContext): Logger {
    return new Logger(this.category, { ...this.context, ...context });
  }

  withContext(context: LogContext): void {
    this.context = { ...this.context, ...context };
  }

  // --- Private ---

  private shouldLog(level: LogLevel): boolean {
    const currentIndex = Logger.levelOrder.indexOf(Logger.minLevel);
    const messageIndex = Logger.levelOrder.indexOf(level);
    return messageIndex >= currentIndex;
  }

  private emit(
    level: LogLevel,
    message: string,
    context?: LogContext,
    error?: LogEntry["error"],
    durationMs?: number,
  ): void {
    if (!this.shouldLog(level)) return;
    if (Logger.transports.length === 0) return;

    const mergedContext =
      context || Object.keys(this.context).length > 0
        ? { ...this.context, ...(context ?? {}) }
        : undefined;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      category: this.category,
      message,
      ...(mergedContext && Object.keys(mergedContext).length > 0
        ? { context: mergedContext }
        : {}),
      ...(error ? { error } : {}),
      ...(durationMs !== undefined ? { durationMs } : {}),
    };

    for (const transport of Logger.transports) {
      try {
        transport.write(entry);
      } catch {
        // Never let a broken transport crash the app
      }
    }
  }
}

// Global logger instance factory
export function createLogger(category: string, context?: LogContext): Logger {
  return new Logger(category, context);
}
