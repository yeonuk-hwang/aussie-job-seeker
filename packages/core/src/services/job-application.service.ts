import type { Job } from "../schema";
import type { JobApplicationRepository } from "../repositories/job-application-repository";
import type { JobRepository } from "../repositories/job-repository";
import { createLogger } from "./logger.service";

export class JobApplicationService {
  private logger = createLogger("JobApplicationService");

  constructor(
    private jobAppRepo: JobApplicationRepository,
    private jobRepo: JobRepository,
  ) {
    this.logger.info("JobApplicationService initialized");
  }

  async getCurrentStatus(jobId: number): Promise<string | null> {
    this.logger.debug("Getting current status", { jobId });
    const entry = await this.jobAppRepo.getCurrentStatus(jobId);
    return entry?.status || null;
  }

  async getHistory(jobId: number) {
    this.logger.debug("Getting application history", { jobId });
    return await this.jobAppRepo.getHistory(jobId);
  }

  async transitionStatus(
    jobId: number,
    newStatus: string | null,
    notes?: string,
  ): Promise<void> {
    this.logger.info("Transitioning status", { jobId, newStatus, notes });

    if (newStatus === null) {
      // Reset — delete all application entries for this job
      await this.jobAppRepo.deleteAllForJob(jobId);
      this.logger.info("Status reset (deleted all entries)", { jobId });
      return;
    }

    await this.jobAppRepo.addStatusChange(jobId, newStatus, notes);
    this.logger.info("Status transition recorded", { jobId, newStatus });
  }

  async listAppliedJobs(): Promise<Job[]> {
    this.logger.debug("Listing applied jobs");

    const jobIds = await this.jobAppRepo.getJobIdsWithApplications();
    if (jobIds.length === 0) {
      return [];
    }

    // Get all jobs and filter by those with applications
    const allJobs = await this.jobRepo.getAllJobs();
    const appliedJobs = allJobs
      .filter((j) => jobIds.includes(j.id!))
      .sort((a, b) => {
        const aTime = a.analyzed_at ? new Date(a.analyzed_at).getTime() : 0;
        const bTime = b.analyzed_at ? new Date(b.analyzed_at).getTime() : 0;
        return bTime - aTime;
      });

    this.logger.info("Retrieved applied jobs", { count: appliedJobs.length });
    return appliedJobs;
  }

  async isApplied(jobId: number): Promise<boolean> {
    return await this.jobAppRepo.hasApplications(jobId);
  }
}
