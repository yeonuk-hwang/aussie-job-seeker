import type { drizzle } from "drizzle-orm/bun-sqlite";
import { jobs, jobSearchUrls } from "../schema";
import type { Job, NewJob } from "../schema";
import type { JobAnalysisResult } from "../llm/analyzer";
import { eq, and, isNotNull } from "drizzle-orm";

export interface JobRepository {
  // Create a new job - throws error if job already exists
  createJob(job: NewJob): Promise<Job>;
  
  // Update an existing job by ID - returns null if not found
  updateJob(id: number, job: Partial<NewJob>): Promise<Job | null>;
  
  // Check if job exists by posting_id and platform
  existsByPostingId(postingId: string, platform: "seek" | "linkedin"): Promise<boolean>;
  
  // Get job by posting_id and platform
  getByPostingId(postingId: string, platform: "seek" | "linkedin"): Promise<Job | null>;
  
  // Create or update job with LLM analysis (explicit upsert for this specific use case)
  saveJobWithAnalysis(
    jobData: {
      posting_id: string;
      platform: "seek" | "linkedin";
      company_name?: string | null;
      position: string;
      url: string;
      raw_detail: string;
    },
    analysis: JobAnalysisResult
  ): Promise<Job>;
  
  // Link job to search URL
  linkJobToSearchUrl(jobId: number, searchUrlId: number): Promise<void>;
  
  // Get jobs by search URL ID
  getJobsBySearchUrlId(searchUrlId: number): Promise<Job[]>;
  
  // Get all jobs
  getAllJobs(): Promise<Job[]>;

  // Get jobs that passed the filter (is_filtered = false) and are not from excluded companies
  getFilteredJobs(excludedCompanyNames: string[]): Promise<Job[]>;

  // Get applied jobs (applied_at is not null)
  getAppliedJobs(): Promise<Job[]>;

  // Update application status
  updateApplicationStatus(id: number, status: string | null): Promise<Job | null>;

  // Get completed job posting IDs by platform
  getCompletedPostingIdsByPlatform(platform: "seek" | "linkedin"): Promise<Set<string>>;
}

export class SQLiteJobRepository implements JobRepository {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async createJob(job: NewJob): Promise<Job> {
    // Check if job already exists
    const existing = await this.getByPostingId(job.posting_id, job.platform);
    if (existing) {
      throw new Error(
        `Job with posting_id '${job.posting_id}' and platform '${job.platform}' already exists (id: ${existing.id})`
      );
    }

    const [saved] = await this.db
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
        posted_at: job.posted_at,
        location_suburb: job.location_suburb,
        location_city: job.location_city,
        work_type: job.work_type,
        work_model: job.work_model,
        is_filtered: job.is_filtered,
        filter_category: job.filter_category,
        filter_explanation: job.filter_explanation,
        analyzed_at: job.analyzed_at,
        applied_at: job.applied_at,
      })
      .returning();

    return saved!;
  }

  async updateJob(id: number, job: Partial<NewJob>): Promise<Job | null> {
    const [existing] = await this.db
      .select()
      .from(jobs)
      .where(eq(jobs.id, id));

    if (!existing) {
      return null;
    }

    const [updated] = await this.db
      .update(jobs)
      .set({
        ...job,
        updated_at: new Date(),
      })
      .where(eq(jobs.id, id))
      .returning();

    return updated!;
  }

  async existsByPostingId(
    postingId: string,
    platform: "seek" | "linkedin"
  ): Promise<boolean> {
    const job = await this.getByPostingId(postingId, platform);
    return job !== null;
  }

  async getByPostingId(
    postingId: string,
    platform: "seek" | "linkedin"
  ): Promise<Job | null> {
    const [job] = await this.db
      .select()
      .from(jobs)
      .where(and(eq(jobs.posting_id, postingId), eq(jobs.platform, platform)));
    return job || null;
  }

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
    const existing = await this.getByPostingId(jobData.posting_id, jobData.platform);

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
      posted_at: analysis.postedAt,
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
      return await this.updateJob(existing.id!, jobValues) as Job;
    }

    return await this.createJob(jobValues);
  }

  async linkJobToSearchUrl(jobId: number, searchUrlId: number): Promise<void> {
    await this.db
      .insert(jobSearchUrls)
      .values({
        job_id: jobId,
        search_url_id: searchUrlId,
      })
      .onConflictDoNothing();
  }

  async getJobsBySearchUrlId(searchUrlId: number): Promise<Job[]> {
    const results = await this.db
      .select({ job: jobs })
      .from(jobSearchUrls)
      .innerJoin(jobs, eq(jobSearchUrls.job_id, jobs.id))
      .where(eq(jobSearchUrls.search_url_id, searchUrlId));
    return results.map((r) => r.job);
  }

  async getAllJobs(): Promise<Job[]> {
    return await this.db.select().from(jobs);
  }

  async getFilteredJobs(excludedCompanyNames: string[]): Promise<Job[]> {
    const all = await this.db.select().from(jobs);
    const excludedSet = new Set(
      excludedCompanyNames.map((n) => n.toLowerCase().trim()),
    );
    return all
      .filter((j) => !j.is_filtered)
      .filter((j) => {
        if (!j.company_name) return true;
        return !excludedSet.has(j.company_name.toLowerCase().trim());
      })
      .sort((a, b) => {
        const aTime = a.analyzed_at ? new Date(a.analyzed_at).getTime() : 0;
        const bTime = b.analyzed_at ? new Date(b.analyzed_at).getTime() : 0;
        return bTime - aTime;
      });
  }

  async getAppliedJobs(): Promise<Job[]> {
    const all = await this.db.select().from(jobs);
    return all
      .filter((j) => j.applied_at != null)
      .sort((a, b) => {
        const aTime = a.analyzed_at ? new Date(a.analyzed_at).getTime() : 0;
        const bTime = b.analyzed_at ? new Date(b.analyzed_at).getTime() : 0;
        return bTime - aTime;
      });
  }

  async updateApplicationStatus(id: number, status: string | null): Promise<Job | null> {
    const [existing] = await this.db
      .select()
      .from(jobs)
      .where(eq(jobs.id, id));

    if (!existing) {
      return null;
    }

    const updateData: Partial<NewJob> = {
      application_status: status as any,
    };

    // Set applied_at when transitioning to a non-null status for the first time
    if (status && !existing.applied_at) {
      updateData.applied_at = new Date();
    }

    // Clear applied_at when status becomes null
    if (!status) {
      updateData.applied_at = null;
    }

    const [updated] = await this.db
      .update(jobs)
      .set(updateData)
      .where(eq(jobs.id, id))
      .returning();

    return updated || null;
  }

  async getCompletedPostingIdsByPlatform(
    platform: "seek" | "linkedin"
  ): Promise<Set<string>> {
    const results = await this.db
      .select({ posting_id: jobs.posting_id })
      .from(jobs)
      .where(
        and(
          eq(jobs.platform, platform),
          isNotNull(jobs.analyzed_at),
        )
      );

    return new Set(results.map((r) => r.posting_id));
  }
}
