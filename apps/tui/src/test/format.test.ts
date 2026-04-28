import { test, expect, describe } from "bun:test";
import { formatJobLine, formatJobPreview } from "../lib/format.js";
import type { Job } from "@aussie-job-seeker/core";

describe("formatJobLine", () => {
  const baseJob: Job = {
    id: 1,
    posting_id: "p1",
    platform: "seek",
    company_name: "Acme Corporation",
    position: "Senior Software Engineer",
    url: "https://seek.com.au/job1",
    raw_detail: null,
    company_summary: null,
    position_summary: null,
    requirements_summary: null,
    tech_stack: null,
    location_suburb: null,
    location_city: "Sydney",
    work_type: "FULL_TIME",
    work_model: "HYBRID",
    posted_at: "2024-06-15",
    is_filtered: false,
    filter_category: null,
    filter_explanation: null,
    analyzed_at: new Date("2024-06-20"),
    created_at: new Date(),
    updated_at: new Date(),
  };

  test("formats basic job line", () => {
    const line = formatJobLine(baseJob);
    expect(line).toContain("[ ]");
    expect(line).toContain("seek");
    expect(line).toContain("Acme Corporation");
    expect(line).toContain("Senior Software Engineer");
    expect(line).toContain("Sydney");
    expect(line).toContain("Full Time");
    expect(line).toContain("Hybrid");
  });

  test("shows applied marker", () => {
    const line = formatJobLine(baseJob, true);
    expect(line).toContain("[✓]");
  });

  test("truncates long fields", () => {
    const longJob = {
      ...baseJob,
      company_name: "Very Long Company Name That Exceeds Limits",
      position: "Extremely Long Position Title That Should Be Truncated",
    };
    const line = formatJobLine(longJob);
    expect(line.length).toBeLessThan(200);
  });
});

describe("formatJobPreview", () => {
  const baseJob: Job = {
    id: 1,
    posting_id: "p1",
    platform: "seek",
    company_name: "Acme",
    position: "Dev",
    url: "https://seek.com.au/job1",
    raw_detail: null,
    company_summary: "A great company",
    position_summary: "Build things",
    requirements_summary: "3+ years exp",
    tech_stack: '["TypeScript", "React"]',
    location_suburb: "CBD",
    location_city: "Sydney",
    work_type: "FULL_TIME",
    work_model: "FULLY_REMOTE",
    posted_at: "2024-06-15",
    is_filtered: false,
    filter_category: null,
    filter_explanation: null,
    analyzed_at: new Date("2024-06-20"),
    created_at: new Date(),
    updated_at: new Date(),
  };

  test("includes all key fields", () => {
    const lines = formatJobPreview(baseJob);
    const text = lines.join("\n");
    expect(text).toContain("Acme");
    expect(text).toContain("seek");
    expect(text).toContain("Sydney (CBD)");
    expect(text).toContain("Full Time");
    expect(text).toContain("Fully Remote");
    expect(text).toContain("A great company");
    expect(text).toContain("Build things");
    expect(text).toContain("3+ years exp");
    expect(text).toContain("TypeScript");
    expect(text).toContain("React");
  });

  test("shows not applied status by default", () => {
    const lines = formatJobPreview(baseJob);
    expect(lines[0]).toContain("Not applied yet");
  });

  test("shows applied status when provided", () => {
    const lines = formatJobPreview(baseJob, "APPLIED");
    expect(lines[0]).toContain("Applied");
  });
});
