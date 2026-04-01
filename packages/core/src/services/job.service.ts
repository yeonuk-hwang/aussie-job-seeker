import type { Job } from "../schema";
import type { JobRepository } from "../repositories";

export class JobService {
  constructor(private repository: JobRepository) {}

  async list(): Promise<Job[]> {
    return await this.repository.getAllJobs();
  }

  async listBySearchUrl(searchUrlId: number): Promise<Job[]> {
    return await this.repository.getJobsBySearchUrlId(searchUrlId);
  }

  async getById(id: number): Promise<Job | null> {
    // Note: JobRepository doesn't have getById yet, using getAllJobs and filter
    const jobs = await this.repository.getAllJobs();
    return jobs.find((j) => j.id === id) || null;
  }

  async listFiltered(): Promise<Job[]> {
    const jobs = await this.repository.getAllJobs();
    return jobs.filter((j) => j.is_filtered);
  }
}
