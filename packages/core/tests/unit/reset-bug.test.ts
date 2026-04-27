import { test, expect, describe } from "bun:test";
import { InMemoryJobRepository, InMemoryJobApplicationRepository } from "../../src/test/in-memory-repositories";
import { JobApplicationService } from "../../src/services/job-application.service";

describe("Reset (Not Applied) bug", () => {
  test("transitionStatus(null) should reset the job to not-applied state", async () => {
    const jobRepo = new InMemoryJobRepository();
    const appRepo = new InMemoryJobApplicationRepository();
    const service = new JobApplicationService(appRepo, jobRepo);

    const job = await jobRepo.createJob({
      posting_id: "p1",
      platform: "seek",
      position: "Dev",
      url: "http://example.com",
      raw_detail: "detail",
    });

    // Apply the job
    await service.transitionStatus(job.id!, "APPLIED");
    expect(await service.isApplied(job.id!)).toBe(true);
    expect(await service.getCurrentStatus(job.id!)).toBe("APPLIED");

    // Reset
    await service.transitionStatus(job.id!, null);

    // BUG: job still appears applied after reset
    expect(await service.isApplied(job.id!)).toBe(false);
    expect(await service.getCurrentStatus(job.id!)).toBeNull();
  });
});
