# AI Agent Harness & Rules (AGENTS.md)

## 1. Tech Stack & Environment

- **Runtime & Tooling:** `Bun` (Strictly NO npm, yarn, pnpm, ts-node, or tsx).
- **Language:** TypeScript.
- **Database:** `bun:sqlite` (Native, synchronous) + Drizzle ORM.
- **Scraping Engine:** `playwright` core executed via `playwright-extra` + `puppeteer-extra-plugin-stealth`.

## 2. Scraping Directives (CRITICAL)

- **NEVER** use standard `playwright.chromium.launch()`.
- **ALWAYS** use `chromium.launchPersistentContext(userDataDir, ...)` from `playwright-extra` with `stealthPlugin()` applied.
- The `userDataDir` MUST point to `path.resolve(process.cwd(), '../../.auth-session')` to utilize the isolated authentication state.
- **Do NOT write automated login functions** (typing emails/passwords). We assume the session is already authenticated manually in the `.auth-session` directory.
- Use robust `Locators` (e.g., `page.locator()`, `getByRole()`) and wait for specific DOM states. Avoid hardcoded `waitForTimeout()` unless strictly necessary for throttling to mimic human behavior.

## 3. Monorepo Rules

- Use `bun add <pkg> --filter <workspace-name>` for dependency management.
- **STRICT FACADE PATTERN:** When writing code in `apps/cli`, you must ONLY import from `@job-scraper/core`. Deep imports (e.g., `import { db } from '@job-scraper/core/src/db'`) are strictly forbidden.
- All domain logic, schema definitions, and DB access must reside inside `packages/core`.

## 4. Execution Protocol

Before generating code, explicitly state which package (`apps/cli` or `packages/core`) you are modifying. Ensure types/interfaces are properly exported via `packages/core/index.ts` if the CLI needs to consume them.
