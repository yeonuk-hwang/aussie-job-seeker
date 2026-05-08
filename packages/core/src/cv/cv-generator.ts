import { readFileSync, readdirSync } from "fs";
import { writeFileSync, mkdirSync, renameSync } from "fs";
import { join } from "path";
import type { Job } from "../schema/index.js";
import type { JobService } from "../services/job.service.js";
import { parseProfile } from "./profile-loader.js";
import { mergeCV } from "./merge-cv.js";
import type { CVLLMProvider } from "./ports.js";
import { GeminiProvider } from "./llm-providers/gemini-provider.js";
import { createLogger } from "../services/logger.service.js";
import type { Logger } from "../services/logger.service.js";
import { spawnQuiet } from "./utils/spawn.js";

export interface CVGenerationOptions {
  theme?: string;
  designFile?: string;
}

export interface CVGenerationResult {
  pdfPath: string;
  yamlPath: string;
  outputDir: string;
}

export class CVGenerator {
  private jobService: JobService;
  private jobApplicationsDir: string;
  private profilePath: string;
  private defaultTheme: string;
  private defaultDesignFile?: string;
  private maxRetries: number;
  private llmProvider?: CVLLMProvider;
  private logger: Logger;

  constructor(
    jobService: JobService,
    options: {
      jobApplicationsDir: string;
      profilePath: string;
      defaultTheme: string;
      defaultDesignFile?: string;
      maxRetries: number;
      llmProvider?: CVLLMProvider;
      logger?: Logger;
    },
  ) {
    this.jobService = jobService;
    this.jobApplicationsDir = options.jobApplicationsDir;
    this.profilePath = options.profilePath;
    this.defaultTheme = options.defaultTheme;
    this.defaultDesignFile = options.defaultDesignFile;
    this.maxRetries = options.maxRetries;
    this.llmProvider = options.llmProvider;
    this.logger = options.logger ?? createLogger("CVGenerator");
  }

