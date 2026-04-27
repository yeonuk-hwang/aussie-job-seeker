import type { drizzle } from "drizzle-orm/bun-sqlite";
import { jobApplications } from "../schema";
import type { JobApplication, NewJobApplication } from "../schema";
import { eq, desc } from "drizzle-orm";

export interface JobApplicationRepository {
  // Record a new status change for a job
  addStatusChange(jobId: number, status: string, notes?: string | null): Promise<JobApplication>;

  // Get the most recent status for a job
  getCurrentStatus(jobId: number): Promise<JobApplication | null>;

  // Get full history of status changes for a job
  getHistory(jobId: number): Promise<JobApplication[]>;

  // Delete all application entries for a job (reset to not applied)
  deleteAllForJob(jobId: number): Promise<void>;

  // Get all jobs that have at least one application entry
  getJobIdsWithApplications(): Promise<number[]>;

  // Check if a job has any application entries
  hasApplications(jobId: number): Promise<boolean>;
}

export class SQLiteJobApplicationRepository implements JobApplicationRepository {
  constructor(private db: ReturnType<typeof drizzle>) {}

  async addStatusChange(
    jobId: number,
    status: string,
    notes?: string | null,
  ): Promise<JobApplication> {
    const newEntry: NewJobApplication = {
      job_id: jobId,
      status: status as any,
      notes: notes || null,
    };

    const [saved] = await this.db
      .insert(jobApplications)
      .values(newEntry)
      .returning();

    return saved!;
  }

  async getCurrentStatus(jobId: number): Promise<JobApplication | null> {
    const [result] = await this.db
      .select()
      .from(jobApplications)
      .where(eq(jobApplications.job_id, jobId))
      .orderBy(desc(jobApplications.changed_at))
      .limit(1);

    return result || null;
  }

  async getHistory(jobId: number): Promise<JobApplication[]> {
    return await this.db
      .select()
      .from(jobApplications)
      .where(eq(jobApplications.job_id, jobId))
      .orderBy(desc(jobApplications.changed_at));
  }

  async getJobIdsWithApplications(): Promise<number[]> {
    const results = await this.db
      .select({ job_id: jobApplications.job_id })
      .from(jobApplications)
      .groupBy(jobApplications.job_id);

    return results.map((r) => r.job_id);
  }

  async hasApplications(jobId: number): Promise<boolean> {
    const [result] = await this.db
      .select()
      .from(jobApplications)
      .where(eq(jobApplications.job_id, jobId))
      .limit(1);

    return !!result;
  }

  async deleteAllForJob(jobId: number): Promise<void> {
    await this.db
      .delete(jobApplications)
      .where(eq(jobApplications.job_id, jobId));
  }
}
