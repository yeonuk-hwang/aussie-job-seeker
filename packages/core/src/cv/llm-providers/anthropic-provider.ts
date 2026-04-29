import { generateText } from "ai";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { CVLLMProvider } from "../ports.js";
import {
  CV_SYSTEM_PROMPT,
  generateCVUserPrompt,
  generateCVFixPrompt,
} from "../prompts.js";
import { createLogger } from "../../services/logger.service.js";
import type { Logger } from "../../services/logger.service.js";

const ANTHROPIC_MODEL = "claude-sonnet-4-20250514";

/**
 * Fallback LLM provider using the Anthropic API via @ai-sdk/anthropic.
 * Logs token usage for every API call.
 */
export class AnthropicProvider implements CVLLMProvider {
  private apiKey: string;
  private logger: Logger;

  constructor(apiKey?: string, logger?: Logger) {
    this.apiKey = apiKey || process.env.ANTHROPIC_API_KEY || "";
    if (!this.apiKey) {
      throw new Error("ANTHROPIC_API_KEY is required for AnthropicProvider");
    }
    this.logger = logger ?? createLogger("AnthropicProvider");
  }

  async generateSections(
    profileBody: string,
    jobDescription: string,
    companyName: string,
    positionName: string,
  ): Promise<string> {
    const userPrompt = generateCVUserPrompt(
      profileBody,
      jobDescription,
      companyName,
      positionName,
    );

    this.logger.info("Calling Anthropic API (generateSections)", {
      model: ANTHROPIC_MODEL,
      promptChars: userPrompt.length,
    });

    const startTime = Date.now();
    const anthropic = createAnthropic({ apiKey: this.apiKey });
    const { text, usage } = await generateText({
      model: anthropic(ANTHROPIC_MODEL),
      system: CV_SYSTEM_PROMPT,
      prompt: userPrompt,
    });
    const elapsed = Date.now() - startTime;

    this.logger.info("Anthropic API response received", {
      model: ANTHROPIC_MODEL,
      durationMs: elapsed,
      usage: usage ?? "unknown",
      responseChars: text.length,
    });

    return this.cleanOutput(text);
  }

  async fixSections(
    originalSectionsYaml: string,
    rendercvError: string,
  ): Promise<string> {
    const prompt = generateCVFixPrompt(originalSectionsYaml, rendercvError);

    this.logger.info("Calling Anthropic API (fixSections)", {
      model: ANTHROPIC_MODEL,
      promptChars: prompt.length,
    });

    const startTime = Date.now();
    const anthropic = createAnthropic({ apiKey: this.apiKey });
    const { text, usage } = await generateText({
      model: anthropic(ANTHROPIC_MODEL),
      prompt,
    });
    const elapsed = Date.now() - startTime;

    this.logger.info("Anthropic API fix response received", {
      model: ANTHROPIC_MODEL,
      durationMs: elapsed,
      usage: usage ?? "unknown",
      responseChars: text.length,
    });

    return this.cleanOutput(text);
  }

  private cleanOutput(raw: string): string {
    let cleaned = raw.trim();
    if (cleaned.startsWith("```yaml")) {
      cleaned = cleaned.slice(7).trim();
    } else if (cleaned.startsWith("```")) {
      cleaned = cleaned.slice(3).trim();
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.slice(0, -3).trim();
    }
    return cleaned;
  }
}
