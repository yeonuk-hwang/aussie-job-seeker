import { generateObject } from "ai";
import { google } from "@ai-sdk/google";
import { JobAnalysisSchema } from "./schemas";
import type { JobAnalysisResult } from "./schemas";
import { SYSTEM_PROMPT, generateUserPrompt } from "./prompts";

const DEFAULT_AI_MODEL = "gemini-3.1-flash-lite-preview";

export class GoogleLLMProvider implements LLMProvider {
  private modelName: string;

  constructor(modelName?: string) {
    this.modelName = modelName || process.env.GOOGLE_GENERATIVE_AI_MODEL || DEFAULT_AI_MODEL;
  }

  async analyze(jobDescription: string): Promise<JobAnalysisResult> {
    const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

    if (!apiKey) {
      throw new Error(
        "GOOGLE_GENERATIVE_AI_API_KEY environment variable is not set",
      );
    }

    const todayISO = new Date().toISOString();

    const { object } = await generateObject({
      model: google(this.modelName),
      schema: JobAnalysisSchema,
      system: SYSTEM_PROMPT,
      prompt: generateUserPrompt(jobDescription, todayISO),
    });

    return object;
  }
}
