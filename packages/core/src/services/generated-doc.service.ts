import type { GeneratedDocRepository } from "../repositories/generated-doc-repository";
import type { GeneratedDoc } from "../schema";
import { createLogger } from "./logger.service";
import type { Logger } from "./logger.service";

export class GeneratedDocService {
  private logger: Logger;

  constructor(private repository: GeneratedDocRepository) {
    this.logger = createLogger("GeneratedDocService");
  }

  /**
   * Record the start of a generation job.
   * Returns the doc ID so the caller can later mark it complete/failed.
   */
  async start(jobId: number, outputDir: string): Promise<GeneratedDoc> {
    this.logger.info("Recording generation start", { jobId, outputDir });

    // Delete any existing doc for this job (keep only latest)
    await this.repository.deleteByJobId(jobId);

    const doc = await this.repository.add({
      job_id: jobId,
      output_dir: outputDir,
      status: "generating" as any,
    });

    this.logger.info("Generation started", { id: doc.id, jobId });
    return doc;
  }

  /**
   * Mark a generation as completed with all file paths.
   */
  async complete(
    id: number,
    cvPdfPath: string,
    cvYamlPath: string,
    coverLetterPdfPath: string,
    coverLetterTypPath: string,
  ): Promise<void> {
    this.logger.info("Marking generation complete", { id });
    await this.repository.updatePaths(id, cvPdfPath, cvYamlPath, coverLetterPdfPath, coverLetterTypPath);
    await this.repository.updateStatus(id, "completed");
    this.logger.info("Generation completed", { id });
  }

  /**
   * Mark a generation as failed.
   */
  async fail(id: number, errorMessage: string): Promise<void> {
    this.logger.error("Marking generation failed", { id, error: errorMessage });
    await this.repository.updateStatus(id, "failed", errorMessage);
  }

  async getByJobId(jobId: number): Promise<GeneratedDoc | null> {
    return this.repository.getByJobId(jobId);
  }

  async listAll(): Promise<GeneratedDoc[]> {
    return this.repository.getAll();
  }

  async deleteById(id: number): Promise<void> {
    this.logger.info("Deleting generated doc", { id });
    await this.repository.deleteById(id);
  }

  async deleteByJobId(jobId: number): Promise<void> {
    this.logger.info("Deleting generated docs for job", { jobId });
    await this.repository.deleteByJobId(jobId);
  }

  async clearAll(): Promise<void> {
    this.logger.info("Clearing all generated docs");
    await this.repository.deleteAll();
  }
}
