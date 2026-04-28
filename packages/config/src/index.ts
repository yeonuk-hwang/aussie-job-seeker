import { z } from "zod";
import { join } from "path";
import { homedir } from "os";
import { APP_PATHS } from "./paths";

export { APP_PATHS };

const delayConfigSchema = z.object({
  min: z.number().default(4000),
  max: z.number().default(6000),
});

const defaultJobApplicationsDir = join(
  homedir(),
  "Documents",
  "JobApplications",
);

const configSchema = z.object({
  nodeEnv: z.enum(["development", "production", "test"]).default("development"),
  database: z.object({
    path: z.string(),
  }),
  browser: z.object({
    authSessionDir: z.string(),
    timeout: z.number().default(60000),
    elementTimeout: z.number().default(15000),
    navigationTimeout: z.number().default(45000),
    viewport: z.object({
      width: z.number().default(1920),
      height: z.number().default(1080),
    }),
  }),
  llm: z.object({
    apiKey: z.string().min(1, "GOOGLE_GENERATIVE_AI_API_KEY is required"),
    model: z.string().default("gemini-3.1-flash-lite-preview"),
  }),
  scraping: z.object({
    navigationTimeout: z.number().default(45000),
    elementTimeout: z.number().default(15000),
    defaultMaxPages: z.number().default(10),
    delayBetweenRequests: delayConfigSchema,
    delayPageLoad: delayConfigSchema.default({ min: 2000, max: 4000 }),
    delayPageNavigation: delayConfigSchema.default({ min: 3000, max: 5000 }),
    retry: z.object({
      maxRetries: z.number().default(3),
      retryDelay: z.number().default(5000),
    }),
  }),
  cv: z.object({
    jobApplicationsDir: z.string().default(defaultJobApplicationsDir),
    profilePath: z.string().default(
      join(defaultJobApplicationsDir, "profile.md")
    ),
    defaultTheme: z.string().default("engineeringclassic"),
    maxRendercvRetries: z.number().default(3),
  }).default({}),
  anthropicApiKey: z.string().optional(),
});

export type AppConfig = z.infer<typeof configSchema>;
export type ScraperConfig = AppConfig["scraping"];

function getDefaultDbPath(nodeEnv: string | undefined): string {
  const isProd = nodeEnv === "production";
  const suffix = isProd ? "prod" : "dev";
  return join(APP_PATHS.data, `jobs-${suffix}.sqlite`);
}

function getDefaultAuthDir(): string {
  return join(APP_PATHS.data, "auth-session");
}

function getEnv(key: string): string | undefined {
  // Support both Bun and Node.js environments
  if (typeof Bun !== 'undefined' && Bun.env) {
    return Bun.env[key];
  }
  return process.env[key];
}

export function loadConfig(overrideEnv?: Record<string, string | undefined>): AppConfig {
  const getValue = (key: string) => {
    if (overrideEnv) {
      return overrideEnv[key];
    }
    return getEnv(key);
  };

  try {
    const rawConfig = {
      nodeEnv: getValue('NODE_ENV'),
      database: {
        path: getValue('DB_PATH') || getDefaultDbPath(getValue('NODE_ENV')),
      },
      browser: {
        authSessionDir: getValue('AUTH_SESSION_DIR') || getDefaultAuthDir(),
        timeout: getValue('BROWSER_TIMEOUT') ? parseInt(getValue('BROWSER_TIMEOUT')!, 10) : undefined,
        elementTimeout: getValue('ELEMENT_TIMEOUT') ? parseInt(getValue('ELEMENT_TIMEOUT')!, 10) : undefined,
        viewport: {
          width: getValue('VIEWPORT_WIDTH') ? parseInt(getValue('VIEWPORT_WIDTH')!, 10) : undefined,
          height: getValue('VIEWPORT_HEIGHT') ? parseInt(getValue('VIEWPORT_HEIGHT')!, 10) : undefined,
        },
      },
      llm: {
        apiKey: getValue('GOOGLE_GENERATIVE_AI_API_KEY'),
        model: getValue('GOOGLE_GENERATIVE_AI_MODEL'),
      },
      scraping: {
        navigationTimeout: getValue('NAVIGATION_TIMEOUT') ? parseInt(getValue('NAVIGATION_TIMEOUT')!, 10) : undefined,
        elementTimeout: getValue('ELEMENT_TIMEOUT') ? parseInt(getValue('ELEMENT_TIMEOUT')!, 10) : undefined,
        defaultMaxPages: getValue('MAX_PAGES') ? parseInt(getValue('MAX_PAGES')!, 10) : undefined,
        delayBetweenRequests: {
          min: getValue('DELAY_MIN') ? parseInt(getValue('DELAY_MIN')!, 10) : undefined,
          max: getValue('DELAY_MAX') ? parseInt(getValue('DELAY_MAX')!, 10) : undefined,
        },
        delayPageLoad: {
          min: getValue('DELAY_PAGE_LOAD_MIN') ? parseInt(getValue('DELAY_PAGE_LOAD_MIN')!, 10) : undefined,
          max: getValue('DELAY_PAGE_LOAD_MAX') ? parseInt(getValue('DELAY_PAGE_LOAD_MAX')!, 10) : undefined,
        },
        delayPageNavigation: {
          min: getValue('DELAY_PAGE_NAV_MIN') ? parseInt(getValue('DELAY_PAGE_NAV_MIN')!, 10) : undefined,
          max: getValue('DELAY_PAGE_NAV_MAX') ? parseInt(getValue('DELAY_PAGE_NAV_MAX')!, 10) : undefined,
        },
        retry: {
          maxRetries: getValue('SCRAPE_MAX_RETRIES') ? parseInt(getValue('SCRAPE_MAX_RETRIES')!, 10) : undefined,
          retryDelay: getValue('SCRAPE_RETRY_DELAY') ? parseInt(getValue('SCRAPE_RETRY_DELAY')!, 10) : undefined,
        },
      },
      cv: {
        jobApplicationsDir: getValue('JOB_APPLICATIONS_DIR') || undefined,
        profilePath: getValue('PROFILE_PATH') || undefined,
        defaultTheme: getValue('CV_DEFAULT_THEME') || undefined,
        maxRendercvRetries: getValue('CV_MAX_RETRIES') ? parseInt(getValue('CV_MAX_RETRIES')!, 10) : undefined,
      },
      anthropicApiKey: getValue('ANTHROPIC_API_KEY'),
    };

    return configSchema.parse(rawConfig);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const messages = error.errors.map((e: z.ZodIssue) => `  - ${e.path.join(".")}: ${e.message}`);
      const errorMessage = `Configuration validation failed:\n${messages.join("\n")}`;
      console.error(errorMessage);
      throw new Error(errorMessage);
    }
    
    console.error("Unexpected error during configuration loading:", error);
    throw error instanceof Error ? error : new Error(String(error));
  }
}
