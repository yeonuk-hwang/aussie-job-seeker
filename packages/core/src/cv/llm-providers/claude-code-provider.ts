import { $ } from "bun";
import type { CVLLMProvider } from "../ports.js";
import {
  CV_SYSTEM_PROMPT,
  generateCVUserPrompt,
  generateCVFixPrompt,
} from "../prompts.js";
import { createLogger } from "../../services/logger.service.js";
import type { Logger } from "../../services/logger.service.js";

const CLAUDE_MODEL = "sonnet";

/**
 * Primary LLM provider using the local `claude` CLI.
 * Falls back if the command exits non-zero.
 */
export class ClaudeCodeProvider implements CVLLMProvider {
  private logger: Logger;

  constructor(logger?: Logger) {
    this.logger = logger ?? createLogger("ClaudeCodeProvider");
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
    const fullPrompt = `${CV_SYSTEM_PROMPT}\n\n${userPrompt}`;

    this.logger.info("Calling Claude Code CLI (generateSections)", {
      model: CLAUDE_MODEL,
      promptChars: fullPrompt.length,
    });

    const startTime = Date.now();
    const result = await $`claude -p ${fullPrompt} --model ${CLAUDE_MODEL}`.quiet().nothrow();
    const elapsed = Date.now() - startTime;

    if (result.exitCode !== 0) {
      this.logger.error("Claude Code CLI failed", {
        exitCode: result.exitCode,
        durationMs: elapsed,
        stderr: result.stderr.toString(),
      });
      throw new Error(
        `claude command failed with exit code ${result.exitCode}: ${result.stderr}`
      );
    }

    this.logger.info("Claude Code CLI response received", {
      model: CLAUDE_MODEL,
      durationMs: elapsed,
      responseChars: result.stdout.toString().length,
    });

    return this.cleanOutput(result.stdout.toString());
  }

  async fixSections(
    originalSectionsYaml: string,
    rendercvError: string,
  ): Promise<string> {
    const prompt = generateCVFixPrompt(originalSectionsYaml, rendercvError);

    this.logger.info("Calling Claude Code CLI (fixSections)", {
      model: CLAUDE_MODEL,
      promptChars: prompt.length,
    });

    const startTime = Date.now();
    const result = await $`claude -p ${prompt} --model ${CLAUDE_MODEL}`.quiet().nothrow();
    const elapsed = Date.now() - startTime;

    if (result.exitCode !== 0) {
      this.logger.error("Claude Code CLI fix failed", {
        exitCode: result.exitCode,
        durationMs: elapsed,
        stderr: result.stderr.toString(),
      });
      throw new Error(
        `claude fix command failed with exit code ${result.exitCode}: ${result.stderr}`
      );
    }

    this.logger.info("Claude Code CLI fix response received", {
      model: CLAUDE_MODEL,
      durationMs: elapsed,
      responseChars: result.stdout.toString().length,
    });

    return this.cleanOutput(result.stdout.toString());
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
