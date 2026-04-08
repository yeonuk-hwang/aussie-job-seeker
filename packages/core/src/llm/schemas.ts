import { z } from "zod";

// Filter category enum
export const FilterCategoryEnum = z.enum([
  "CITIZENSHIP_OR_PR",
  "REQUIRES_WORKING_RIGHTS",
  "SECURITY_CLEARANCE",
  "LOCATION_MODEL",
  "NON_SOFTWARE_ENGINEERING",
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
export const LocationSchema = z.object({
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
  postedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .describe(
      "The exact date when the job was posted in YYYY-MM-DD format (e.g., '2026-03-25'). Calculate this based on the relative time mentioned (e.g., '6d ago', '21d ago', '1w ago') and today's date provided in the prompt. Only include the date, not the time. Null if no posted date is found.",
    ),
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
