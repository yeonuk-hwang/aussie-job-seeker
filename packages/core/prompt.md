# Task: Implement LLM Analysis Module for Job Postings

Act as an expert TypeScript backend engineer. Your task is to implement the LLM analysis module inside `packages/core/src/llm/analyzer.ts`. This module will receive the raw HTML/text of a job posting and extract highly structured data for a specific candidate persona.

When you implement the analyzer, you can refer @packages/core/example.md. I have put the two job posting details into the file.

## 1. Tech Stack & Environment (CRITICAL)

- **DO NOT** use the raw `@google/genai` SDK.
- **MUST USE** the Vercel AI SDK (`ai` and `@ai-sdk/google`).
- Use the `generateObject` function to guarantee perfectly typed JSON output.
- Use the `gemini-3.1-flash` model via the Google provider. (the API_KEY is saved in the .env in the name of GEMINI_API_KEY, do not read it, but you can refer it)
- Use `zod` for schema definition.

## 2. Zod Schema Definition

Define and export a Zod schema named `JobAnalysisSchema` with the exact structure below.

1. `companySummary` (string): Brief summary of the company.
2. `positionSummary` (string): Brief summary of the role.
3. `requirementsSummary` (string): Key qualifications and requirements.
4. `techStack` (string[]): Array of specific technologies, languages, or tools (e.g., ["React", "Node.js", "AWS"]). Do not include soft skills.
5. `location` (object):
   - `suburb` (string | null): e.g., Adelaide, Mawson Lakes. Null if not mentioned.
   - `city` (string): e.g., Adelaide, Sydney, Melbourne.
6. `workType` (enum): "FULL_TIME" | "PART_TIME" | "CONTRACT" | "CASUAL"
7. `workModel` (enum): "ON_SITE" | "HYBRID" | "FULLY_REMOTE"
8. `isFiltered` (boolean): `true` if ANY of the rejection conditions are met based on the System Prompt.
9. `filterCategory` (enum | null): If `isFiltered` is true, it MUST be exactly one of:
   - `"CITIZENSHIP_OR_PR"`: Strictly requires Australian Citizenship or PR.
   - `"REQUIRES_WORKING_RIGHTS"`: Requires existing working rights/visa, or explicitly states no sponsorship available.
   - `"SECURITY_CLEARANCE"`: Requires an Australian Security Clearance.
    - `"LOCATION_MODEL"`: Located outside Adelaide, Sydney, and Melbourne AND is not Fully Remote.
     If `isFiltered` is false, return `null`.
10. `filterExplanation` (string | null): Detailed explanation quoting the JD on why it was filtered. If false, `null`.

## 3. System Prompt

Include the following exact string as a constant and pass it to the `system` parameter of `generateObject`:

```typescript
const SYSTEM_PROMPT = `
You are an expert IT technical recruiter and immigration consultant based in Australia.
Your task is to analyze job descriptions and extract structured data for a Software Engineer candidate who lives in Adelaide, South Australia, but CURRENTLY HAS NO AUSTRALIAN WORKING RIGHTS (NOT a Citizen, NOT a Permanent Resident, and does NOT hold any working visa). The candidate REQUIRES VISA SPONSORSHIP.

CRITICAL FILTERING RULES (isFiltered & filterCategory):
You must evaluate the job description with extreme strictness. Set 'isFiltered' to true and assign the appropriate 'filterCategory' if ANY of the following apply:

1. CITIZENSHIP_OR_PR: The job explicitly states that the applicant MUST be an "Australian Citizen" or hold "Permanent Residency (PR)".
2. REQUIRES_WORKING_RIGHTS: The job states the candidate must have "Existing Australian Working Rights", "Valid Working Visa", or explicitly mentions "No sponsorship available" / "Only candidates with full working rights will be considered". (Note: Since the candidate needs sponsorship, any job that does not consider unsponsored candidates falls here).
3. SECURITY_CLEARANCE: The job mentions requiring a Security Clearance (e.g., NV1, NV2, Baseline, TSPV, AGSVA).
4. LOCATION_MODEL: The job is located outside of Adelaide, Sydney, and Melbourne (e.g., Brisbane, Perth, Canberra) AND requires the candidate to be "On-Site" or "Hybrid". Jobs in Adelaide, Sydney, or Melbourne are allowed for any work model. Only allow jobs outside these three cities if they are strictly "Fully Remote".

EXTRACTION GUIDELINES:
- Be concise but highly informative in your summaries.
- For 'techStack', extract specific nouns.
- If a piece of information is completely missing from the text, return null rather than guessing.
- If a job explicitly states "Visa Sponsorship available" and doesn't violate rules 3 or 4, 'isFiltered' should be false.
`;
```

## 5. Pipeline Integration (`src/runner.ts`)

Once `analyzer.ts` is implemented, integrate it into the existing pipeline inside `src/runner.ts` (or your equivalent scraping service).

- Flow: Extract Job Details from Seek -> Pass text to `analyzeJobPosting()` -> Save BOTH the raw extracted data and the LLM analysis results together into the database.

## 6. Database Schema Update & Migration

- Update the existing Drizzle schema (`packages/core/src/schema/index.ts`) to exactly match the new `JobAnalysisSchema` fields (including `filterCategory`, `workModel`, etc.).
- Combine the "jobs" and "jobAnalysis" entity into one "jobs" entity.
- Apply the schema changes to the SQLite database. To avoid migration setup overhead during this testing phase, STRICTLY use this command inside `packages/core`:
  `bunx drizzle-kit push`, if you need, you can drop the database and recreate it.

## 7. Testing & Verification Protocol (CRITICAL)

Do not assume it works. You must physically test the E2E flow.

1. **Target URL:** Use `https://www.seek.com.au/cloud-engineer-jobs/in-All-Adelaide-SA/remote`
2. **Verification Script:** Write a short, separate script (`packages/core/tests/verify-db.ts`) that queries the SQLite database using Drizzle and prints the saved jobs in a readable table format (console.table).
3. **Acceptance Criteria:** The task is only complete when you can run the scraper, run the verification script, and show me that the DB successfully contains the jobs with the LLM analysis fields properly populated (e.g., `isFiltered`, `filterCategory`, `techStack` are not null/undefined and make logical sense).
