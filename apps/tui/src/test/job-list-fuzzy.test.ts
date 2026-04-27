import { test, expect, describe } from "bun:test";
import Fuse from "fuse.js";

// Simulate JobListTab filtering logic
function filterJobs(
  jobs: Array<{
    position: string;
    company_name: string;
    platform: string;
    location_city?: string | null;
    work_type?: string | null;
    work_model?: string | null;
    tech_stack?: string | null;
  }>,
  query: string,
) {
  if (!query) return jobs;
  const fuse = new Fuse(jobs, {
    keys: [
      "position",
      "company_name",
      "platform",
      "location_city",
      "work_type",
      "work_model",
      "tech_stack",
    ],
    threshold: 0.4,
  });
  return fuse.search(query).map((r) => r.item);
}

// Simulate AppliedJobsTab filtering logic (with status)
function filterAppliedJobs(
  jobs: Array<{
    id: number;
    position: string;
    company_name: string;
    platform: string;
    location_city?: string | null;
    work_type?: string | null;
    work_model?: string | null;
    tech_stack?: string | null;
  }>,
  statusMap: Map<number, string>,
  query: string,
) {
  if (!query) return jobs;
  const docs = jobs.map((j) => ({
    job: j,
    position: j.position,
    company_name: j.company_name,
    platform: j.platform,
    location_city: j.location_city,
    work_type: j.work_type,
    work_model: j.work_model,
    tech_stack: j.tech_stack,
    status: statusMap.get(j.id) || "",
  }));
  const fuse = new Fuse(docs, {
    keys: [
      "position",
      "company_name",
      "platform",
      "location_city",
      "work_type",
      "work_model",
      "tech_stack",
      "status",
    ],
    threshold: 0.4,
  });
  return fuse.search(query).map((r) => r.item.job);
}

describe("JobListTab fuzzy filtering", () => {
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
      company_name: "Meta",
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

  test("returns all jobs when query is empty", () => {
    const result = filterJobs(jobs, "");
    expect(result).toEqual(jobs);
  });

  test("fuzzy matches by position", () => {
    const result = filterJobs(jobs, "frontend");
    expect(result.map((j) => j.position)).toContain("Senior Frontend Developer");
  });

  test("fuzzy matches by company name", () => {
    const result = filterJobs(jobs, "atla");
    expect(result.map((j) => j.company_name)).toContain("Atlassian");
  });

  test("fuzzy matches by tech stack", () => {
    const result = filterJobs(jobs, "type");
    const companies = result.map((j) => j.company_name);
    expect(companies).toContain("Google");
  });

  test("fuzzy matches by location", () => {
    const result = filterJobs(jobs, "syd");
    const companies = result.map((j) => j.company_name);
    expect(companies).toContain("Google");
    expect(companies).toContain("Atlassian");
  });

  test("returns empty array for no match", () => {
    const result = filterJobs(jobs, "xyz123");
    expect(result).toEqual([]);
  });
});

describe("AppliedJobsTab fuzzy filtering with status", () => {
  const jobs = [
    {
      id: 1,
      position: "Senior Frontend Developer",
      company_name: "Google",
      platform: "LinkedIn",
      location_city: "Sydney",
      work_type: "Full-time",
      work_model: "Hybrid",
      tech_stack: "React, TypeScript",
    },
    {
      id: 2,
      position: "Backend Engineer",
      company_name: "Meta",
      platform: "Seek",
      location_city: "Melbourne",
      work_type: "Contract",
      work_model: "Remote",
      tech_stack: "Go, PostgreSQL",
    },
  ];

  const statusMap = new Map<number, string>([
    [1, "INTERVIEW_SCHEDULED"],
    [2, "APPLIED"],
  ]);

  test("fuzzy matches by status", () => {
    const result = filterAppliedJobs(jobs, statusMap, "intrvw");
    expect(result.map((j) => j.company_name)).toContain("Google");
  });

  test("fuzzy matches by position and status combined", () => {
    const result = filterAppliedJobs(jobs, statusMap, "backend applied");
    expect(result.map((j) => j.company_name)).toContain("Meta");
  });

  test("returns all jobs when query is empty", () => {
    const result = filterAppliedJobs(jobs, statusMap, "");
    expect(result).toEqual(jobs);
  });
});
