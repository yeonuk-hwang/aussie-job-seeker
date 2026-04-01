import type { Job } from "../schema";
import type { JobRepository } from "../repositories";
import { createLogger } from "./logger.service";

export class JobService {
  private logger = createLogger("JobService");

  constructor(private repository: JobRepository) {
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
        filtered: filtered.length 
      });
      return filtered;
    } catch (error) {
      this.logger.error("Failed to list filtered jobs", error);
      throw error;
    }
  }
}
