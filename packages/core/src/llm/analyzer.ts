import { generateObject } from "ai";
import { google } from "@ai-sdk/google";
import {
  JobAnalysisSchema,
  FilterCategoryEnum,
  WorkTypeEnum,
  WorkModelEnum,
  type JobAnalysisResult,
  type FilterCategory,
  type WorkType,
  type WorkModel,
} from "./schemas";
import { SYSTEM_PROMPT, generateUserPrompt } from "./prompts";

// FIXME: Bun's SSL verification doesn't accept the Google AI API's certificate.
// This is set via .env file (NODE_TLS_REJECT_UNAUTHORIZED=0), but we ensure it here as well
// to handle cases where the env variable might not be loaded properly.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";

// Re-export schema definitions for backward compatibility
export {
  JobAnalysisSchema,
  FilterCategoryEnum,
  WorkTypeEnum,
  WorkModelEnum,
  type JobAnalysisResult,
  type FilterCategory,
  type WorkType,
  type WorkModel,
};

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

  const todayISO = new Date().toISOString();
  const modelName = process.env.GOOGLE_GENERATIVE_AI_MODEL ?? DEFAULT_AI_MODEL;

  const { object } = await generateObject({
    model: google(modelName),
    schema: JobAnalysisSchema,
    system: SYSTEM_PROMPT,
    prompt: generateUserPrompt(rawDetail, todayISO),
  });

  return object;
}

const DEFAULT_AI_MODEL = "gemini-3.1-flash-lite-preview";
