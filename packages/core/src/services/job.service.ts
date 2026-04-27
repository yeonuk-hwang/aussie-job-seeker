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
      const job = await this.repository.getByPostingId(id.toString(), "seek");
      // getByPostingId expects posting_id, not id... let's use a different approach
      // For now, fallback to all jobs filter since SQLiteJobRepository doesn't have getById
      const jobs = await this.repository.getAllJobs();
      const found = jobs.find((j) => j.id === id) || null;
      
      if (found) {
        this.logger.debug("Found job", { id, position: found.position });
      } else {
        this.logger.debug("Job not found", { id });
      }
      
      return found;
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

}
