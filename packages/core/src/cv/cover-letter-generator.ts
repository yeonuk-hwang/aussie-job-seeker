import { writeFileSync, mkdirSync, readFileSync } from "fs";
import { join } from "path";
import type { Job } from "../schema/index.js";
import type { JobService } from "../services/job.service.js";
import { parseProfile } from "./profile-loader.js";
import { CVGenerator } from "./cv-generator.js";
import { createLogger } from "../services/logger.service.js";
import type { Logger } from "../services/logger.service.js";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import { spawnQuiet } from "./utils/spawn.js";
import {
  COVER_LETTER_SYSTEM_PROMPT,
  generateCoverLetterUserPrompt,
  generateCoverLetterFixPrompt,
} from "./cover-letter-prompts.js";

export interface CoverLetterGenerationResult {
  pdfPath: string;
  typPath: string;
  outputDir: string;
}

export class CoverLetterGenerator {
  private jobService: JobService;
  private cvGenerator: CVGenerator;
  private profilePath: string;
  private maxRetries: number;
  private logger: Logger;
  private coverLetterTemplate: string;
  private modelName: string;

  constructor(
    jobService: JobService,
    cvGenerator: CVGenerator,
    options: {
      profilePath: string;
      maxRetries: number;
      modelName?: string;
      logger?: Logger;
    },
  ) {
    this.jobService = jobService;
    this.cvGenerator = cvGenerator;
    this.profilePath = options.profilePath;
    this.maxRetries = options.maxRetries;
    this.modelName = options?.modelName || "gemini-3.1-pro-preview";
    this.logger = options.logger ?? createLogger("CoverLetterGenerator");
    // Load custom cover letter template from file
    this.coverLetterTemplate = readFileSync(
      join(import.meta.dir, "cover-letter-template.typ"),
      "utf-8",
    );
  }

