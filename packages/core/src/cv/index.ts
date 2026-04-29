export { parseProfile, parseProfileContent } from "./profile-loader.js";
export type { ProfileHeader, ParsedProfile } from "./profile-loader.js";

export { mergeCV } from "./merge-cv.js";
export type { MergeCVInput } from "./merge-cv.js";

export { CVGenerator } from "./cv-generator.js";
export type { CVGenerationOptions, CVGenerationResult } from "./cv-generator.js";

export type { CVLLMProvider } from "./ports.js";

export { ClaudeCodeProvider } from "./llm-providers/claude-code-provider.js";
export { AnthropicProvider } from "./llm-providers/anthropic-provider.js";

export {
  CV_SYSTEM_PROMPT,
  generateCVUserPrompt,
  generateCVFixPrompt,
} from "./prompts.js";

export { CoverLetterGenerator } from "./cover-letter-generator.js";
export type { CoverLetterGenerationResult } from "./cover-letter-generator.js";

export {
  COVER_LETTER_SYSTEM_PROMPT,
  generateCoverLetterUserPrompt,
  generateCoverLetterFixPrompt,
} from "./cover-letter-prompts.js";
