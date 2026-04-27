import { describe, it, expect, beforeEach } from "bun:test";
import { JobProcessor } from "../../src/services/job-processor";
import { InMemoryJobRepository } from "../../src/test/in-memory-repositories";
import type { BaseScraper } from "../../src/scrapers";
import type { LLMProvider } from "../../src/llm";
import type { JobAnalysisResult } from "../../src/llm/schemas";

const mockAnalysis: JobAnalysisResult = {
  companySummary: "Test Company",
  positionSummary: "Test Position",
  requirementsSummary: "Test Requirements",
  techStack: ["TypeScript", "Node.js"],
  location: { suburb: "Adelaide", city: "Adelaide" },
  workType: "FULL_TIME",
  workModel: "HYBRID",
  postedAt: "2026-01-01",
  isFiltered: false,
  filterCategory: null,
  filterExplanation: null,
};

const mockLLMProvider: LLMProvider = {
  async analyze(_desc: string) {
    return mockAnalysis;
  },
};

const mockScraper = {
  async fetchJobDetail(postingId: string) {
    if (postingId === "fail") {
      return { detail: null, error: "Network error" };
    }
    return { detail: "Job description text", error: undefined };
  },
} as unknown as BaseScraper;

describe("JobProcessor", () => {
  let repo: InMemoryJobRepository;
  let processor: JobProcessor;

  beforeEach(() => {
    repo = new InMemoryJobRepository();
    processor = new JobProcessor(repo, mockLLMProvider);
  });

  it("should save job with analysis when detail is available", async () => {
    const job = {
      posting_id: "123",
      platform: "seek" as const,
      company_name: "TestCo",
      position: "Engineer",
      url: "http://example.com",
    };

    const result = await processor.process(job, mockScraper, 1);

    expect(result.saved).toBe(true);
    expect(result.error).toBeUndefined();

    const jobs = await repo.getAllJobs();
    expect(jobs.length).toBe(1);
    expect(jobs[0]!.position).toBe("Engineer");
    expect(jobs[0]!.company_summary).toBe("Test Company");
  });

  it("should return saved:false when detail fetch fails", async () => {
    const job = {
      posting_id: "fail",
      platform: "seek" as const,
      company_name: "TestCo",
      position: "Engineer",
      url: "http://example.com",
    };

    const result = await processor.process(job, mockScraper, 1);

    expect(result.saved).toBe(false);
    expect(result.error).toBe("Network error");

    const jobs = await repo.getAllJobs();
    expect(jobs.length).toBe(0);
  });

  it("should use injected LLM provider", async () => {
    const customProvider: LLMProvider = {
      async analyze(_desc: string) {
        return {
          ...mockAnalysis,
          companySummary: "Custom Company",
        };
      },
    };

    const customProcessor = new JobProcessor(repo, customProvider);
    const job = {
      posting_id: "456",
      platform: "seek" as const,
      company_name: "TestCo",
      position: "Engineer",
      url: "http://example.com",
    };

    await customProcessor.process(job, mockScraper, 1);

    const jobs = await repo.getAllJobs();
    expect(jobs[0]!.company_summary).toBe("Custom Company");
  });
});
