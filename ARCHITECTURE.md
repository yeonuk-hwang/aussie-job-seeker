# Architecture: Bun-based Job seeker Monorepo

## 1. Overview

This project is a CLI tool designed to scrape job postings from LinkedIn and Seek.com.au, utilizing an LLM to filter out ineligible listings (e.g., those requiring Security Clearance or Citizenship). It leverages `Bun` as the single runtime and implements a robust anti-bot evasion strategy by combining Playwright's bundled Chromium with an isolated, persistent local session directory (`.auth-session`).

## 2. Workspace Structure

```text
/job-seeker-workspace
├── package.json # Bun Workspace Definition
├── .auth-session/ # [Security] Persistent auth state (Git Ignored)
├── packages/
│ └── core/ # [Logic/Data] Core Engine (@job-seeker/core)
│ ├── src/
│ │ ├── schema/ # Job Data Types & Drizzle Schemas
│ │ ├── crawler/ # Playwright-extra Scraping Engine
│ │ ├── llm/ # OpenAI/Claude API Pipeline
│ │ ├── db/ # bun:sqlite Integration
│ │ └── pipeline.ts # Scrape -> Filter -> Store Orchestration
│ └── index.ts # Public API / Facade
└── apps/
└── cli/ # [UI] Execution Layer (@job-seeker/cli)
└── src/index.ts # Invokes core modules
```

## 3. Core System Mechanics

1.  **Isolated Persistent Context:** The system does not interact with the user's main host browser profile. It uses the `.auth-session/` directory as the `userDataDir`. After a single manual login, the system permanently leverages these session cookies to bypass bot detection and login CAPTCHAs.
2.  **Stealth Mode:** Employs `playwright-extra` coupled with `puppeteer-extra-plugin-stealth` to strip the bundled Chromium of typical headless bot fingerprints.
3.  **Facade Pattern:** The `apps/cli` module remains strictly agnostic of internal implementations. It must only interact with the core logic exposed through `packages/core/index.ts`.
