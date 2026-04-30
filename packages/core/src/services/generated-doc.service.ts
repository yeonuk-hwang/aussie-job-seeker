import type { GeneratedDocRepository } from "../repositories/generated-doc-repository";
import type { GeneratedDoc, NewGeneratedDoc } from "../schema";
import { createLogger } from "./logger.service";
import type { Logger } from "./logger.service";

export class GeneratedDocService {
  private logger: Logger;

  constructor(private repository: GeneratedDocRepository) {
    this.logger = createLogger("GeneratedDocService");
  }

  async record(
    jobId: number,
    outputDir: string,
    cvPdfPath: string,
    cvYamlPath: string,
    coverLetterPdfPath: string,
    coverLetterTypPath: string,
  ): Promise<GeneratedDoc> {
    this.logger.info("Recording generated doc", { jobId, outputDir });

    // Delete any existing doc for this job (keep only latest)
    await this.repository.deleteByJobId(jobId);

    const doc = await this.repository.add({
      job_id: jobId,
      output_dir: outputDir,
      cv_pdf_path: cvPdfPath,
      cv_yaml_path: cvYamlPath,
      cover_letter_pdf_path: coverLetterPdfPath,
      cover_letter_typ_path: coverLetterTypPath,
    });

    this.logger.info("Recorded generated doc", { id: doc.id, jobId });
    return doc;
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
