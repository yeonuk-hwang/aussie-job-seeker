import { getDatabase } from "../db";
import { jobs, jobSearchUrls, jobAnalysis } from "../schema";
import type { Job, NewJob } from "../schema";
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
      })
      .returning();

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

async getCompletedPostingIdsByPlatform(platform: "seek" | "linkedin"): Promise<Set<string>> {
    const db = getDatabase();
    const results = await db
      .select({ posting_id: jobs.posting_id })
      .from(jobs)
      .innerJoin(jobAnalysis, eq(jobs.id, jobAnalysis.job_id))
      .where(eq(jobs.platform, platform));
    
    return new Set(results.map((r) => r.posting_id));
  }
}