  async generate(jobId: number): Promise<CoverLetterGenerationResult> {
    const startTime = Date.now();
    this.logger.info("Cover letter generation started", { jobId });

    // 1. Fetch job from DB
    const job = await this.jobService.getById(jobId);
    if (!job) {
      this.logger.error("Job not found", { jobId });
      throw new Error(`Job with ID ${jobId} not found`);
    }
    if (!job.raw_detail) {
      this.logger.error("Job has no raw detail", { jobId });
      throw new Error(`Job ${jobId} has no raw detail (job description)`);
    }

    this.logger.info("Job loaded", {
      jobId,
      company: job.company_name,
      position: job.position,
    });

    // 2. Parse profile
    const profile = parseProfile(this.profilePath);
    this.logger.info("Profile loaded", { name: profile.header.name });

    // 3. Determine output directory (reuse CVGenerator logic)
    const outputDir = this.cvGenerator.computeOutputDir(job);
    mkdirSync(outputDir, { recursive: true });
    this.logger.info("Output directory ensured", { outputDir });

    // 4. Generate cover letter body via LLM
    let bodyText = "";
    let llmCalls = 0;

    const userPrompt = generateCoverLetterUserPrompt(
      profile.body,
      {
        name: profile.header.name,
        headline: profile.header.headline,
        location: profile.header.location,
        website: profile.header.website,
      },
      job.raw_detail,
      job.company_name || "Unknown",
      job.position || "Unknown Position",
    );
    const fullPrompt = `${COVER_LETTER_SYSTEM_PROMPT}\n\n${userPrompt}`;

    llmCalls++;
    bodyText = await this.callGemini(fullPrompt);

    this.logger.info("LLM cover letter body generated", {
      llmCalls,
      bodyLength: bodyText.length,
    });

    // 5. Split name into first/last
    const nameParts = profile.header.name.split(" ");
    const firstName = nameParts[0] ?? "";
    const lastName = nameParts.slice(1).join(" ");

    // 6. Build Typst file using custom in-house template
    const bodyTypst = this.markdownToTypst(bodyText);

    const typstContent = `${this.coverLetterTemplate}

#show: make-cover-letter.with(
  author-firstname: "${this.escapeTypstString(firstName)}",
  author-lastname: "${this.escapeTypstString(lastName)}",
  author-email: "${this.escapeTypstString(profile.header.email || "")}",
  author-phone: "${this.escapeTypstString(profile.header.phone || "")}",
  author-location: "${this.escapeTypstString(profile.header.location || "")}",
  author-website: "${this.escapeTypstString(profile.header.website || "")}",
  author-headlines: (),
  recipient-name: "Hiring Manager",
  date: datetime.today(),
  font: "Open Sauce Sans",
)

${bodyTypst}`;

    // 7. Write .typ and compile directly (no typst init needed)
    const sanitizedName = this.cvGenerator.sanitizeFilename(
      profile.header.name,
    );
    const sanitizedCompany = this.cvGenerator.sanitizeFilename(
      job.company_name || "Unknown",
    );
    const baseName = `${sanitizedName}_${sanitizedCompany}`;

    const typPath = join(outputDir, `${baseName}_Cover_Letter.typ`);
    const pdfPath = join(outputDir, `${baseName}_Cover_Letter.pdf`);

    writeFileSync(typPath, typstContent, "utf-8");
    this.logger.info("cover-letter.typ written", { typPath });

    let compileAttempts = 0;
    let lastCompileError = "";

    while (compileAttempts <= this.maxRetries) {
      compileAttempts++;
      this.logger.info("Compiling cover letter", {
        attempt: compileAttempts,
        maxRetries: this.maxRetries + 1,
      });

      const compileResult = await spawnQuiet([
        "typst",
        "compile",
        typPath,
        pdfPath,
      ]);

      if (compileResult.exitCode === 0) {
        this.logger.info("Cover letter compiled successfully", {
          pdfPath,
          attempts: compileAttempts,
        });
        break;
      }

      lastCompileError = compileResult.stderr.toString();
      this.logger.warn("typst compile failed", {
        attempt: compileAttempts,
        error: lastCompileError,
      });

      if (compileAttempts > this.maxRetries) {
        this.logger.error("typst compile failed after max retries", {
          attempts: compileAttempts,
          lastError: lastCompileError,
        });
        throw new Error(
          `typst compile failed after ${this.maxRetries} retries. Last error: ${lastCompileError}`,
        );
      }

      // Ask LLM to fix the body text
      this.logger.info("Asking LLM to fix compilation error");
      const fixPrompt = generateCoverLetterFixPrompt(
        bodyText,
        lastCompileError,
      );

      try {
        llmCalls++;
        bodyText = await this.callGemini(
          `${COVER_LETTER_SYSTEM_PROMPT}\n\n${fixPrompt}`,
        );
      } catch (fixError) {
        const fixErrMsg =
          fixError instanceof Error ? fixError.message : String(fixError);
        this.logger.error("Failed to fix compilation error", {
          error: fixErrMsg,
        });
        throw new Error(`Failed to fix compilation error: ${fixErrMsg}`);
      }

      const fixedBodyTypst = this.markdownToTypst(bodyText);
      const fixedTypstContent = `${this.coverLetterTemplate}

#show: make-cover-letter.with(
  author-firstname: "${this.escapeTypstString(firstName)}",
  author-lastname: "${this.escapeTypstString(lastName)}",
  author-email: "${this.escapeTypstString(profile.header.email || "")}",
  author-phone: "${this.escapeTypstString(profile.header.phone || "")}",
  author-location: "${this.escapeTypstString(profile.header.location || "")}",
  author-website: "${this.escapeTypstString(profile.header.website || "")}",
  author-headlines: (),
  recipient-name: "Hiring Manager",
  date: datetime.today(),
  font: "Source Sans 3",
)

${fixedBodyTypst}`;

      writeFileSync(typPath, fixedTypstContent, "utf-8");
      this.logger.info("Fixed cover-letter.typ rewritten", { typPath });
    }

    const totalDuration = Date.now() - startTime;
    this.logger.info("Cover letter generation completed", {
      jobId,
      company: job.company_name,
      position: job.position,
      totalDurationMs: totalDuration,
      llmCalls,
      compileAttempts,
      outputDir,
      pdfPath,
      typPath,
    });

    return {
      pdfPath,
      typPath,
      outputDir,
    };
  }

