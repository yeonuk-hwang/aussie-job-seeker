import { describe, it, expect, beforeEach } from "bun:test";
import { InMemoryJobRepository } from "../../src/test/in-memory-repositories";
import type { JobAnalysisResult } from "../src/llm/schemas";

describe("InMemoryJobRepository", () => {
  let repo: InMemoryJobRepository;

  beforeEach(() => {
    repo = new InMemoryJobRepository();
  });

  it("should return empty set when no jobs analyzed", async () => {
    const result = await repo.getCompletedPostingIdsByPlatform("seek");
    expect(result.size).toBe(0);
  });

  it("should only return jobs with non-null analyzed_at", async () => {
    await repo.createJob({
      posting_id: "123",
      platform: "seek",
      position: "Dev",
      url: "http://example.com/1",
      raw_detail: "detail",
      analyzed_at: new Date(),
    });

    await repo.createJob({
      posting_id: "456",
      platform: "seek",
      position: "Dev2",
      url: "http://example.com/2",
      raw_detail: "detail",
      analyzed_at: null,
    });

    await repo.createJob({
      posting_id: "789",
      platform: "linkedin",
      position: "Dev3",
      url: "http://example.com/3",
      raw_detail: "detail",
      analyzed_at: new Date(),
    });

    const result = await repo.getCompletedPostingIdsByPlatform("seek");
    expect(result.size).toBe(1);
    expect(result.has("123")).toBe(true);
    expect(result.has("456")).toBe(false);
  });

  it("should filter by platform", async () => {
    await repo.createJob({
      posting_id: "seek-1",
      platform: "seek",
      position: "Dev",
      url: "http://example.com/1",
      raw_detail: "detail",
      analyzed_at: new Date(),
    });

    await repo.createJob({
      posting_id: "linkedin-1",
      platform: "linkedin",
      position: "Dev",
      url: "http://example.com/2",
      raw_detail: "detail",
      analyzed_at: new Date(),
    });

    const seekResult = await repo.getCompletedPostingIdsByPlatform("seek");
    expect(seekResult.size).toBe(1);
    expect(seekResult.has("seek-1")).toBe(true);

    const linkedinResult = await repo.getCompletedPostingIdsByPlatform("linkedin");
    expect(linkedinResult.size).toBe(1);
    expect(linkedinResult.has("linkedin-1")).toBe(true);
  });
});
