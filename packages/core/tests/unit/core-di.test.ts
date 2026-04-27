import { describe, it, expect, beforeEach } from "bun:test";
import { JobSeekerCore } from "../../src/core";
import { SearchUrlService } from "../../src/services/search-url.service";
import { JobService } from "../../src/services/job.service";
import { JobApplicationService } from "../../src/services/job-application.service";
import {
  InMemoryJobRepository,
  InMemorySearchUrlRepository,
  InMemoryJobApplicationRepository,
} from "../../src/test/in-memory-repositories";

describe("JobSeekerCore with DI", () => {
  let core: JobSeekerCore;

  beforeEach(() => {
    const jobRepo = new InMemoryJobRepository();
    const searchUrlRepo = new InMemorySearchUrlRepository();
    const jobAppRepo = new InMemoryJobApplicationRepository();

    core = new JobSeekerCore({
      searchUrlService: new SearchUrlService(searchUrlRepo),
      jobService: new JobService(jobRepo),
      excludedCompanyService: {} as any,
      jobApplicationService: new JobApplicationService(jobAppRepo, jobRepo),
      scraperService: {} as any, // scraping not tested here
      databasePath: ":memory:",
    });
  });

  it("should add and list search URLs via facade", async () => {
    const url = await core.urls.add({
      url: "https://seek.com.au/jobs",
      title: "Software Jobs",
    });

    expect(url.id).toBeDefined();
    expect(url.url).toBe("https://seek.com.au/jobs");

    const urls = await core.urls.list();
    expect(urls.length).toBe(1);
    expect(urls[0]!.title).toBe("Software Jobs");
  });

  it("should toggle search URL", async () => {
    const added = await core.urls.add({
      url: "https://seek.com.au/jobs",
    });

    expect(added.enabled).toBe(true);

    const toggled = await core.urls.toggle(added.id!);
    expect(toggled).not.toBeNull();
    expect(toggled!.enabled).toBe(false);
  });

  it("should list jobs via facade", async () => {
    const jobs = await core.jobs.list();
    expect(jobs).toEqual([]);
  });

  it("should transition job application status", async () => {
    const jobRepo = new InMemoryJobRepository();
    const searchUrlRepo = new InMemorySearchUrlRepository();
    const jobAppRepo = new InMemoryJobApplicationRepository();

    const job = await jobRepo.createJob({
      posting_id: "123",
      platform: "seek",
      position: "Dev",
      url: "http://example.com",
      raw_detail: "detail",
    });

    core = new JobSeekerCore({
      searchUrlService: new SearchUrlService(searchUrlRepo),
      jobService: new JobService(jobRepo),
      excludedCompanyService: {} as any,
      jobApplicationService: new JobApplicationService(jobAppRepo, jobRepo),
      scraperService: {} as any,
      databasePath: ":memory:",
    });

    await core.jobApplications.transitionStatus(job.id!, "APPLIED");
    const status = await core.jobApplications.getCurrentStatus(job.id!);
    expect(status).toBe("APPLIED");

    const appliedJobs = await core.jobApplications.listAppliedJobs();
    expect(appliedJobs).toHaveLength(1);
    expect(appliedJobs[0]!.id).toBe(job.id);

    await core.jobApplications.transitionStatus(job.id!, null);
    const resetStatus = await core.jobApplications.getCurrentStatus(job.id!);
    expect(resetStatus).toBeNull(); // reset deletes all entries
  });
});