  async generateFromRaw(
    rawDetail: string,
    title: string,
  ): Promise<CoverLetterGenerationResult> {
    const startTime = Date.now();
    this.logger.info("Cover letter generation from raw started", { title });

    // 1. Parse profile
    const profile = parseProfile(this.profilePath);
    this.logger.info("Profile loaded", { name: profile.header.name });

    // 2. Determine output directory
    const outputDir = this.cvGenerator.computeOutputDirFromTitle(title);
    mkdirSync(outputDir, { recursive: true });
    this.logger.info("Output directory ensured", { outputDir });

    // 3. Generate cover letter body via LLM
    let bodyText = "";
    let llmCalls = 0;

    const userPrompt = generateCoverLetterUserPrompt(
      profile.body,
      {
        name: profile.header.name,
        headline: profile.header.headline,
        location: profile.header.location,
        website: profile.header.website,
      },
      rawDetail,
      "Unknown",
      title,
    );
    const fullPrompt = `${COVER_LETTER_SYSTEM_PROMPT}\n\n${userPrompt}`;

    llmCalls++;
    bodyText = await this.callGemini(fullPrompt);

    this.logger.info("LLM cover letter body generated", {
      llmCalls,
      bodyLength: bodyText.length,
    });

    // 4. Split name into first/last
    const nameParts = profile.header.name.split(" ");
    const firstName = nameParts[0] ?? "";
    const lastName = nameParts.slice(1).join(" ");

    // 5. Build Typst file
    const bodyTypst = this.markdownToTypst(bodyText);

    const typstContent = `${this.coverLetterTemplate}

#show: make-cover-letter.with(
  author-firstname: "${this.escapeTypstString(firstName)}",
  author-lastname: "${this.escapeTypstString(lastName)}",
  author-email: "${this.escapeTypstString(profile.header.email || "")}",
  author-phone: "${this.escapeTypstString(profile.header.phone || "")}",
  author-location: "${this.escapeTypstString(profile.header.location || "")}",
  author-website: "${this.escapeTypstString(profile.header.website || "")}",
  author-headlines: (),
  recipient-name: "Hiring Manager",
  date: datetime.today(),
  font: "Source Sans 3",
)

${bodyTypst}`;

    // 6. Write .typ and compile
    const sanitizedName = this.cvGenerator.sanitizeFilename(
      profile.header.name,
    );
    const sanitizedTitle = this.cvGenerator.sanitizeFilename(title);
    const baseName = `${sanitizedName}_${sanitizedTitle}`;

    const typPath = join(outputDir, `${baseName}_Cover_Letter.typ`);
    const pdfPath = join(outputDir, `${baseName}_Cover_Letter.pdf`);

    writeFileSync(typPath, typstContent, "utf-8");
    this.logger.info("cover-letter.typ written", { typPath });

    let compileAttempts = 0;
    let lastCompileError = "";

    while (compileAttempts <= this.maxRetries) {
      compileAttempts++;
      this.logger.info("Compiling cover letter", {
        attempt: compileAttempts,
        maxRetries: this.maxRetries + 1,
      });

      const compileResult = await spawnQuiet([
        "typst",
        "compile",
        typPath,
        pdfPath,
      ]);

      if (compileResult.exitCode === 0) {
        this.logger.info("Cover letter compiled successfully", {
          pdfPath,
          attempts: compileAttempts,
        });
        break;
      }

      lastCompileError = compileResult.stderr.toString();
      this.logger.warn("typst compile failed", {
        attempt: compileAttempts,
        error: lastCompileError,
      });

      if (compileAttempts > this.maxRetries) {
        this.logger.error("typst compile failed after max retries", {
          attempts: compileAttempts,
          lastError: lastCompileError,
        });
        throw new Error(
          `typst compile failed after ${this.maxRetries} retries. Last error: ${lastCompileError}`,
        );
      }

      this.logger.info("Asking LLM to fix compilation error");
      const fixPrompt = generateCoverLetterFixPrompt(
        bodyText,
        lastCompileError,
      );

      try {
        llmCalls++;
        bodyText = await this.callGemini(
          `${COVER_LETTER_SYSTEM_PROMPT}\n\n${fixPrompt}`,
        );
      } catch (fixError) {
        const fixErrMsg =
          fixError instanceof Error ? fixError.message : String(fixError);
        this.logger.error("Failed to fix compilation error", {
          error: fixErrMsg,
        });
        throw new Error(`Failed to fix compilation error: ${fixErrMsg}`);
      }

      const fixedBodyTypst = this.markdownToTypst(bodyText);
      const fixedTypstContent = `${this.coverLetterTemplate}

#show: make-cover-letter.with(
  author-firstname: "${this.escapeTypstString(firstName)}",
  author-lastname: "${this.escapeTypstString(lastName)}",
  author-email: "${this.escapeTypstString(profile.header.email || "")}",
  author-phone: "${this.escapeTypstString(profile.header.phone || "")}",
  author-location: "${this.escapeTypstString(profile.header.location || "")}",
  author-website: "${this.escapeTypstString(profile.header.website || "")}",
  author-headlines: (),
  recipient-name: "Hiring Manager",
  date: datetime.today(),
  font: "Source Sans 3",
)

${fixedBodyTypst}`;

      writeFileSync(typPath, fixedTypstContent, "utf-8");
      this.logger.info("Fixed cover-letter.typ rewritten", { typPath });
    }

    const totalDuration = Date.now() - startTime;
    this.logger.info("Cover letter generation from raw completed", {
      title,
      totalDurationMs: totalDuration,
      llmCalls,
      compileAttempts,
      outputDir,
      pdfPath,
      typPath,
    });

    return {
      pdfPath,
      typPath,
      outputDir,
    };
  }

