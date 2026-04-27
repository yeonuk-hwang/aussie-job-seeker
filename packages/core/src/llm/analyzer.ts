import type { LLMProvider } from "./ports";
import { GoogleLLMProvider } from "./google-provider";
import type { JobAnalysisResult } from "./schemas";

export type { JobAnalysisResult } from "./schemas";
export type { LLMProvider } from "./ports";
export { GoogleLLMProvider } from "./google-provider";

/**
 * Analyze a job posting using LLM to extract structured data.
 * If no provider is given, defaults to GoogleLLMProvider.
 *
 * @param rawDetail The raw HTML/text of the job posting
 * @param provider Optional LLM provider instance
 * @returns Structured job analysis result
 */
export async function analyzeJobPosting(
  rawDetail: string,
  provider?: LLMProvider,
): Promise<JobAnalysisResult> {
  const llm = provider ?? new GoogleLLMProvider();
  return llm.analyze(rawDetail);
}
