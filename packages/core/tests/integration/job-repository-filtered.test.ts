import { test, expect, describe, beforeEach } from "bun:test";
import { SQLiteJobRepository } from "../../src/repositories/job-repository";
import { SQLiteExcludedCompanyRepository } from "../../src/repositories/excluded-company-repository";
import { createTestDatabase } from "./test-utils/test-utils";
import type { drizzle } from "drizzle-orm/bun-sqlite";

describe("SQLiteJobRepository - filtered and applied", () => {
  let db: ReturnType<typeof drizzle>;
  let jobRepo: SQLiteJobRepository;
  let excludedRepo: SQLiteExcludedCompanyRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    jobRepo = new SQLiteJobRepository(db);
    excludedRepo = new SQLiteExcludedCompanyRepository(db);
  });

  test("getFilteredJobs should exclude filtered and excluded companies", async () => {
    const now = new Date();

    await jobRepo.createJob({
      posting_id: "p1",
      platform: "seek",
      company_name: "Acme Corp",
      position: "Senior Dev",
      url: "https://seek.com.au/job1",
      is_filtered: false,
      analyzed_at: now,
    });

    await jobRepo.createJob({
      posting_id: "p2",
      platform: "seek",
      company_name: "Bad Corp",
      position: "Junior Dev",
      url: "https://seek.com.au/job2",
      is_filtered: false,
      analyzed_at: now,
    });

    await jobRepo.createJob({
      posting_id: "p3",
      platform: "seek",
      company_name: "Filtered Corp",
      position: "DevOps",
      url: "https://seek.com.au/job3",
      is_filtered: true,
      analyzed_at: now,
    });

    await excludedRepo.addExcludedCompany("Bad Corp");

    const filtered = await jobRepo.getFilteredJobs(["Bad Corp"]);
    expect(filtered).toHaveLength(1);
    expect(filtered[0].company_name).toBe("Acme Corp");
  });

  test("getFilteredJobs should sort by analyzed_at DESC", async () => {
    const date1 = new Date("2024-01-01");
    const date2 = new Date("2024-06-01");

    await jobRepo.createJob({
      posting_id: "p1",
      platform: "seek",
      company_name: "Old Corp",
      position: "Dev",
      url: "https://seek.com.au/job1",
      analyzed_at: date1,
    });

    await jobRepo.createJob({
      posting_id: "p2",
      platform: "seek",
      company_name: "New Corp",
      position: "Dev",
      url: "https://seek.com.au/job2",
      analyzed_at: date2,
    });

    const filtered = await jobRepo.getFilteredJobs([]);
    expect(filtered).toHaveLength(2);
    expect(filtered[0].company_name).toBe("New Corp");
    expect(filtered[1].company_name).toBe("Old Corp");
  });

  test("getAppliedJobs should return only applied jobs", async () => {
    await jobRepo.createJob({
      posting_id: "p1",
      platform: "seek",
      company_name: "Acme",
      position: "Dev",
      url: "https://seek.com.au/job1",
      applied_at: new Date(),
    });

    await jobRepo.createJob({
      posting_id: "p2",
      platform: "seek",
      company_name: "Beta",
      position: "Dev",
      url: "https://seek.com.au/job2",
      applied_at: null,
    });

    const applied = await jobRepo.getAppliedJobs();
    expect(applied).toHaveLength(1);
    expect(applied[0].company_name).toBe("Acme");
  });
});
