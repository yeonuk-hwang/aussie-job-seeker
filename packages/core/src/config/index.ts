import path from "path";
import envPaths from "env-paths";
import { existsSync, mkdirSync } from "fs";

const paths = envPaths("job-seeker", { suffix: "" });

function getAuthSessionDir(): string {
  if (process.env.AUTH_SESSION_DIR) {
    return process.env.AUTH_SESSION_DIR;
  }

  const authDir = path.join(paths.data, "auth-session");

  if (!existsSync(authDir)) {
    mkdirSync(authDir, { recursive: true });
  }

  return authDir;
}

function getDatabasePath(): string {
  if (process.env.DB_PATH) {
    return process.env.DB_PATH;
  }

  const dbPath = path.join(paths.data, "jobs.sqlite");

  // Ensure parent directory exists
  if (!existsSync(paths.data)) {
    mkdirSync(paths.data, { recursive: true });
  }

  return dbPath;
}

export const config = {
  browser: {
    authSessionDir: getAuthSessionDir(),
    timeout: parseInt(process.env.BROWSER_TIMEOUT || "60000"),
    elementTimeout: parseInt(process.env.ELEMENT_TIMEOUT || "15000"),
    viewport: {
      width: parseInt(process.env.VIEWPORT_WIDTH || "1920"),
      height: parseInt(process.env.VIEWPORT_HEIGHT || "1080"),
    },
  },
  scraping: {
    defaultMaxPages: parseInt(process.env.MAX_PAGES || "10"),
    delayBetweenRequests: {
      min: parseInt(process.env.DELAY_MIN || "4000"),
      max: parseInt(process.env.DELAY_MAX || "6000"),
    },
    delayPageLoad: {
      min: parseInt(process.env.DELAY_PAGE_LOAD_MIN || "2000"),
      max: parseInt(process.env.DELAY_PAGE_LOAD_MAX || "4000"),
    },
    delayPageNavigation: {
      min: parseInt(process.env.DELAY_PAGE_NAV_MIN || "3000"),
      max: parseInt(process.env.DELAY_PAGE_NAV_MAX || "5000"),
    },
    retryAttempts: parseInt(process.env.RETRY_ATTEMPTS || "2"),
    retryDelay: parseInt(process.env.RETRY_DELAY || "5000"),
  },
  database: {
    path: getDatabasePath(),
  },
};

