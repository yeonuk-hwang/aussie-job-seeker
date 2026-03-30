# Memory: Seek.com.au Job Scraper Implementation

## Project Status

### Completed
- ✅ Browser automation setup with `playwright-extra` + stealth plugin
- ✅ Persistent session storage in `.auth-session/` directory
- ✅ Login state detection via `[data-automation="account name"]` selector
- ✅ Monorepo structure: `@job-seeker/core` and `@job-seeker/cli` packages

### Next Steps
- 🔲 Implement job search/crawling logic for Seek.com.au
- 🔲 Extract job listings data (title, company, location, salary, description, etc.)
- 🔲 Save scraped data to database (bun:sqlite + Drizzle ORM)

## Project Structure

```
job-seeking-helper-node/
├── apps/
│   └── cli/
│       ├── src/index.ts          # Entry point, uses @job-seeker/core
│       └── package.json
├── packages/
│   └── core/
│       ├── src/browser.ts        # Browser context + login check
│       ├── index.ts              # Exports
│       ├── package.json          # playwright-extra, puppeteer-extra-plugin-stealth
│       └── tsconfig.json
├── .auth-session/                # Persistent browser session (gitignored)
├── AGENTS.md                    # AI agent rules
└── package.json                 # Workspace root
```

## Key Implementation Details

### Browser Setup (`packages/core/src/browser.ts`)
```typescript
// Uses playwright-extra with stealth plugin
// Session persisted to ../../.auth-session relative to cwd

const AUTH_SESSION_DIR = path.resolve(process.cwd(), '../../.auth-session');

export async function createBrowserContext(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(AUTH_SESSION_DIR, {
    headless: false,
    viewport: null,
    args: ['--start-maximized'],
  });
}
```

### Login Detection
```typescript
// Logged in: [data-automation="account name"] exists
// Not logged in: [data-automation="sign-in-register"] exists

export async function checkSeekLoginStatus(page: Page): Promise<{ isLoggedIn: boolean; username?: string | undefined }>
```

### Architecture Notes (from AGENTS.md)
- **Runtime:** Bun (NO npm/yarn/pnpm/ts-node/tsx)
- **Database:** bun:sqlite + Drizzle ORM
- **Scraping:** Playwright via playwright-extra + stealthPlugin
- **Monorepo:** Use `bun add <pkg> --filter <workspace-name>`
- **Facade Pattern:** CLI imports ONLY from `@job-scraper/core`, no deep imports

## Seek.com.au DOM Observations

### Logged-in State Elements
- `[data-automation="account name"]` - User account name element (appears when logged in)
- `[data-automation="sign-in-register"]` - Sign in button (appears when NOT logged in)
- `[data-automation="company logo"]` - Seek logo link

### URL Structure (to explore for crawling)
- Search: `https://www.seek.com.au/jobs?keywords=...&location=...`
- Job detail pages: `https://www.seek.com.au/job/...`

## Running the Project

```bash
# Check login status
cd apps/cli && bun run src/index.ts

# Install dependencies for a workspace
bun add <package> --filter @job-seeker/core
```

## Database Schema (TODO)
Will need tables for:
- Jobs (title, company, location, salary, description, url, posted_date, scraped_date)
- Search queries/keywords
- Scraping history/logs