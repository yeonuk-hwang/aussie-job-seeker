# Memory: Seek.com.au Job Scraper Implementation

## Current Status: Production Ready ✅

**Last Updated**: 2026-03-30

**Working Features**:
- ✅ Pagination with duplicate detection
- ✅ Network error handling with auto-retry
- ✅ Text-based job detail extraction (5000-8000 chars)
- ✅ Incremental saving & resume capability
- ✅ Anti-rate-limiting measures (4-6s delays)

**Verified Results**:
- 320+ jobs scraped across 4 search URLs
- 100% success rate on search scraping
- ~90% success rate on detail fetching (with retries)

## Quick Start

```bash
# Search only (fast, 1 minute)
cd apps/cli && bun run src/index.ts --no-details <search-url>

# With details (slower, resume capability)
cd apps/cli && bun run src/index.ts <search-url>
```

**Output**: `apps/cli/results/seek-YYYY-MM-DD.json`

## Project Structure

```
job-seeking-helper-node/
├── apps/cli/src/index.ts      # Main scraper
├── packages/core/src/
│   ├── crawler.ts             # SeekCrawler class
│   ├── browser.ts             # Browser context + login
│   └── types.ts               # Job interface
├── results/                   # Scraped data
├── memory.md                  # Development log
└── DEVELOPMENT_LOG.md         # Detailed development history
```

## Data Model

```typescript
interface Job {
  company_name: string | null;     // From search results
  position: string;                // From search results
  url: string;                      // Job URL
  posting_id: string;               // Job ID
  location: string | null;          // Raw: "Adelaide SA"
  detail: string | null;             // Full text (5000-8000 chars)
}
```

The `detail` field contains all information for LLM parsing:
- Company name
- Location (Suburb/City/State)
- Work type (Full time/Contract/Part time)
- Remote status (Remote/Hybrid/On-site)
- Posted date
- Full job description
- Requirements
- Responsibilities

## Key Problems Solved

### 1. Pagination Issues
**Problem**: Only 22 jobs found (expected ~96), infinite loops  
**Solution**: Duplicate detection with `seenJobIds` Set, stop when no new jobs

### 2. Network Errors
**Problem**: `ERR_NETWORK_CHANGED` and timeouts when fetching 100+ jobs  
**Solutions**:
- Auto-retry (up to 2 times) with 5s delay
- Increased timeout from 30s to 60s
- 4-6 second random delays between requests
- Incremental saving (never lose data)

### 3. Complex Data Extraction
**Problem**: Fragile selectors, missing data, complex parsing  
**Solution**: Extract full text from `data-automation="jobDetailsPage"`
- Simpler: Single `detail` field instead of multiple structured fields
- Richer: 5000-8000 chars vs parsed fragments
- Flexible: LLM can extract any field needed

### 4. Rate Limiting
**Problem**: Anti-bot protection triggering after ~30 jobs  
**Solutions**:
- Random delays (4-6 seconds) between requests
- Resume capability for interrupted runs
- `--no-details` flag for fast search-only scraping

## What's in detail Field

Example text structure:
```
DevOps Engineer (AWS | Automation | Platform Operations)
Getz Clinical
Adelaide SA (Remote)
Engineering - Software (Information & Communication Technology)
Full time
Posted 4d ago

About Us: Getz Clinical is an Australian health technology company...

Key Responsibilities:
• Support and maintain AWS cloud infrastructure
• Develop automation scripts using PowerShell
...

Skills & Experience:
• Experience with AWS infrastructure
• PowerShell scripting experience
...
```

All fields (company, location, work type, remote status, posted date, description, requirements, responsibilities) are embedded in this text.

## Known Issues & Workarounds

| Issue | Workaround |
|-------|------------|
| Network errors after 30+ jobs | Use `--no-details` for search, fetch details separately |
| Rate limiting | Run in batches, wait between runs |
| Posted date not always available | Text parsing may find it |
| Some pages timeout | Auto-retry handles most cases |

## Next Steps

- 🔲 LLM parser script to extract structureddata
- 🔲 Batch processing for job details
- 🔲 Database integration (bun:sqlite + Drizzle)
- 🔲 Deduplication across searches
- 🔲 Better error categorization

## Development Log

See `DEVELOPMENT_LOG.md` for:
- Detailed problem descriptions
- Step-by-step solutions
- Code changes with explanations
- Lessons learned
- Future recommendations

## Known Issues

### Location Selector Issue
- `[data-automation="jobLocation"]` can match multiple elements when job has multiple locations
- Fixed by using `.first()` to get the primary location

### Detail Page Structure
Based on actual inspection:
- Job title: `h1` or `[data-automation="job-detail-title"]`
- Location: `[data-automation="job-detail-location"]` (contains remote info like "Melbourne VIC (Remote)")
- Work type: `[data-automation="job-detail-work-type"]` (e.g., "Contract/Temp")
- Description: Find the longest `<section>` element on the page
- Posted date: Regex match on body text for "X days/hours/weeks ago"

### Pagination
- Use `a[aria-label="Next"]` to detect if next page exists
- Need to verify actual pagination behavior

## Project Structure

```
job-seeking-helper-node/
├── apps/
│   └── cli/
│       ├── src/index.ts          # Entry point, uses @aussie-job-seeker/core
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

### Search Results Page
- **Job container**: `article[data-job-id]`
- **Job ID**: `data-job-id` attribute
- **Title**: `a[data-automation="jobTitle"]`
- **Company**: `[data-automation="jobCompany"]`
- **Location**: `[data-automation="jobLocation"]` (can be multiple - use `.first()`)
- **Salary**: `[data-automation="jobSalary"]` (not always present)
- **Link**: `a[href*="/job/"]` with format `/job/{ID}?...`

### Job Detail Page  
- **Title**: `h1` or `[data-automation="job-detail-title"]`
- **Location**: `[data-automation="job-detail-location"]` (includes remote info)
- **Work Type**: `[data-automation="job-detail-work-type"]`
- **Description**: Longest `<section>` element on page
- **Posted Date**: Regex match on body://   - Pattern: `(\d+)\s*(day|days|hour|hours|week|weeks|month|months)\s+ago`
  - Example: "Posted 2 days ago"

### Remote Work Detection
From location text (e.g., "Melbourne VIC (Remote)"):
- Contains "remote" but not "hybrid" → `'fully-remote'`
- Contains "hybrid" → `'hybrid'`
- Otherwise → `'on-site'`

### Work Type Parsing
From work type text (e.g., "Contract/Temp"):
- Contains "full time" or "full-time" → `'full-time'`
- Contains "part time" or "part-time" → `'part-time'`
- Contains "contract" or "temp" → `'contract'`
- Contains "casual" → `'casual'`

## Running the Project

```bash
# Check login status
cd apps/cli && bun run src/index.ts

# Install dependencies for a workspace
bun add <package> --filter @aussie-job-seeker/core
```

## Database Schema (TODO)
Will need tables for:
- Jobs (title, company, location, salary, description, url, posted_date, scraped_date)
- Search queries/keywords
- Scraping history/logs