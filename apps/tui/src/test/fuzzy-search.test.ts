import { test, expect, describe } from "bun:test";
import { fuzzySearch, fuzzySearchJobs, fuzzySearchAppliedJobs } from "../lib/fuzzySearch.js";

const jobs = [
  {
    position: "Senior Frontend Developer",
    company_name: "Google",
    platform: "LinkedIn",
    location_city: "Sydney",
    work_type: "Full-time",
    work_model: "Hybrid",
    tech_stack: "React, TypeScript",
  },
  {
    position: "Backend Engineer",
    company_name: "Google",
    platform: "Seek",
    location_city: "Melbourne",
    work_type: "Contract",
    work_model: "Remote",
    tech_stack: "Go, PostgreSQL",
  },
  {
    position: "Full Stack Developer",
    company_name: "Atlassian",
    platform: "LinkedIn",
    location_city: "Sydney",
    work_type: "Full-time",
    work_model: "On-site",
    tech_stack: "React, Node.js",
  },
];

describe("fuzzySearch multi-token AND logic", () => {
  test("returns all items when query is empty", () => {
    const result = fuzzySearch(jobs, "", [
      { name: "position", weight: 0.4 },
      { name: "company_name", weight: 0.4 },
    ]);
    expect(result).toEqual(jobs);
  });

  test("single token searches across all fields", () => {
    const result = fuzzySearch(jobs, "google", [
      { name: "position", weight: 0.4 },
      { name: "company_name", weight: 0.4 },
      { name: "location_city", weight: 0.2 },
    ]);
    expect(result.map((j) => j.company_name).filter((v, i, a) => a.indexOf(v) === i)).toEqual(["Google"]);
  });

  test("multi-token acts as AND across fields", () => {
    const result = fuzzySearch(jobs, "google sydney", [
      { name: "position", weight: 0.4 },
      { name: "company_name", weight: 0.4 },
      { name: "location_city", weight: 0.2 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].company_name).toBe("Google");
    expect(result[0].location_city).toBe("Sydney");
  });

  test("multi-token with abbreviation", () => {
    const result = fuzzySearch(jobs, "atla syd", [
      { name: "position", weight: 0.4 },
      { name: "company_name", weight: 0.4 },
      { name: "location_city", weight: 0.2 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].company_name).toBe("Atlassian");
  });

  test("multi-token with no match returns empty", () => {
    const result = fuzzySearch(jobs, "google perth", [
      { name: "position", weight: 0.4 },
      { name: "company_name", weight: 0.4 },
      { name: "location_city", weight: 0.2 },
    ]);
    expect(result).toEqual([]);
  });

  test("three tokens further narrows results", () => {
    const result = fuzzySearch(jobs, "google syd react", [
      { name: "position", weight: 0.3 },
      { name: "company_name", weight: 0.3 },
      { name: "location_city", weight: 0.2 },
      { name: "tech_stack", weight: 0.2 },
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].company_name).toBe("Google");
  });
});

describe("fuzzySearchJobs", () => {
  test("returns all jobs when query is empty", () => {
    const result = fuzzySearchJobs(jobs, "");
    expect(result).toEqual(jobs);
  });

  test("fuzzy matches by position", () => {
    const result = fuzzySearchJobs(jobs, "frontend");
    expect(result.map((j) => j.position)).toContain("Senior Frontend Developer");
  });

  test("fuzzy matches by company name", () => {
    const result = fuzzySearchJobs(jobs, "atla");
    expect(result.map((j) => j.company_name)).toContain("Atlassian");
  });

  test("fuzzy matches by tech stack", () => {
    const result = fuzzySearchJobs(jobs, "type");
    const companies = result.map((j) => j.company_name);
    expect(companies).toContain("Google");
  });

  test("multi-token matches company + location", () => {
    const result = fuzzySearchJobs(jobs, "google sydney");
    expect(result).toHaveLength(1);
    expect(result[0].company_name).toBe("Google");
    expect(result[0].location_city).toBe("Sydney");
  });

  test("returns empty array for no match", () => {
    const result = fuzzySearchJobs(jobs, "xyz123");
    expect(result).toEqual([]);
  });
});

describe("fuzzySearchAppliedJobs", () => {
  const appliedDocs = jobs.map((j) => ({
    job: j,
    position: j.position,
    company_name: j.company_name,
    platform: j.platform,
    location_city: j.location_city,
    work_type: j.work_type,
    work_model: j.work_model,
    tech_stack: j.tech_stack,
    status: j.company_name === "Google" && j.location_city === "Sydney"
      ? "INTERVIEW_SCHEDULED"
      : "APPLIED",
  }));

  test("fuzzy matches by status", () => {
    const result = fuzzySearchAppliedJobs(appliedDocs, "interview");
    expect(result.map((d) => d.job.company_name)).toContain("Google");
  });

  test("multi-token matches position + status", () => {
    const result = fuzzySearchAppliedJobs(appliedDocs, "backend applied");
    expect(result).toHaveLength(1);
    expect(result[0].job.company_name).toBe("Google");
    expect(result[0].job.position).toBe("Backend Engineer");
  });

  test("returns all docs when query is empty", () => {
    const result = fuzzySearchAppliedJobs(appliedDocs, "");
    expect(result).toEqual(appliedDocs);
  });
});
