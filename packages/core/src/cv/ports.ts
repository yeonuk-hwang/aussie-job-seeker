import {
  CV_SYSTEM_PROMPT,
  generateCVUserPrompt,
  generateCVFixPrompt,
} from "../prompts.js";

export interface CVLLMProvider {
  generateSections(
    profileBody: string,
    jobDescription: string,
    companyName: string,
    positionName: string,
  ): Promise<string>;

  fixSections(
    originalSectionsYaml: string,
    rendercvError: string,
  ): Promise<string>;
}
