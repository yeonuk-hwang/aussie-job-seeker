import type { JobRepository } from "../repositories";
import type { BaseScraper } from "../scrapers";
import type { ScraperResult } from "../types";
import type { LLMProvider } from "../llm";
import { analyzeJobPosting } from "../llm";
import { createLogger } from "./logger.service";

export interface JobProcessResult {
  saved: boolean;
  error?: string;
}

export class JobProcessor {
  private logger = createLogger("JobProcessor");

  constructor(
    private jobRepo: JobRepository,
    private llmProvider?: LLMProvider,
  ) {}

  async process(
    job: ScraperResult["jobs"][number],
    scraper: BaseScraper,
    searchUrlId: number,
  ): Promise<JobProcessResult> {
    try {
      this.logger.debug("Fetching job detail", { postingId: job.posting_id });
      const detailResult = await scraper.fetchJobDetail(job.posting_id);

      if (!detailResult.detail) {
        this.logger.warn("No detail fetched for job", {
          postingId: job.posting_id,
          error: detailResult.error,
        });
        return { saved: false, error: detailResult.error };
      }

      this.logger.debug("Job detail fetched", {
        postingId: job.posting_id,
        detailLength: detailResult.detail.length,
      });

      this.logger.debug("Analyzing job with LLM", {
        postingId: job.posting_id,
      });
      const analysis = await analyzeJobPosting(
        detailResult.detail,
        this.llmProvider,
      );
      this.logger.info("LLM analysis completed", {
        postingId: job.posting_id,
        isFiltered: analysis.isFiltered,
        techStack: analysis.techStack.slice(0, 5),
      });

      this.logger.debug("Saving job with analysis", {
        postingId: job.posting_id,
      });
      const savedJob = await this.jobRepo.saveJobWithAnalysis(
        {
          posting_id: job.posting_id,
          platform: job.platform,
          company_name: job.company_name,
          position: job.position,
          url: job.url,
          raw_detail: detailResult.detail,
        },
        analysis,
      );
      this.logger.info("Job saved", {
        jobId: savedJob.id,
        postingId: job.posting_id,
      });

      if (savedJob.id) {
        this.logger.debug("Linking job to search URL", {
          jobId: savedJob.id,
          searchUrlId,
        });
        await this.jobRepo.linkJobToSearchUrl(savedJob.id, searchUrlId);
        this.logger.debug("Job linked to search URL", {
          jobId: savedJob.id,
          searchUrlId,
        });
      }

      return { saved: true };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error("Failed to process job", {
        postingId: job.posting_id,
        error: errorMessage,
      });
      return { saved: false, error: errorMessage };
    }
  }
}
