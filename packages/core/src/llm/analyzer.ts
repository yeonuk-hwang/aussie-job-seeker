import { z } from "zod";
import { generateObject } from "ai";
import { google } from "@ai-sdk/google";

// FIXME: Bun's SSL verification doesn't accept the Google AI API's certificate.
// This is set via .env file (NODE_TLS_REJECT_UNAUTHORIZED=0), but we ensure it here as well
// to handle cases where the env variable might not be loaded properly.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

// Filter category enum
export const FilterCategoryEnum = z.enum([
  "CITIZENSHIP_OR_PR",
  "REQUIRES_WORKING_RIGHTS",
  "SECURITY_CLEARANCE",
  "LOCATION_MODEL",
]);

// Work type enum
export const WorkTypeEnum = z.enum([
  "FULL_TIME",
  "PART_TIME",
  "CONTRACT",
  "CASUAL",
]);

// Work model enum
export const WorkModelEnum = z.enum(["ON_SITE", "HYBRID", "FULLY_REMOTE"]);

// Location schema
const LocationSchema = z.object({
  suburb: z
    .string()
    .nullable()
    .describe(
      "Suburb name (e.g., Adelaide, Mawson Lakes). Null if not mentioned.",
    ),
  city: z.string().describe("City name (e.g., Adelaide, Sydney, Melbourne)"),
});

// Main job analysis schema
export const JobAnalysisSchema = z.object({
  companySummary: z.string().describe("Brief summary of the company"),
  positionSummary: z.string().describe("Brief summary of the role"),
  requirementsSummary: z
    .string()
    .describe("Key qualifications and requirements"),
  techStack: z
    .array(z.string())
    .describe(
      "Array of specific technologies, languages, or tools (e.g., ['React', 'Node.js', 'AWS']). Do not include soft skills.",
    ),
  location: LocationSchema.describe("Location information"),
  workType: WorkTypeEnum.describe("Type of employment"),
  workModel: WorkModelEnum.describe("Work arrangement model"),
  isFiltered: z
    .boolean()
    .describe(
      "True if ANY of the rejection conditions are met based on the System Prompt",
    ),
  filterCategory: FilterCategoryEnum.nullable().describe(
    "Filter reason if isFiltered is true, otherwise null",
  ),
  filterExplanation: z
    .string()
    .nullable()
    .describe(
      "Detailed explanation quoting the JD on why it was filtered. Null if not filtered.",
    ),
});

// Export TypeScript types
export type JobAnalysisResult = z.infer<typeof JobAnalysisSchema>;
export type FilterCategory = z.infer<typeof FilterCategoryEnum>;
export type WorkType = z.infer<typeof WorkTypeEnum>;
export type WorkModel = z.infer<typeof WorkModelEnum>;

// System prompt for the LLM
const SYSTEM_PROMPT = `
You are an expert IT technical recruiter and immigration consultant based in Australia.
Your task is to analyze job descriptions and extract structured data for a Software Engineer candidate who lives in Adelaide, South Australia, but CURRENTLY HAS NO AUSTRALIAN WORKING RIGHTS (NOT a Citizen, NOT a Permanent Resident, and does NOT hold any working visa). The candidate REQUIRES VISA SPONSORSHIP.

CRITICAL FILTERING RULES (isFiltered & filterCategory):
You must evaluate the job description with extreme strictness. Set 'isFiltered' to true and assign the appropriate 'filterCategory' if ANY of the following apply:

1. CITIZENSHIP_OR_PR: The job explicitly states that the applicant MUST be an "Australian Citizen" or hold "Permanent Residency (PR)".
2. REQUIRES_WORKING_RIGHTS: The job description strictly demands "Existing Australian Working Rights", "Valid Working Visa", or explicitly mentions "No sponsorship available" / "Only candidates with full working rights will be considered". 
   -> ⚠️ CRITICAL EXCEPTION FOR RULE 2: DO NOT filter the job if the text merely contains platform boilerplate questions such as "The application process includes the mandatory screening question: 'Which of the following statements best describes your right to work in Australia?'". Merely asking the candidate about their visa status is a standard survey, NOT a strict rejection criteria. Only filter if the EMPLOYER'S actual description explicitly rejects unsponsored candidates.
3. SECURITY_CLEARANCE: The job mentions requiring a Security Clearance (e.g., NV1, NV2, Baseline, TSPV, AGSVA).
4. LOCATION_MODEL: The job is located outside of Adelaide (e.g., Sydney, Melbourne, Brisbane) AND requires the candidate to be "On-Site" or "Hybrid". Only allow interstate jobs if they are strictly "Fully Remote".

EXTRACTION GUIDELINES:
- Be concise but highly informative in your summaries.
- For 'techStack', extract specific nouns (e.g., "React", "AWS").
- If a piece of information is missing, return null rather than guessing.
- If a job explicitly states "Visa Sponsorship available" and doesn't violate rules 3 or 4, 'isFiltered' should be false.
`;

/**
 * Analyze a job posting using LLM to extract structured data
 * @param rawDetail The raw HTML/text of the job posting
 * @returns Structured job analysis result
 */
export async function analyzeJobPosting(
  rawDetail: string,
): Promise<JobAnalysisResult> {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (!apiKey) {
    throw new Error(
      "GOOGLE_GENERATIVE_AI_API_KEY environment variable is not set",
    );
  }

  const { object } = await generateObject({
    model: google("gemini-3.1-flash-lite-preview"),
    schema: JobAnalysisSchema,
    system: SYSTEM_PROMPT,
    prompt: `Analyze the following job posting and extract the structured information:

${rawDetail}`,
  });

  return object;
}
