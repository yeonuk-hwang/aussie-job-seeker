import type {
  JobRepository,
} from "../src/repositories/job-repository";
import type {
  SearchUrlRepository,
} from "../src/repositories/search-url-repository";
import type {
  JobApplicationRepository,
} from "../src/repositories/job-application-repository";
import type { Job, NewJob, SearchUrl, NewSearchUrl, JobApplication, NewJobApplication } from "../src/schema";
import type { JobAnalysisResult } from "../src/llm/schemas";

export class InMemoryJobRepository implements JobRepository {
  private jobs: Job[] = [];
  private nextId = 1;

  async createJob(job: NewJob): Promise<Job> {
    const existing = await this.getByPostingId(job.posting_id, job.platform);
    if (existing) {
      throw new Error(
        `Job with posting_id '${job.posting_id}' and platform '${job.platform}' already exists (id: ${existing.id})`,
      );
    }

    const newJob: Job = {
      id: this.nextId++,
      posting_id: job.posting_id,
      platform: job.platform,
      company_name: job.company_name ?? null,
      position: job.position,
      url: job.url,
      raw_detail: job.raw_detail ?? null,
      company_summary: job.company_summary ?? null,
      position_summary: job.position_summary ?? null,
      requirements_summary: job.requirements_summary ?? null,
      tech_stack: job.tech_stack ?? null,
      location_suburb: job.location_suburb ?? null,
      location_city: job.location_city ?? null,
      work_type: job.work_type ?? null,
      work_model: job.work_model ?? null,
      posted_at: job.posted_at ?? null,
      is_filtered: job.is_filtered ?? false,
      filter_category: job.filter_category ?? null,
      filter_explanation: job.filter_explanation ?? null,
      analyzed_at: job.analyzed_at ?? null,
      created_at: new Date(),
      updated_at: new Date(),
    };

    this.jobs.push(newJob);
    return newJob;
  }

  async updateJob(id: number, job: Partial<NewJob>): Promise<Job | null> {
    const idx = this.jobs.findIndex((j) => j.id === id);
    if (idx === -1) return null;

    this.jobs[idx] = { ...this.jobs[idx]!, ...job, updated_at: new Date() };
    return this.jobs[idx]!;
  }

  async existsByPostingId(
    postingId: string,
    platform: "seek" | "linkedin",
  ): Promise<boolean> {
    return (await this.getByPostingId(postingId, platform)) !== null;
  }

  async getByPostingId(
    postingId: string,
    platform: "seek" | "linkedin",
  ): Promise<Job | null> {
    return (
      this.jobs.find(
        (j) => j.posting_id === postingId && j.platform === platform,
      ) || null
    );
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
    analysis: JobAnalysisResult,
  ): Promise<Job> {
    const existing = await this.getByPostingId(
      jobData.posting_id,
      jobData.platform,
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
      return (await this.updateJob(existing.id!, jobValues)) as Job;
    }

    return await this.createJob(jobValues);
  }

  async linkJobToSearchUrl(
    _jobId: number,
    _searchUrlId: number,
  ): Promise<void> {
    // No-op for in-memory
  }

  async getJobsBySearchUrlId(_searchUrlId: number): Promise<Job[]> {
    return this.jobs;
  }

  async getAllJobs(): Promise<Job[]> {
    return this.jobs;
  }

  async getFilteredJobs(excludedCompanyNames: string[]): Promise<Job[]> {
    const excludedSet = new Set(
      excludedCompanyNames.map((n) => n.toLowerCase().trim()),
    );
    return this.jobs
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

  async getCompletedPostingIdsByPlatform(
    platform: "seek" | "linkedin",
  ): Promise<Set<string>> {
    const results = this.jobs.filter(
      (j) => j.platform === platform && j.analyzed_at !== null,
    );
    return new Set(results.map((r) => r.posting_id));
  }
}

export class InMemorySearchUrlRepository implements SearchUrlRepository {
  private urls: SearchUrl[] = [];
  private nextId = 1;

  async saveSearchUrl(searchUrl: NewSearchUrl): Promise<SearchUrl> {
    const existing = await this.getSearchUrlByUrl(searchUrl.url);
    if (existing) return existing;

    const newUrl: SearchUrl = {
      id: this.nextId++,
      url: searchUrl.url,
      title: searchUrl.title ?? null,
      platform: searchUrl.platform,
      enabled: searchUrl.enabled ?? true,
      created_at: new Date(),
    };
    this.urls.push(newUrl);
    return newUrl;
  }

  async getSearchUrlByUrl(url: string): Promise<SearchUrl | null> {
    return this.urls.find((u) => u.url === url) || null;
  }

  async getAllSearchUrls(): Promise<SearchUrl[]> {
    return this.urls;
  }

  async getEnabledSearchUrls(): Promise<SearchUrl[]> {
    return this.urls.filter((u) => u.enabled);
  }

  async toggleSearchUrl(
    id: number,
    enabled: boolean,
  ): Promise<SearchUrl | null> {
    const url = this.urls.find((u) => u.id === id);
    if (!url) return null;
    url.enabled = enabled;
    return url;
  }

  async getSearchUrlById(id: number): Promise<SearchUrl | null> {
    return this.urls.find((u) => u.id === id) || null;
  }

  async updateSearchUrl(id: number, data: Partial<NewSearchUrl>): Promise<SearchUrl | null> {
    const url = this.urls.find((u) => u.id === id);
    if (!url) return null;
    if (data.url !== undefined) url.url = data.url;
    if (data.title !== undefined) url.title = data.title;
    if (data.platform !== undefined) url.platform = data.platform;
    if (data.enabled !== undefined) url.enabled = data.enabled;
    return url;
  }

  async deleteSearchUrl(id: number): Promise<boolean> {
    const idx = this.urls.findIndex((u) => u.id === id);
    if (idx === -1) return false;
    this.urls.splice(idx, 1);
    return true;
  }
}

export class InMemoryJobApplicationRepository implements JobApplicationRepository {
  private entries: JobApplication[] = [];
  private nextId = 1;

  async addStatusChange(
    jobId: number,
    status: string,
    notes?: string | null,
  ): Promise<JobApplication> {
    const entry: JobApplication = {
      id: this.nextId++,
      job_id: jobId,
      status: status as any,
      notes: notes || null,
      changed_at: new Date(),
    };
    this.entries.push(entry);
    return entry;
  }

  async getCurrentStatus(jobId: number): Promise<JobApplication | null> {
    const jobEntries = this.entries
      .filter((e) => e.job_id === jobId)
      .sort((a, b) => {
        const aTime = a.changed_at ? new Date(a.changed_at).getTime() : 0;
        const bTime = b.changed_at ? new Date(b.changed_at).getTime() : 0;
        return bTime - aTime;
      });
    return jobEntries[0] || null;
  }

  async getHistory(jobId: number): Promise<JobApplication[]> {
    return this.entries
      .filter((e) => e.job_id === jobId)
      .sort((a, b) => {
        const aTime = a.changed_at ? new Date(a.changed_at).getTime() : 0;
        const bTime = b.changed_at ? new Date(b.changed_at).getTime() : 0;
        return bTime - aTime;
      });
  }

  async getJobIdsWithApplications(): Promise<number[]> {
    const ids = new Set(this.entries.map((e) => e.job_id));
    return Array.from(ids);
  }

  async hasApplications(jobId: number): Promise<boolean> {
    return this.entries.some((e) => e.job_id === jobId);
  }

  async deleteAllForJob(jobId: number): Promise<void> {
    this.entries = this.entries.filter((e) => e.job_id !== jobId);
  }
}
