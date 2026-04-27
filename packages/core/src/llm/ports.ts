import type { JobAnalysisResult } from "./schemas";

export interface LLMProvider {
  analyze(jobDescription: string): Promise<JobAnalysisResult>;
}