  async generate(
    jobId: number,
    options?: CVGenerationOptions,
  ): Promise<CVGenerationResult> {
    const startTime = Date.now();
    this.logger.info("CV generation started", { jobId });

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
      platform: job.platform,
    });

    // 2. Parse profile
    const profile = parseProfile(this.profilePath);
    this.logger.info("Profile loaded", {
      name: profile.header.name,
      profilePath: this.profilePath,
    });

    // 3. Load design template
    const designPath = options?.designFile || this.defaultDesignFile || this.getDesignPath(this.defaultTheme);
    const designYaml = readFileSync(designPath, "utf-8");
    this.logger.info("Design template loaded", { designPath });

    // 4. Determine output directory
    const outputDir = this.computeOutputDir(job);
    mkdirSync(outputDir, { recursive: true });
    this.logger.info("Output directory created", { outputDir });

    // 5. Generate sections via LLM
    let sectionsYaml: string;
    let llmCalls = 0;

    const provider =
      this.llmProvider ?? new GeminiProvider({ logger: this.logger.child({ provider: "gemini" }) });

    llmCalls++;
    sectionsYaml = await provider.generateSections(
      profile.body,
      job.raw_detail,
      job.company_name || "Unknown",
      job.position,
    );

    this.logger.info("LLM sections generated", {
      llmCalls,
      sectionsYamlLength: sectionsYaml.length,
    });

    // 6. Merge and write cv.yaml
    const cvYaml = mergeCV({
      header: profile.header,
      sectionsYaml,
      designYaml,
    });
    // Post-process: fix dollar signs and remove "Early Adopter"
    let processedYaml = cvYaml;
    processedYaml = processedYaml.replace(/US\$/g, "USD ");
    processedYaml = processedYaml.replace(/\$([0-9])/g, "USD $1");
    processedYaml = processedYaml.replace(/\(Early Adopter\)/g, "");
    processedYaml = processedYaml.replace(/Early Adopter/g, "");

    const yamlPath = join(outputDir, "cv.yaml");
    writeFileSync(yamlPath, processedYaml, "utf-8");
    this.logger.info("cv.yaml written", { yamlPath, sizeBytes: processedYaml.length });

    // 7. Run rendercv with retry loop for validation errors
    let pdfPath = "";
    let rendercvAttempts = 0;

    while (rendercvAttempts <= this.maxRetries) {
      rendercvAttempts++;
      this.logger.info("Running rendercv", { attempt: rendercvAttempts, maxRetries: this.maxRetries + 1 });

      try {
        pdfPath = await this.runRenderCV(yamlPath, outputDir);

        // Rename PDF to {Name}_{Company}.pdf
        const sanitizedName = this.sanitizeFilename(profile.header.name);
        const sanitizedCompany = this.sanitizeFilename(job.company_name || "Unknown");
        const targetPdfName = `${sanitizedName}_${sanitizedCompany}_CV.pdf`;
        const targetPdfPath = join(outputDir, targetPdfName);
        if (pdfPath !== targetPdfPath) {
          renameSync(pdfPath, targetPdfPath);
          this.logger.info("PDF renamed", { from: pdfPath, to: targetPdfPath });
          pdfPath = targetPdfPath;
        }

        this.logger.info("rendercv succeeded", { attempt: rendercvAttempts, pdfPath });
        break; // Success
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);

        if (
          errorMessage.includes("Validation error") ||
          errorMessage.includes("pydantic") ||
          errorMessage.includes("Invalid") ||
          errorMessage.includes("yaml") ||
          errorMessage.includes("schema")
        ) {
          if (rendercvAttempts > this.maxRetries) {
            this.logger.error("rendercv validation failed after max retries", {
              attempts: rendercvAttempts,
              lastError: errorMessage,
            });
            throw new Error(
              `rendercv validation failed after ${this.maxRetries} retries. Last error: ${errorMessage}`
            );
          }

          this.logger.warn("rendercv validation error, asking LLM to fix", {
            attempt: rendercvAttempts,
            error: errorMessage,
          });

          try {
            llmCalls++;
            sectionsYaml = await provider.fixSections(sectionsYaml, errorMessage);
          } catch (fixError) {
            const fixErrMsg = fixError instanceof Error ? fixError.message : String(fixError);
            this.logger.error("Failed to fix YAML", { error: fixErrMsg });
            throw new Error(`Failed to fix YAML: ${fixErrMsg}`);
          }

          const fixedCvYaml = mergeCV({
            header: profile.header,
            sectionsYaml,
            designYaml,
          });
          writeFileSync(yamlPath, fixedCvYaml, "utf-8");
          this.logger.info("Fixed cv.yaml rewritten", { yamlPath });
        } else {
          this.logger.error("rendercv non-validation error, aborting", { error: errorMessage });
          throw error;
        }
      }
    }

    const totalDuration = Date.now() - startTime;
    this.logger.info("CV generation completed", {
      jobId,
      company: job.company_name,
      position: job.position,
      totalDurationMs: totalDuration,
      llmCalls,
      rendercvAttempts,
      outputDir,
      pdfPath,
      yamlPath,
    });

    return {
      pdfPath,
      yamlPath,
      outputDir,
    };
  }

  private async runRenderCV(
    yamlPath: string,
    outputDir: string,
  ): Promise<string> {
    const result = await spawnQuiet([
      "rendercv", "render", yamlPath,
      "--output-folder", outputDir,
      "--dont-generate-markdown",
      "--dont-generate-html",
      "--dont-generate-png",
    ]);

    if (result.exitCode !== 0) {
      throw new Error(`rendercv failed: ${result.stderr}`);
    }

    // Find the generated PDF by scanning the output directory tree.
    // Prefer rendercv's naming convention: {profile_name}_CV.pdf
    const pdfPath = this.findRenderCVPdf(outputDir);
    if (pdfPath) {
      this.logger.info("Found rendercv PDF", { pdfPath });
      return pdfPath;
    }

    throw new Error("rendercv succeeded but no PDF was found in the output directory");
  }

  /**
   * Recursively search the output directory for a PDF generated by rendercv.
   * Prefers files matching *_CV.pdf, falls back to any .pdf file.
   */
  private findRenderCVPdf(dir: string): string | null {
    try {
      const entries = readdirSync(dir, { withFileTypes: true });

      // First pass: look for *_CV.pdf in current directory
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith("_CV.pdf")) {
          return join(dir, entry.name);
        }
      }

      // Second pass: any .pdf in current directory
      for (const entry of entries) {
        if (entry.isFile() && entry.name.endsWith(".pdf")) {
          return join(dir, entry.name);
        }
      }

      // Third pass: recurse into subdirectories
      for (const entry of entries) {
        if (entry.isDirectory()) {
          const found = this.findRenderCVPdf(join(dir, entry.name));
          if (found) return found;
        }
      }
    } catch {
      // Ignore read errors for inaccessible directories
    }

    return null;
  }

  computeOutputDir(job: Job): string {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, "");
    const companySafe = this.sanitizeFilename(job.company_name || "Unknown");
    const positionSafe = this.sanitizeFilename(job.position);
    const platformSafe = this.sanitizeFilename(job.platform);
    return join(
      this.jobApplicationsDir,
      `${dateStr}_${companySafe}_${positionSafe}_${platformSafe}`,
    );
  }

  computeOutputDirFromTitle(title: string): string {
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, "");
    const titleSafe = this.sanitizeFilename(title);
    return join(
      this.jobApplicationsDir,
      `${dateStr}_${titleSafe}`,
    );
  }

  private getDesignPath(theme: string): string {
    return join(import.meta.dir, "designs", `${theme}.yaml`);
  }

  sanitizeFilename(input: string): string {
    return input
      .replace(/[^a-zA-Z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .substring(0, 50);
  }

  async generateFromRaw(
    rawDetail: string,
    title: string,
    options?: CVGenerationOptions,
  ): Promise<CVGenerationResult> {
    const startTime = Date.now();
    this.logger.info("CV generation from raw started", { title });

    // 1. Parse profile
    const profile = parseProfile(this.profilePath);
    this.logger.info("Profile loaded", {
      name: profile.header.name,
      profilePath: this.profilePath,
    });

    // 2. Load design template
    const designPath = options?.designFile || this.defaultDesignFile || this.getDesignPath(this.defaultTheme);
    const designYaml = readFileSync(designPath, "utf-8");
    this.logger.info("Design template loaded", { designPath });

    // 3. Determine output directory
    const outputDir = this.computeOutputDirFromTitle(title);
    mkdirSync(outputDir, { recursive: true });
    this.logger.info("Output directory created", { outputDir });

    // 4. Generate sections via LLM
    let sectionsYaml: string;
    let llmCalls = 0;

    const provider =
      this.llmProvider ?? new GeminiProvider({ logger: this.logger.child({ provider: "gemini" }) });

    llmCalls++;
    sectionsYaml = await provider.generateSections(
      profile.body,
      rawDetail,
      "Unknown",
      title,
    );

    this.logger.info("LLM sections generated", {
      llmCalls,
      sectionsYamlLength: sectionsYaml.length,
    });

    // 5. Merge and write cv.yaml
    const cvYaml = mergeCV({
      header: profile.header,
      sectionsYaml,
      designYaml,
    });
    let processedYaml = cvYaml;
    processedYaml = processedYaml.replace(/US\$/g, "USD ");
    processedYaml = processedYaml.replace(/\$([0-9])/g, "USD $1");
    processedYaml = processedYaml.replace(/\(Early Adopter\)/g, "");
    processedYaml = processedYaml.replace(/Early Adopter/g, "");

    const yamlPath = join(outputDir, "cv.yaml");
    writeFileSync(yamlPath, processedYaml, "utf-8");
    this.logger.info("cv.yaml written", { yamlPath, sizeBytes: processedYaml.length });

    // 6. Run rendercv with retry loop for validation errors
    let pdfPath = "";
    let rendercvAttempts = 0;

    while (rendercvAttempts <= this.maxRetries) {
      rendercvAttempts++;
      this.logger.info("Running rendercv", { attempt: rendercvAttempts, maxRetries: this.maxRetries + 1 });

      try {
        pdfPath = await this.runRenderCV(yamlPath, outputDir);

        const sanitizedName = this.sanitizeFilename(profile.header.name);
        const sanitizedTitle = this.sanitizeFilename(title);
        const targetPdfName = `${sanitizedName}_${sanitizedTitle}_CV.pdf`;
        const targetPdfPath = join(outputDir, targetPdfName);
        if (pdfPath !== targetPdfPath) {
          renameSync(pdfPath, targetPdfPath);
          this.logger.info("PDF renamed", { from: pdfPath, to: targetPdfPath });
          pdfPath = targetPdfPath;
        }

        this.logger.info("rendercv succeeded", { attempt: rendercvAttempts, pdfPath });
        break;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);

        if (
          errorMessage.includes("Validation error") ||
          errorMessage.includes("pydantic") ||
          errorMessage.includes("Invalid") ||
          errorMessage.includes("yaml") ||
          errorMessage.includes("schema")
        ) {
          if (rendercvAttempts > this.maxRetries) {
            this.logger.error("rendercv validation failed after max retries", {
              attempts: rendercvAttempts,
              lastError: errorMessage,
            });
            throw new Error(
              `rendercv validation failed after ${this.maxRetries} retries. Last error: ${errorMessage}`
            );
          }

          this.logger.warn("rendercv validation error, asking LLM to fix", {
            attempt: rendercvAttempts,
            error: errorMessage,
          });

          try {
            llmCalls++;
            sectionsYaml = await provider.fixSections(sectionsYaml, errorMessage);
          } catch (fixError) {
            const fixErrMsg = fixError instanceof Error ? fixError.message : String(fixError);
            this.logger.error("Failed to fix YAML", { error: fixErrMsg });
            throw new Error(`Failed to fix YAML: ${fixErrMsg}`);
          }

          const fixedCvYaml = mergeCV({
            header: profile.header,
            sectionsYaml,
            designYaml,
          });
          writeFileSync(yamlPath, fixedCvYaml, "utf-8");
          this.logger.info("Fixed cv.yaml rewritten", { yamlPath });
        } else {
          this.logger.error("rendercv non-validation error, aborting", { error: errorMessage });
          throw error;
        }
      }
    }

    const totalDuration = Date.now() - startTime;
    this.logger.info("CV generation from raw completed", {
      title,
      totalDurationMs: totalDuration,
      llmCalls,
      rendercvAttempts,
      outputDir,
      pdfPath,
      yamlPath,
    });

    return {
      pdfPath,
      yamlPath,
      outputDir,
    };
  }
}
