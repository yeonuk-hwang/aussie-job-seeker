import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import type { LanguageModelV1 } from "ai";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import type { CVLLMProvider } from "../ports.js";
import {
  CV_SYSTEM_PROMPT,
  generateCVUserPrompt,
  generateCVFixPrompt,
} from "../prompts.js";
import { createLogger } from "../../services/logger.service.js";
import type { Logger } from "../../services/logger.service.js";

/**
 * Default Gemini model for CV generation.
 * Can be overridden via options.
 */
const DEFAULT_AI_MODEL = "gemini-3.1-pro-preview";

/**
 * Maximum number of retry attempts with exponential backoff.
 * On the last attempt, falls back from flex to standard tier.
 */
const MAX_RETRIES = 5;

/**
 * Base delay in seconds for exponential backoff (per Google Flex docs recommendation).
 */
const BASE_DELAY_SEC = 5;

/**
 * Timeout for flex tier requests (10 minutes per Google Flex docs).
 * Standard tier requests use a shorter timeout (5 minutes).
 */
const FLEX_TIMEOUT_MS = 10 * 60 * 1000;
const STANDARD_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * LLM provider using Google Gemini via @ai-sdk/google.
 * Logs token usage for every API call.
 * Implements exponential backoff retry with service tier fallback.
 */
export class GeminiProvider implements CVLLMProvider {
  private modelName: string;
  private logger: Logger;

  constructor(options?: { modelName?: string; logger?: Logger }) {
    this.modelName = options?.modelName || DEFAULT_AI_MODEL;
    this.logger = options?.logger ?? createLogger("GeminiProvider");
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

    this.logger.info("Calling Gemini API (generateSections)", {
      model: this.modelName,
      promptChars: userPrompt.length,
    });

    const startTime = Date.now();
    const { text, usage } = await this.retryWithFallback(
      this.modelName,
      CV_SYSTEM_PROMPT,
      userPrompt,
    );
    const elapsed = Date.now() - startTime;

    this.logger.info("Gemini API response received", {
      model: this.modelName,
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

    this.logger.info("Calling Gemini API (fixSections)", {
      model: this.modelName,
      promptChars: prompt.length,
    });

    const startTime = Date.now();
    const { text, usage } = await this.retryWithFallback(
      this.modelName,
      undefined,
      prompt,
    );
    const elapsed = Date.now() - startTime;

    this.logger.info("Gemini API fix response received", {
      model: this.modelName,
      durationMs: elapsed,
      usage: usage ?? "unknown",
      responseChars: text.length,
    });

    return this.cleanOutput(text);
  }

  /**
   * Retry generateText with exponential backoff and service tier fallback.
   *
   * Strategy (per Google Flex docs):
   * - Base delay: 5 seconds, exponential backoff (5s, 10s, 20s, 40s)
   * - Attempts 1–4: flex tier with 10-minute timeout
   * - Attempt 5 (final): standard tier with 5-minute timeout
   * - Total: 5 attempts max, fallback to standard on last attempt
   */
  private async retryWithFallback(
    modelName: string,
    system: string | undefined,
    prompt: string,
  ): Promise<{ text: string; usage?: unknown }> {
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      const isLastAttempt = attempt === MAX_RETRIES;
      const tier = isLastAttempt ? "standard" : "flex";

      try {
        const model: LanguageModelV1 = google(modelName);
        const options: Record<string, unknown> = {
          model,
          prompt,
          maxRetries: 0, // disable SDK-level retry; we manage it ourselves
        };
        if (system) {
          options.system = system;
        }
        if (tier === "flex") {
          options.providerOptions = {
            google: { serviceTier: "flex" as const },
          };
          // Flex tier may queue requests; 10-minute timeout per Google docs
          options.abortSignal = AbortSignal.timeout(FLEX_TIMEOUT_MS);
        } else {
          options.abortSignal = AbortSignal.timeout(STANDARD_TIMEOUT_MS);
        }

        if (attempt > 1) {
          this.logger.info("Retrying Gemini API", {
            attempt,
            maxRetries: MAX_RETRIES,
            tier,
          });
        }

        const result = await generateText(options as Parameters<typeof generateText>[0]);
        return result;
      } catch (error) {
        lastError = error;
        const errorMsg = error instanceof Error ? error.message : String(error);

        if (isLastAttempt) {
          this.logger.error("Gemini API failed after all retries", {
            attempts: attempt,
            lastTier: tier,
            error: errorMsg,
          });
          throw error;
        }

        // Exponential backoff: baseDelay * 2^(attempt-1) seconds
        const delayMs = BASE_DELAY_SEC * Math.pow(2, attempt - 1) * 1000;
        this.logger.warn("Gemini API attempt failed, retrying", {
          attempt,
          nextAttempt: attempt + 1,
          delayMs,
          tier,
          error: errorMsg,
        });
        await this.sleep(delayMs);
      }
    }

    throw lastError;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
    return this.normalizeHighlights(cleaned);
  }

  /**
   * Normalize YAML where `highlights:` is a scalar string instead of a list.
   * Gemini occasionally outputs `highlights: "some text"` when rendercv
   * expects `highlights:\n  - "some text"`.
   *
   * Strategy: parse YAML → walk tree → wrap string highlights in array → re-stringify.
   */
  private normalizeHighlights(yamlStr: string): string {
    try {
      const doc = parseYaml(yamlStr);
      this.wrapStringHighlights(doc);
      return stringifyYaml(doc, { lineWidth: 0 });
    } catch {
      // If parsing fails, return original string unchanged
      this.logger.warn("Failed to parse YAML for highlights normalization, returning raw output");
      return yamlStr;
    }
  }

  /**
   * Recursively walk parsed YAML and wrap any `highlights` key
   * whose value is a string into a single-element array.
   */
  private wrapStringHighlights(node: unknown): void {
    if (Array.isArray(node)) {
      for (const item of node) {
        this.wrapStringHighlights(item);
      }
    } else if (node !== null && typeof node === "object") {
      const obj = node as Record<string, unknown>;
      for (const key of Object.keys(obj)) {
        if (key === "highlights" && typeof obj[key] === "string") {
          obj[key] = [obj[key]];
        } else {
          this.wrapStringHighlights(obj[key]);
        }
      }
    }
  }
}
