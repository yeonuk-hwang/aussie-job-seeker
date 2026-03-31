import { getDatabase } from "../db";
import { jobs, jobSearchUrls } from "../schema";
import type { Job, NewJob } from "../schema";
import type { JobAnalysisResult } from "../llm/analyzer";
import { eq, and } from "drizzle-orm";

export class JobRepository {
  async saveJob(job: NewJob): Promise<Job> {
    const db = getDatabase();

    const [existing] = await db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.platform, job.platform),
          eq(jobs.posting_id, job.posting_id),
        ),
      );

    if (existing) {
      return existing;
    }

    const [saved] = await db
      .insert(jobs)
      .values({
        posting_id: job.posting_id,
        platform: job.platform,
        company_name: job.company_name,
        position: job.position,
        url: job.url,
        raw_detail: job.raw_detail,
        company_summary: job.company_summary,
        position_summary: job.position_summary,
        requirements_summary: job.requirements_summary,
        tech_stack: job.tech_stack,
        location_suburb: job.location_suburb,
        location_city: job.location_city,
        work_type: job.work_type,
        work_model: job.work_model,
        is_filtered: job.is_filtered,
        filter_category: job.filter_category,
        filter_explanation: job.filter_explanation,
        analyzed_at: job.analyzed_at,
      })
      .returning();

    return saved!;
  }

  /**
   * Save job with LLM analysis results
   */
  async saveJobWithAnalysis(
    jobData: {
      posting_id: string;
      platform: "seek" | "linkedin";
      company_name?: string | null;
      position: string;
      url: string;
      raw_detail: string;
    },
    analysis: JobAnalysisResult
  ): Promise<Job> {
    const db = getDatabase();

    // Check if job already exists
    const [existing] = await db
      .select()
      .from(jobs)
      .where(
        and(
          eq(jobs.platform, jobData.platform),
          eq(jobs.posting_id, jobData.posting_id),
        ),
      );

    const jobValues: NewJob = {
      posting_id: jobData.posting_id,
      platform: jobData.platform,
      company_name: jobData.company_name,
      position: jobData.position,
      url: jobData.url,
      raw_detail: jobData.raw_detail,
      company_summary: analysis.companySummary,
      position_summary: analysis.positionSummary,
      requirements_summary: analysis.requirementsSummary,
      tech_stack: JSON.stringify(analysis.techStack),
      location_suburb: analysis.location.suburb,
      location_city: analysis.location.city,
      work_type: analysis.workType,
      work_model: analysis.workModel,
      is_filtered: analysis.isFiltered,
      filter_category: analysis.filterCategory,
      filter_explanation: analysis.filterExplanation,
      analyzed_at: new Date(),
    };

    if (existing) {
      // Update existing job with analysis
      const [updated] = await db
        .update(jobs)
        .set({
          ...jobValues,
          updated_at: new Date(),
        })
        .where(eq(jobs.id, existing.id))
        .returning();
      return updated!;
    }

    // Insert new job
    const [saved] = await db.insert(jobs).values(jobValues).returning();
    return saved!;
  }

  async linkJobToSearchUrl(jobId: number, searchUrlId: number): Promise<void> {
    const db = getDatabase();

    await db
      .insert(jobSearchUrls)
      .values({
        job_id: jobId,
        search_url_id: searchUrlId,
      })
      .onConflictDoNothing();
  }

  async getJobsBySearchUrlId(searchUrlId: number): Promise<Job[]> {
    const db = getDatabase();
    const results = await db
      .select({ job: jobs })
      .from(jobSearchUrls)
      .innerJoin(jobs, eq(jobSearchUrls.job_id, jobs.id))
      .where(eq(jobSearchUrls.search_url_id, searchUrlId));
    return results.map((r) => r.job);
  }

  async getAllJobs(): Promise<Job[]> {
    const db = getDatabase();
    return await db.select().from(jobs);
  }

  async getJobByPostingId(
    postingId: string,
    platform: "seek" | "linkedin",
  ): Promise<Job | null> {
    const db = getDatabase();
    const [job] = await db
      .select()
      .from(jobs)
      .where(and(eq(jobs.posting_id, postingId), eq(jobs.platform, platform)));
    return job || null;
  }

  async getCompletedPostingIdsByPlatform(
    platform: "seek" | "linkedin",
  ): Promise<Set<string>> {
    const db = getDatabase();
    const results = await db
      .select({ posting_id: jobs.posting_id })
      .from(jobs)
      .where(
        and(
          eq(jobs.platform, platform),
          // Consider a job "completed" if it has been analyzed
          // (has analyzed_at timestamp and raw_detail is not null)
          eq(jobs.analyzed_at, jobs.analyzed_at), // not null check
        )
      );

    return new Set(results.map((r) => r.posting_id));
  }
}
