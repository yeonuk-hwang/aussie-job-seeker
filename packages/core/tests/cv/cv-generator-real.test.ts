import { describe, it, expect, beforeAll } from "bun:test";
import { mkdirSync, rmSync, existsSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { CVGenerator } from "../../src/cv/cv-generator.js";
import type { CVLLMProvider } from "../../src/cv/ports.js";
import { JobService } from "../../src/services/job.service.js";
import { SQLiteJobRepository } from "../../src/repositories/job-repository.js";
import { SQLiteExcludedCompanyRepository } from "../../src/repositories/excluded-company-repository.js";
import { getDatabase } from "../../src/db/index.js";

class RealMockLLMProvider implements CVLLMProvider {
  async generateSections(): Promise<string> {
    return `
sections:
  summary:
    - "Software engineer with expertise in cloud infrastructure and automation."
  experience:
    - company: "Baron Media"
      position: "Freelance Software & Cloud Engineer"
      start_date: 2022-10
      end_date: present
      location: "Seoul, South Korea (Remote)"
      highlights:
        - "Built desktop automation tools reducing daily 2-hour tasks to 5 minutes"
        - "Architected serverless AWS platform cutting costs from $73/mo to $2–5/mo"
    - company: "WantedLab"
      position: "Freelance Front-End Instructor"
      start_date: 2022-08
      end_date: 2023-11
      location: "Seoul, South Korea"
      highlights:
        - "Delivered 8 cohorts to 1,000+ students with 85%+ satisfaction"
        - "Curriculum covered React, TypeScript, CI/CD, and testing"
  education:
    - institution: "Korea National Open University"
      area: "Computer Science"
      degree: "BS"
      start_date: 2023-03
      end_date: 2025-08
      highlights:
        - "GPA: 3.9/4.5"
  skills:
    - label: "Languages"
      details: "TypeScript, Python, SQL, Bash"
    - label: "Cloud"
      details: "AWS (Lambda, DynamoDB, ECS, RDS, S3, API Gateway, Cognito)"
    - label: "DevOps"
      details: "Terraform, Docker, GitHub Actions, Kubernetes"
`;
  }

  async fixSections(): Promise<string> {
    return this.generateSections();
  }
}

describe("cv-generator real database integration", () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = join(tmpdir(), `cv-real-test-${Date.now()}`);
    mkdirSync(tmpDir, { recursive: true });

    // Copy real profile to temp location
    const { copyFileSync, writeFileSync } = require("fs");
    const realProfile = "/home/yeonuk/Documents/JobApplications/source/profile.md";
    if (existsSync(realProfile)) {
      copyFileSync(realProfile, join(tmpDir, "profile.md"));
    } else {
      writeFileSync(
        join(tmpDir, "profile.md"),
        `---
name: Charlie Hwang
headline: Software Engineer & Cloud Engineer
location: Adelaide, South Australia, Australia
email: charlie.hwang131@gmail.com
phone: "+61-423-040-512"
website: https://hwangyeon.uk
social_networks:
  - network: LinkedIn
    username: yeonuk-hwang
  - network: GitHub
    username: yeonuk-hwang
---

# Candidate Profile

## Experience

### Baron Media
- Built things

## Education

### Korea National Open University
- BS Computer Science
`,
        "utf-8"
      );
    }
  });

  it("generates a valid cv.yaml for a real job from the dev database", async () => {
    const dbPath = "/home/yeonuk/.local/share/aussie-job-seeker/jobs-dev.sqlite";
    const db = getDatabase(dbPath);

    const jobRepo = new SQLiteJobRepository(db);
    const excludedRepo = new SQLiteExcludedCompanyRepository(db);
    const jobService = new JobService(jobRepo, excludedRepo);

    // Get first unfiltered job
    const jobs = await jobService.listPassedFilter();
    expect(jobs.length).toBeGreaterThan(0);

    const targetJob = jobs[0];
    console.log(`Testing with job: ${targetJob.company_name} - ${targetJob.position}`);

    const mockProvider = new RealMockLLMProvider();
    const generator = new CVGenerator(jobService, {
      jobApplicationsDir: tmpDir,
      profilePath: join(tmpDir, "profile.md"),
      defaultTheme: "engineeringclassic",
      maxRetries: 3,
      llmProvider: mockProvider,
    });

    const result = await generator.generate(targetJob.id);

    expect(existsSync(result.yamlPath)).toBe(true);
    const yamlContent = readFileSync(result.yamlPath, "utf-8");
    expect(yamlContent).toContain("cv:");
    expect(yamlContent).toContain("design:");
    expect(yamlContent).toContain("sections:");
    expect(yamlContent).toContain("name:");

    console.log(`Generated YAML at: ${result.yamlPath}`);
    console.log("--- YAML Content (first 500 chars) ---");
    console.log(yamlContent.slice(0, 500));

    // Verify rendercv output exists
    expect(existsSync(result.outputDir)).toBe(true);
    const { $ } = await import("bun");
    const files = await $`ls ${result.outputDir}`.quiet();
    console.log("Generated files:", files.stdout.toString());

    // PDF should have been generated
    const pdfExists = existsSync(result.pdfPath);
    if (pdfExists) {
      console.log("✓ PDF generated successfully!");
    } else {
      console.log("⚠ PDF not found — rendercv may have skipped it");
    }
  });
});
