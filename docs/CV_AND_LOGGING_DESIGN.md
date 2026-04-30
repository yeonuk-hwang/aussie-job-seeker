# CV Generation Pipeline & Structured Logging — Design Document

> Status: Implemented  
> Date: 2026-04-28  
> Author: AI Agent (OpenCode)

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [CV Generation Pipeline](#2-cv-generation-pipeline)
   - 2.1 [Architecture Overview](#21-architecture-overview)
   - 2.2 [Design Decisions](#22-design-decisions)
   - 2.3 [Pipeline Flow](#23-pipeline-flow)
   - 2.4 [LLM Strategy](#24-llm-strategy)
   - 2.5 [Output Structure](#25-output-structure)
3. [Structured Logging System](#3-structured-logging-system)
   - 3.1 [Problem with the Old Logger](#31-problem-with-the-old-logger)
   - 3.2 [New Architecture](#32-new-architecture)
   - 3.3 [Monorepo Logging Strategy](#33-monorepo-logging-strategy)
   - 3.4 [Log Transports](#34-log-transports)
   - 3.5 [Best Practices Applied](#35-best-practices-applied)
4. [File Structure](#4-file-structure)
5. [Testing Strategy](#5-testing-strategy)
6. [Future Work](#6-future-work)

---

## 1. Executive Summary

This document records the design decisions, architecture, and best practices applied when implementing two major features:

1. **CV Generation Pipeline** — Automated CV tailoring using LLM + RenderCV
2. **Structured Logging System** — Replacing ad-hoc string logging with a transport-based structured logger

Both features follow the project's existing monorepo architecture (`packages/core` for domain logic, `apps/*` for UI layers) and maintain backward compatibility where possible.

---

## 2. CV Generation Pipeline

### 2.1 Architecture Overview

```
┌─────────────┐     ┌─────────────────────────────┐     ┌──────────────┐
│  apps/cli   │────▶│    packages/core            │────▶│  External    │
│  or TUI     │     │                             │     │  Tools       │
└─────────────┘     │  ┌─────────────────────┐    │     └──────────────┘
                    │  │  CVGenerator        │    │           │
                    │  │                     │    │           ▼
                    │  │  1. Fetch job       │    │     ┌──────────┐
                    │  │  2. Parse profile   │    │     │  claude  │
                    │  │  3. Load design     │    │     │  (CLI)   │
                    │  │  4. LLM → sections  │────┼────▶│          │
                    │  │  5. Merge YAML      │    │     └──────────┘
                    │  │  6. rendercv        │────┼────▶│  rendercv│
                    │  │  7. Return paths    │    │     │  (CLI)   │
                    │  └─────────────────────┘    │     └──────────┘
                    └─────────────────────────────┘
```

**Key principle:** `packages/core` contains all domain logic. `apps/cli` and `apps/tui` are thin wrappers that call `core.cv.generate(jobId)`.

### 2.2 Design Decisions

#### Decision 1: Fixed Header + LLM-Generated Sections

| Approach | Pros | Cons |
|---|---|---|
| **Full CV generation** | None significant | High token cost, accuracy risk on static data, update friction |
| **Fixed header + LLM sections** | Low token cost, zero accuracy risk on contact info, easy updates | Same quality for narrative content |

**Chosen:** Fixed header (from `profile.md` YAML frontmatter) + LLM generates only the `sections:` block.

**Rationale:**
- Name, email, phone, LinkedIn never change per job — LLM repeating them wastes tokens and risks typos.
- The `sections:` block (Experience, Projects, Skills) is where all tailoring happens.
- If the user moves or changes email, editing one file updates all future CVs automatically.

#### Decision 2: LLM Outputs Raw YAML (Not Structured JSON)

| Approach | Pros | Cons |
|---|---|---|
| **Zod/JSON schema** | Type-safe, easy to parse | Rigid — LLM optimizes for schema compliance, not persuasiveness |
| **Raw YAML text** | LLM has creative freedom, can add/remove sections per role | Needs validation |

**Chosen:** LLM outputs raw YAML `sections:` block. RenderCV itself validates via Pydantic.

**Rationale:**
- A CV is *creative writing* with structural constraints, not *data extraction*.
- RenderCV's Pydantic models provide excellent error messages (e.g., `experience.0.highlights.0 must be a string`).
- We implement a **retry loop**: validation error → append error to prompt → LLM fixes → re-render.
- The existing `GoogleLLMProvider` (for job analysis) keeps using Zod schemas — different problem, different tool.

#### Decision 3: Claude Code Primary, Anthropic API Fallback

| Priority | Provider | Mechanism | Rationale |
|---|---|---|---|
| 1 | Claude Code | `claude -p "<prompt>" --model sonnet` | Cheapest (no API fees if within subscription), already installed |
| 2 | Anthropic API | `@ai-sdk/anthropic` `generateText()` | Reliable fallback when Claude CLI fails (rate limits, outages) |

**Both use `sonnet` model** to minimize cost while maintaining quality.

#### Decision 4: Profile Data Outside the Repo

| Location | Pros | Cons |
|---|---|---|
| In repo | Version-controlled, self-contained | PII in git history, mixes personal data with code |
| Outside repo (`~/Documents/JobApplications/`) | Privacy, natural mental model, portable | Hard dependency on external path |

**Chosen:** `~/Documents/JobApplications/profile.md` (with `JOB_APPLICATIONS_DIR` env override).

**Rationale:**
- Personal data should not be in version control.
- `profile.md` uses YAML frontmatter for the header and markdown body for the career history — easy to edit without touching code.
- The path is configurable via env var for portability.

### 2.3 Pipeline Flow

```
1. CLI: job-seeker generate-cv <job-id> [--theme theme]
        │
        ▼
2. Fetch job from DB (company, position, raw_detail, platform)
        │
        ▼
3. Parse profile.md → { header (frontmatter), body (markdown) }
        │
        ▼
4. Build prompt: profile body + JD → LLM
        │
        ▼
5. LLM generates ONLY the `sections:` block as YAML text
   (Primary: claude -p, Fallback: anthropic generateText)
        │
        ▼
6. Merge: header + sections + design → full cv.yaml
        │
        ▼
7. Write cv.yaml to output dir
        │
        ▼
8. Execute: rendercv render cv.yaml --output-folder <dir>
        │
        ├──► Success → return { pdfPath, yamlPath, outputDir }
        │
        └──► Validation error → feed error to LLM → retry (max 3)
```

### 2.4 LLM Strategy

**System prompt includes:**
- Complete RenderCV entry type reference (9 types, required/optional fields)
- YAML quoting rules (colon handling)
- Instructions: "Output ONLY the `sections:` block. No `name`, `email`, `headline`."
- Tailoring instructions: "Select and emphasize relevant experience. Omit irrelevant sections."

**User prompt includes:**
- Full `profile.md` body (career history)
- Job description (`raw_detail` from DB)
- Today's date

**Retry loop on validation error:**

```
rendercv fails → capture error message → prompt LLM with fix prompt →
regenerate sections → re-merge → re-render → repeat up to 3 times
```

### 2.5 Output Structure

```
~/Documents/JobApplications/
├── profile.md                          # Source of truth (YAML frontmatter + body)
├── 20260428_FooCorp_Engineer_seek/     # Generated per job — FLAT
│   ├── cv.yaml                         # Full RenderCV input (preserved for editing)
│   ├── Charlie_Hwang_CV.pdf            # All outputs flat in this dir
│   ├── Charlie_Hwang_CV.typ
│   ├── Charlie_Hwang_CV.md
│   ├── Charlie_Hwang_CV.html
│   └── Charlie_Hwang_CV_1.png
└── 20260501_BarCorp_Dev_linkedin/
    └── ...
```

**Why flat?** The user explicitly requested no `rendercv_output/` subfolder. All files in one directory for easy access.

---

## 3. Structured Logging System

### 3.1 Problem with the Old Logger

The previous logger had these issues:

1. **String formatting** — `logger.info("msg", { data })` produced human-readable strings. Impossible to query or aggregate programmatically.
2. **Mixed concerns** — Core packages decided *both* what to log *and* how to format/output it.
3. **No structured context** — Data was flattened into strings, losing type information and nested structure.
4. **Inflexible output** — Console and file were hardcoded. Adding a TUI pane transport would require modifying core.
5. **No timing support** — No built-in way to log operation duration.

### 3.2 New Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         APPLICATION LAYER                            │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────────┐ │
│  │  apps/cli   │  │  apps/tui   │  │  future: web dashboard      │ │
│  │             │  │             │  │                             │ │
│  │ registers:  │  │ registers:  │  │ registers:                  │ │
│  │  Console    │  │  Console    │  │  HTTP transport             │ │
│  │  File       │  │  File       │  │                             │ │
│  │             │  │  TuiPane    │  │                             │ │
│  └──────┬──────┘  └──────┬──────┘  └─────────────┬───────────────┘ │
│         │                │                       │                 │
│         └────────────────┼───────────────────────┘                 │
│                          ▼                                         │
│              ┌─────────────────────┐                               │
│              │  Logger.transports  │  ← shared static registry     │
│              │  (LogTransport[])   │                               │
│              └──────────┬──────────┘                               │
└─────────────────────────┼──────────────────────────────────────────┘
                          │
┌─────────────────────────┼──────────────────────────────────────────┐
│                         ▼                                          │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                    packages/core                              │   │
│  │                                                               │   │
│  │   createLogger("CVGenerator")                                 │   │
│  │      ↓                                                        │   │
│  │   logger.info("CV generated", { jobId: 42, durationMs: 2847 })│   │
│  │      ↓                                                        │   │
│  │   Logger.emit(LogEntry) ──► each transport.write(entry)       │   │
│  │                                                               │   │
│  └─────────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────────┘
```

**Key principle:** Core packages **emit** structured entries. Apps **consume** them by registering transports.

### 3.3 Monorepo Logging Strategy

In a monorepo with `packages/core` + `apps/*`, the biggest question is: *who configures the logger?*

**Anti-patterns to avoid:**

| Anti-pattern | Why it's bad |
|---|---|
| Core imports `console` directly | Apps can't redirect or suppress logs |
| Core configures file paths | CLI and TUI might want different log dirs |
| Each package has its own logger | Inconsistent formats, duplicated code |
| Core depends on a logging library | Adds dependency bloat, version conflicts |

**Our solution — Transport Registry Pattern:**

1. **`packages/core`** defines the `LogTransport` interface and `Logger` class. No external deps.
2. **`packages/core`** exports `Logger`, `LogTransport`, `ConsoleTransport`, `FileTransport`.
3. **`apps/cli`** (or TUI) calls `Logger.addTransport(new ConsoleTransport())` and `Logger.addTransport(new FileTransport(logDir))` at startup.
4. **`packages/core`** services create loggers via `createLogger("Category")` and emit entries. They don't know or care where logs go.

**Benefits:**
- Core is completely agnostic to output medium.
- TUI can register a `TuiTransport` that renders logs in a bottom panel without touching core.
- CLI can add a `--json` flag that switches `ConsoleTransport` to NDJSON mode.
- Test suites can register an `InMemoryTransport` to assert on log contents.

### 3.4 Log Transports

#### ConsoleTransport

```typescript
new ConsoleTransport(json?: boolean)
```

- **Development mode** (`NODE_ENV != production`): Human-readable with ANSI colors
  ```
  [02:10:17.723] [INFO ] [JobService] Retrieved jobs { "count": 969 }
  ```
- **Production mode** (`NODE_ENV == production`): NDJSON (one line per entry)
  ```json
  {"timestamp":"2026-04-28T02:10:17.723Z","level":"INFO","category":"JobService","message":"Retrieved jobs","context":{"count":969}}
  ```

**Why NDJSON in production?** Easy to ship to log aggregators (Datadog, ELK, CloudWatch) via `tail -f | jq` or fluentd.

#### FileTransport

```typescript
new FileTransport(logDir: string, fileName = "app")
```

- Appends one NDJSON line per log entry.
- File name: `{fileName}-{YYYY-MM-DD}.log`
- Silent failure if disk is full — never crashes the app.

#### Custom Transports (Future)

```typescript
class TuiTransport implements LogTransport {
  write(entry: LogEntry): void {
    // Append to a TUI status bar or log pane
    statusBar.setText(`${entry.level}: ${entry.message}`);
  }
}
```

### 3.5 Best Practices Applied

| Practice | Implementation |
|---|---|
| **Structured logging** | Every log is a `LogEntry` object with typed fields |
| **Separation of concerns** | Core emits, apps consume via transports |
| **Contextual logging** | `logger.child({ jobId: 42 })` propagates context to all entries |
| **Operation timing** | `logger.timed("label", asyncFn)` measures and logs duration automatically |
| **Silent transport failures** | Broken transport never crashes the app |
| **Level filtering** | `Logger.setMinLevel(LogLevel.DEBUG)` filters before transport writes |
| **Backward compatibility** | `logger.error("msg", error)` and `logger.error("msg", { context })` both work |
| **No external logging deps** | Zero dependencies — pure TypeScript |
| **JSON-serializable** | All context values are `Record<string, unknown>` — safe for NDJSON |

---

## 4. File Structure

```
packages/core/
├── src/
│   ├── cv/
│   │   ├── cv-generator.ts              # Orchestrator
│   │   ├── profile-loader.ts            # Parse profile.md frontmatter
│   │   ├── merge-cv.ts                  # Merge header + sections + design
│   │   ├── prompts.ts                   # LLM system/user prompts
│   │   ├── ports.ts                     # CVLLMProvider interface
│   │   ├── llm-providers/
│   │   │   ├── claude-code-provider.ts  # Primary LLM
│   │   │   └── anthropic-provider.ts    # Fallback LLM
│   │   └── designs/
│   │       └── engineeringclassic.yaml  # Default theme
│   ├── services/
│   │   └── logger.service.ts            # Structured logger + transports
│   └── types.ts                         # LogEntry, LogTransport, LogLevel
├── tests/
│   ├── cv/
│   │   ├── profile-loader.test.ts
│   │   ├── merge-cv.test.ts
│   │   ├── cv-generator.test.ts
│   │   └── cv-generator-real.test.ts    # Real DB + rendercv
│   └── fixtures/
│       ├── profile.md
│       └── cv-sections-sample.yaml
└── index.ts                             # Exports all public APIs

packages/config/
└── src/
    └── index.ts                         # + cv config, anthropicApiKey

apps/cli/
└── src/
    ├── commands/
    │   └── generate-cv.ts               # CLI command impl
    └── index.ts                         # Wires Logger transports
```

---

## 5. Testing Strategy

| Test Type | Coverage | Notes |
|---|---|---|
| **Unit** | `profile-loader`, `merge-cv` | Mocked filesystem, fixture files |
| **Integration (mocked)** | `cv-generator` with `MockLLMProvider` | No real LLM calls, temp dirs |
| **Integration (real DB)** | `cv-generator-real` with dev SQLite | Uses actual job data, real `rendercv` |
| **Regression** | All existing core tests (58 total) | Logging refactor broke nothing |

**Real integration test flow:**
1. Connects to `~/.local/share/aussie-job-seeker/jobs-dev.sqlite`
2. Fetches first unfiltered job
3. Reads actual `~/Documents/JobApplications/profile.md`
4. Injects mock LLM provider (for deterministic output)
5. Runs `rendercv render` on generated YAML
6. Asserts PDF exists in output directory

---

## 6. Future Work

### 6.1 Cover Letter Generation

RenderCV does not support cover letters. Plan:
- Create `packages/core/src/coverletter/` module
- Use a standalone Typst template (e.g., `modernpro-coverletter` from Typst Universe)
- Compile with `typst compile coverletter.typ`
- Reuse existing: `profile-loader`, LLM providers, output directory logic
- CLI command: `job-seeker generate-coverletter <job-id>`

### 6.2 TUI Integration

- Add `generate-cv` keyboard shortcut in TUI job list
- Register `TuiTransport` for in-app log viewing
- Show progress spinner during LLM + rendercv execution

### 6.3 Enhanced Observability

- Add `metrics.ts` module to track cumulative token usage, API costs
- Expose `/metrics` endpoint or write to a local metrics file
- Alert on repeated fallback usage (indicates Claude CLI instability)

### 6.4 Profile.md Validation

- Add Zod schema for frontmatter validation
- Warn if required fields (name, email) are missing before LLM call

---

## Appendix: Key API Examples

### Generating a CV

```typescript
import { createCore, LogLevel } from "@aussie-job-seeker/core";

const core = createCore({
  databasePath: "/path/to/jobs.sqlite",
  logLevel: LogLevel.DEBUG,
  cv: {
    defaultTheme: "engineeringclassic",
  },
});

const result = await core.cv.generate(42, { theme: "moderncv" });
console.log(result.pdfPath);   // ~/Documents/JobApplications/20260428_.../CV.pdf
console.log(result.yamlPath);  // ~/Documents/JobApplications/20260428_.../cv.yaml
```

### Adding a Custom Transport

```typescript
import { Logger, type LogTransport, type LogEntry } from "@aussie-job-seeker/core";

class SlackTransport implements LogTransport {
  write(entry: LogEntry): void {
    if (entry.level === "ERROR") {
      // send to Slack webhook
    }
  }
}

Logger.addTransport(new SlackTransport());
```

### Using Timed Logging

```typescript
const result = await logger.timed(
  "LLM section generation",
  () => provider.generateSections(profile, jd, company, position),
  { model: "sonnet" }
);
// Logs: "LLM section generation completed (4521ms)" with context
```
