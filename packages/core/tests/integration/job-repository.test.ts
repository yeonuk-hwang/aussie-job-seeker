import {
  describe,
  it,
  expect,
  beforeEach,
} from "bun:test";
import { SQLiteJobRepository } from "../../src/repositories/job-repository";
import { createTestDatabase } from "./test-utils/test-utils";
import type { drizzle } from "drizzle-orm/bun-sqlite";
import type { JobAnalysisResult } from "../../src/llm/analyzer";

describe("SQLiteJobRepository", () => {
  let db: ReturnType<typeof drizzle>;
  let repository: SQLiteJobRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    repository = new SQLiteJobRepository(db);
  });

  describe("createJob", () => {
    it("should create a new job", async () => {
      const job = await repository.createJob({
        posting_id: "12345",
        platform: "seek",
        company_name: "Test Company",
        position: "Software Engineer",
        url: "https://seek.com/job/12345",
        raw_detail: "Job details",
        analyzed_at: new Date(),
      });

      expect(job.id).toBeDefined();
      expect(job.posting_id).toBe("12345");
      expect(job.platform).toBe("seek");
      expect(job.position).toBe("Software Engineer");
    });

    it("should throw error when job already exists", async () => {
      await repository.createJob({
        posting_id: "12345",
        platform: "seek",
        position: "Software Engineer",
        url: "https://seek.com/job/12345",
        raw_detail: "Job details",
        analyzed_at: new Date(),
      });

      await expect(
        repository.createJob({
          posting_id: "12345",
          platform: "seek",
          position: "Different Position",
          url: "https://seek.com/job/12345",
          raw_detail: "Different details",
          analyzed_at: new Date(),
        })
      ).rejects.toThrow("already exists");
    });
  });

  describe("updateJob", () => {
    it("should update an existing job", async () => {
      const created = await repository.createJob({
        posting_id: "12345",
        platform: "seek",
        position: "Software Engineer",
        url: "https://seek.com/job/12345",
        raw_detail: "Job details",
        analyzed_at: new Date(),
      });

      const updated = await repository.updateJob(created.id!, {
        position: "Senior Software Engineer",
        company_name: "Updated Company",
      });

      expect(updated).not.toBeNull();
      expect(updated!.position).toBe("Senior Software Engineer");
      expect(updated!.company_name).toBe("Updated Company");
      expect(updated!.posting_id).toBe("12345"); // Unchanged
    });

    it("should return null when job not found", async () => {
      const result = await repository.updateJob(9999, {
        position: "New Position",
      });

      expect(result).toBeNull();
    });
  });

  describe("existsByPostingId", () => {
    it("should return true when job exists", async () => {
      await repository.createJob({
        posting_id: "12345",
        platform: "seek",
        position: "Software Engineer",
        url: "https://seek.com/job/12345",
        raw_detail: "Job details",
        analyzed_at: new Date(),
      });

      const exists = await repository.existsByPostingId("12345", "seek");
      expect(exists).toBe(true);
    });

    it("should return false when job does not exist", async () => {
      const exists = await repository.existsByPostingId("99999", "seek");
      expect(exists).toBe(false);
    });
  });

  describe("getByPostingId", () => {
    it("should return job when found", async () => {
      await repository.createJob({
        posting_id: "12345",
        platform: "seek",
        position: "Software Engineer",
        url: "https://seek.com/job/12345",
        raw_detail: "Job details",
        analyzed_at: new Date(),
      });

      const job = await repository.getByPostingId("12345", "seek");
      expect(job).not.toBeNull();
      expect(job!.position).toBe("Software Engineer");
    });

    it("should return null when not found", async () => {
      const job = await repository.getByPostingId("99999", "seek");
      expect(job).toBeNull();
    });
  });

  describe("getAllJobs", () => {
    it("should return all jobs", async () => {
      await repository.createJob({
        posting_id: "1",
        platform: "seek",
        position: "Job 1",
        url: "https://seek.com/job/1",
        raw_detail: "Details 1",
        analyzed_at: new Date(),
      });
      await repository.createJob({
        posting_id: "2",
        platform: "seek",
        position: "Job 2",
        url: "https://seek.com/job/2",
        raw_detail: "Details 2",
        analyzed_at: new Date(),
      });

      const allJobs = await repository.getAllJobs();
      expect(allJobs).toHaveLength(2);
    });
  });

  describe("saveJobWithAnalysis", () => {
    const mockAnalysis: JobAnalysisResult = {
      companySummary: "Great company",
      positionSummary: "Exciting role",
      requirementsSummary: "5+ years experience",
      techStack: ["React", "Node.js"],
      location: { suburb: "CBD", city: "Sydney" },
      workType: "FULL_TIME",
      workModel: "HYBRID",
      postedAt: "2024-03-25",
      isFiltered: false,
      filterCategory: null,
      filterExplanation: null,
    };

    it("should create new job with analysis", async () => {
      const job = await repository.saveJobWithAnalysis(
        {
          posting_id: "12345",
          platform: "seek",
          company_name: "Test Company",
          position: "Software Engineer",
          url: "https://seek.com/job/12345",
          raw_detail: "Job details",
        },
        mockAnalysis
      );

      expect(job.id).toBeDefined();
      expect(job.company_summary).toBe("Great company");
      expect(job.tech_stack).toBe(JSON.stringify(["React", "Node.js"]));
      expect(job.is_filtered).toBe(false);
    });

    it("should update existing job with analysis", async () => {
      // Create initial job
      await repository.createJob({
        posting_id: "12345",
        platform: "seek",
        company_name: "Old Company",
        position: "Old Position",
        url: "https://seek.com/job/12345",
        raw_detail: "Old details",
        analyzed_at: new Date(),
      });

      // Update with analysis
      const updated = await repository.saveJobWithAnalysis(
        {
          posting_id: "12345",
          platform: "seek",
          company_name: "New Company",
          position: "New Position",
          url: "https://seek.com/job/12345",
          raw_detail: "New details",
        },
        {
          ...mockAnalysis,
          companySummary: "Updated company info",
          isFiltered: true,
          filterCategory: "REQUIRES_WORKING_RIGHTS",
        }
      );

      expect(updated.company_name).toBe("New Company");
      expect(updated.company_summary).toBe("Updated company info");
      expect(updated.is_filtered).toBe(true);
      expect(updated.filter_category).toBe("REQUIRES_WORKING_RIGHTS");
    });
  });

  describe("getCompletedPostingIdsByPlatform", () => {
    it("should return analyzed job IDs", async () => {
      await repository.createJob({
        posting_id: "completed-1",
        platform: "seek",
        position: "Completed Job",
        url: "https://seek.com/completed-1",
        raw_detail: "Details",
        analyzed_at: new Date(),
      });

      const completed = await repository.getCompletedPostingIdsByPlatform("seek");
      expect(completed.has("completed-1")).toBe(true);
    });
  });
});