  /**
   * Call Gemini API with exponential backoff retry and service tier fallback.
   *
   * Strategy (per Google Flex docs):
   * - Base delay: 5 seconds, exponential backoff (5s, 10s, 20s, 40s)
   * - Attempts 1–4: flex tier with 10-minute timeout
   * - Attempt 5 (final): standard tier with 5-minute timeout
   * - Total: 5 attempts max, fallback to standard on last attempt
   */
  private async callGemini(prompt: string): Promise<string> {
    const BASE_DELAY_SEC = 5;
    const FLEX_TIMEOUT_MS = 10 * 60 * 1000;
    const STANDARD_TIMEOUT_MS = 5 * 60 * 1000;
    let lastError: unknown;

    for (let attempt = 1; attempt <= 5; attempt++) {
      const isLastAttempt = attempt === 5;
      const tier = isLastAttempt ? "standard" : "flex";

      try {
        const options: Record<string, unknown> = {
          model: google(this.modelName),
          system: COVER_LETTER_SYSTEM_PROMPT,
          prompt,
          maxRetries: 0,
        };
        if (tier === "flex") {
          options.providerOptions = {
            google: { serviceTier: "flex" as const },
          };
          options.abortSignal = AbortSignal.timeout(FLEX_TIMEOUT_MS);
        } else {
          options.abortSignal = AbortSignal.timeout(STANDARD_TIMEOUT_MS);
        }

        if (attempt > 1) {
          this.logger.info("Retrying Gemini API (cover letter)", {
            attempt,
            maxRetries: 5,
            tier,
          });
        }

        const { text } = await generateText(
          options as Parameters<typeof generateText>[0],
        );
        return this.cleanOutput(text);
      } catch (error) {
        lastError = error;
        const errorMsg = error instanceof Error ? error.message : String(error);

        if (isLastAttempt) {
          this.logger.error("Gemini API failed after all retries (cover letter)", {
            attempts: attempt,
            lastTier: tier,
            error: errorMsg,
          });
          throw error;
        }

        const delayMs = BASE_DELAY_SEC * Math.pow(2, attempt - 1) * 1000;
        this.logger.warn("Gemini API attempt failed, retrying (cover letter)", {
          attempt,
          nextAttempt: attempt + 1,
          delayMs,
          tier,
          error: errorMsg,
        });
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }

    throw lastError;
  }

  private cleanOutput(raw: string): string {
    let cleaned = raw.trim();

    // Strip leading code fences
    if (cleaned.startsWith("```")) {
      const firstNewline = cleaned.indexOf("\n");
      if (firstNewline !== -1) {
        cleaned = cleaned.slice(firstNewline + 1).trim();
      } else {
        cleaned = cleaned.slice(3).trim();
      }
    }
    if (cleaned.endsWith("```")) {
      cleaned = cleaned.slice(0, cleaned.lastIndexOf("```")).trim();
    }

    // Strip explanatory prefixes that sometimes leak from fix prompts
    // e.g. "The error is caused by..." or "Replacing X with Y fixes it."
    const explanationPatterns = [
      /^The error is caused by[\s\S]*?\.(\n\n|\n|$)/i,
      /^Replacing[\s\S]*?fixes it\.(\n\n|\n|$)/i,
      /^To fix this[\s\S]*?\.(\n\n|\n|$)/i,
      /^Here's the corrected[\s\S]*?:(\n\n|\n|$)/i,
      /^Fixed text:(\n\n|\n|$)/i,
    ];
    for (const pattern of explanationPatterns) {
      cleaned = cleaned.replace(pattern, "");
    }

    return cleaned.trim();
  }

  /**
   * Escape a string for use inside Typst string literals (double-quoted).
   */
  private escapeTypstString(input: string): string {
    return input.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }

  /**
   * Convert markdown syntax in body text to Typst syntax.
   * - **bold** → *bold* (typst bold)
   * - *italic* → _italic_ (typst italic)
   * - [text](url) → #link("url")[text]
   * - backticks stay the same (typst supports `code`)
   */
  private markdownToTypst(bodyText: string): string {
    // Split into paragraphs
    const paragraphs = bodyText
      .split(/\n\n+/)
      .map((p) => p.trim())
      .filter((p) => p.length > 0);

    return paragraphs
      .map((p) => {
        let text = p;

        // Convert links: [text](url) → #link("url")[text]
        // Use a regex that handles nested brackets carefully
        text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '#link("$2")[$1]');

        // Convert **bold** → *bold* (must do before single asterisk)
        text = text.replace(/\*\*([^*]+)\*\*/g, "*$1*");

        // Convert *italic* → _italic_ (but not if already converted to bold)
        // We need to handle remaining single asterisks
        text = text.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, "_$1_");

        // Escape typst special characters that could cause issues.
        // # at start of line or after whitespace could be interpreted as a function call,
        // BUT we must NOT escape Typst function calls we just generated (e.g. #link, #lorem).
        text = text.replace(/(^|\s)#(?![a-z_][a-z0-9_-]*\()/gi, "$1\\#");

        return text;
      })
      .join("\n\n");
  }
}
