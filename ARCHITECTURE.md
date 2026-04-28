# Architecture: Bun-based Job seeker Monorepo

## 1. Overview

This project is a CLI tool designed to scrape job postings from LinkedIn and Seek.com.au, utilizing an LLM to filter out ineligible listings (e.g., those requiring Security Clearance or Citizenship). It leverages `Bun` as the single runtime and implements a robust anti-bot evasion strategy by combining Playwright's bundled Chromium with an isolated, persistent local session directory (`.auth-session`).

## 2. Workspace Structure

```text
/aussie-job-seeker-workspace
├── package.json          # Bun Workspace Definition
├── .auth-session/        # [Security] Persistent auth state (Git Ignored)
├── packages/
│   ├── config/           # Centralized configuration (Zod + env)
│   └── core/             # [Logic/Data] Core Engine (@aussie-job-seeker/core)
│       ├── src/
│       │   ├── schema/       # Drizzle SQLite schemas
│       │   ├── db/           # bun:sqlite + Drizzle ORM
│       │   ├── repositories/ # Repository interfaces + SQLite implementations
│       │   ├── services/     # Business logic (Browser, JobProcessor, Scraper)
│       │   ├── scrapers/     # Platform-specific scrapers + Registry
│       │   ├── llm/          # LLM Provider abstraction (Port-Adapter)
│       │   ├── di/           # Dependency Injection container
│       │   └── core.ts       # Domain facades (urls, jobs, scraping)
│       ├── index.ts          # Public API exports
│       └── tests/
└── apps/
    ├── cli/                # [UI] CLI Execution Layer (@aussie-job-seeker/cli)
    └── tui/                # [UI] TUI Execution Layer (@aussie-job-seeker/tui) — future
```

## 3. Core Architecture

### 3.1 Namespace Facades

`JobSeekerCore` exposes three domain-specific facades rather than a single flat API surface:

```typescript
const core = createCore(config);
await core.urls.add({ url: "..." });
await core.scraping.scrape(1);
const jobs = await core.jobs.list();
```

| Facade | Responsibility |
|--------|---------------|
| `core.urls` | Search URL CRUD + toggle |
| `core.jobs` | Job listing, application tracking |
| `core.scraping` | Browser-based scraping orchestration |

### 3.2 Dependency Injection

`JobSeekerCore` accepts `CoreDependencies` via its constructor for pure DIP:

```typescript
export interface CoreDependencies {
  searchUrlService: SearchUrlService;
  jobService: JobService;
  scraperService: ScraperService;
}
```

Production code uses the `createCore(config, overrides?)` factory, which wires default SQLite repositories. Tests inject `InMemoryJobRepository` / `InMemorySearchUrlRepository` via the `overrides` parameter without touching the filesystem.

### 3.3 Pipeline Decomposition

Scraping is split into three focused services instead of a single God Object:

| Service | Responsibility |
|---------|---------------|
| `BrowserService` | Playwright context lifecycle + login state |
| `JobProcessor` | Fetch detail → LLM analyze → Save to DB |
| `ScraperService` | Orchestration: iterate URLs, dedupe, aggregate results |

### 3.4 LLM Provider Abstraction

The LLM layer follows the Port-Adapter pattern:

```typescript
export interface LLMProvider {
  analyze(jobDescription: string): Promise<JobAnalysisResult>;
}
```

- `GoogleLLMProvider` — current implementation (Gemini)
- Future: `OpenAILLMProvider`, `FallbackLLMProvider`

### 3.5 Platform Registry

New scraper platforms are registered declaratively:

```typescript
registerPlatform("seek", (page, config) => new SeekScraper(page, config));
```

The `createScraper(platform, page, config)` factory looks up the registry at runtime. No switch-statement modifications are required when adding a new platform.

### 3.6 Configuration

All timeout, delay, and retry values are centralized in `packages/config` and validated by Zod. Scrapers receive `ScraperConfig` via constructor injection; they no longer read `process.env` directly.

## 4. Database

- **Engine:** `bun:sqlite`
- **ORM:** Drizzle ORM
- **Tables:**
  - `jobs` — job postings with LLM analysis fields
  - `search_urls` — saved search URLs per platform
  - `job_search_urls` — M:N join table

## 5. Anti-Bot Strategy

1.  **Isolated Persistent Context:** Uses `.auth-session/` as the `userDataDir`. After a single manual login, session cookies bypass bot detection and CAPTCHAs.
2.  **Stealth Mode:** `playwright-extra` + `puppeteer-extra-plugin-stealth` strips headless fingerprints.

## 6. Security Notes

- Raw SQL query execution (`listJobsByQuery`) has been removed to prevent SQL injection.
- `NODE_TLS_REJECT_UNAUTHORIZED` is no longer forced in code; it is managed exclusively via `.env`.
