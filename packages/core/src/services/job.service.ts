import type { Job } from "../schema";
import type { JobRepository } from "../repositories";
import type { ExcludedCompanyRepository } from "../repositories/excluded-company-repository";
import { createLogger } from "./logger.service";

export class JobService {
  private logger = createLogger("JobService");

  constructor(
    private repository: JobRepository,
    private excludedCompanyRepo?: ExcludedCompanyRepository,
  ) {
    this.logger.info("JobService initialized");
  }

  async list(): Promise<Job[]> {
    this.logger.debug("Listing all jobs");

    try {
      const jobs = await this.repository.getAllJobs();
      this.logger.info("Retrieved jobs", { count: jobs.length });
      return jobs;
    } catch (error) {
      this.logger.error("Failed to list jobs", error);
      throw error;
    }
  }

  async listPassedFilter(): Promise<Job[]> {
    this.logger.debug("Listing jobs that passed filter");

    try {
      const excludedNames = this.excludedCompanyRepo
        ? (await this.excludedCompanyRepo.getAllExcludedCompanies()).map(
            (e) => e.company_name,
          )
        : [];
      const jobs = await this.repository.getFilteredJobs(excludedNames);
      this.logger.info("Retrieved filtered jobs", { count: jobs.length });
      return jobs;
    } catch (error) {
      this.logger.error("Failed to list filtered jobs", error);
      throw error;
    }
  }

  async listApplied(): Promise<Job[]> {
    this.logger.debug("Listing applied jobs");

    try {
      const jobs = await this.repository.getAppliedJobs();
      this.logger.info("Retrieved applied jobs", { count: jobs.length });
      return jobs;
    } catch (error) {
      this.logger.error("Failed to list applied jobs", error);
      throw error;
    }
  }

  async listBySearchUrl(searchUrlId: number): Promise<Job[]> {
    this.logger.debug("Listing jobs by search URL", { searchUrlId });
    
    try {
      const jobs = await this.repository.getJobsBySearchUrlId(searchUrlId);
      this.logger.info("Retrieved jobs for search URL", { 
        searchUrlId, 
        count: jobs.length 
      });
      return jobs;
    } catch (error) {
      this.logger.error("Failed to list jobs by search URL", { searchUrlId, error });
      throw error;
    }
  }

  async getById(id: number): Promise<Job | null> {
    this.logger.debug("Getting job by ID", { id });
    
    try {
      const jobs = await this.repository.getAllJobs();
      const job = jobs.find((j) => j.id === id) || null;
      
      if (job) {
        this.logger.debug("Found job", { id, position: job.position });
      } else {
        this.logger.debug("Job not found", { id });
      }
      
      return job;
    } catch (error) {
      this.logger.error("Failed to get job by ID", { id, error });
      throw error;
    }
  }

  async listFiltered(): Promise<Job[]> {
    this.logger.debug("Listing filtered jobs");

    try {
      const jobs = await this.repository.getAllJobs();
      const filtered = jobs.filter((j) => j.is_filtered);
      this.logger.info("Retrieved filtered jobs", {
        total: jobs.length,
        filtered: filtered.length,
      });
      return filtered;
    } catch (error) {
      this.logger.error("Failed to list filtered jobs", error);
      throw error;
    }
  }

  async markAsApplied(id: number): Promise<Job | null> {
    this.logger.info("Marking job as applied", { id });

    try {
      const job = await this.repository.updateJob(id, {
        applied_at: new Date(),
      });

      if (job) {
        this.logger.info("Job marked as applied", { id });
      } else {
        this.logger.warn("Job not found for marking as applied", { id });
      }

      return job;
    } catch (error) {
      this.logger.error("Failed to mark job as applied", { id, error });
      throw error;
    }
  }

  async unmarkApplied(id: number): Promise<Job | null> {
    this.logger.info("Unmarking job as applied", { id });

    try {
      const job = await this.repository.updateJob(id, {
        applied_at: null,
      });

      if (job) {
        this.logger.info("Job unmarked as applied", { id });
      } else {
        this.logger.warn("Job not found for unmarking as applied", { id });
      }

      return job;
    } catch (error) {
      this.logger.error("Failed to unmark job as applied", { id, error });
      throw error;
    }
  }

  async updateStatus(id: number, status: string | null): Promise<Job | null> {
    this.logger.info("Updating job application status", { id, status });

    try {
      const job = await this.repository.updateApplicationStatus(id, status);

      if (job) {
        this.logger.info("Job status updated", { id, status });
      } else {
        this.logger.warn("Job not found for status update", { id });
      }

      return job;
    } catch (error) {
      this.logger.error("Failed to update job status", { id, status, error });
      throw error;
    }
  }
}
