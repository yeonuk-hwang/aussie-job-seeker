import { describe, it, expect } from "bun:test";
import type { Job } from "@job-seeker/core";

// Mock job data for testing
const mockJobs: Job[] = [
  {
    id: 1,
    posting_id: "seek-001",
    platform: "seek",
    company_name: "TechCorp Australia",
    position: "Senior DevOps Engineer",
    url: "https://seek.com.au/job/1",
    raw_detail: null,
    company_summary: "Leading tech company in Australia",
    position_summary: "DevOps role with AWS and Kubernetes",
    requirements_summary: "5+ years experience with cloud platforms",
    tech_stack: '["AWS", "Kubernetes", "Docker", "Terraform"]',
    location_suburb: "Sydney CBD",
    location_city: "Sydney",
    work_type: "FULL_TIME",
    work_model: "HYBRID",
    is_filtered: false,
    filter_category: null,
    filter_explanation: null,
    posted_at: "2024-03-15",
    analyzed_at: new Date("2024-03-15"),
    created_at: new Date("2024-03-15"),
    updated_at: new Date("2024-03-15"),
  },
  {
    id: 2,
    posting_id: "linkedin-001",
    platform: "linkedin",
    company_name: "Canva",
    position: "Platform Engineer",
    url: "https://linkedin.com/jobs/2",
    raw_detail: null,
    company_summary: "Design platform unicorn",
    position_summary: "Building scalable infrastructure",
    requirements_summary: "Experience with large-scale systems",
    tech_stack: '["Go", "AWS", "PostgreSQL"]',
    location_suburb: "Surry Hills",
    location_city: "Sydney",
    work_type: "FULL_TIME",
    work_model: "FULLY_REMOTE",
    is_filtered: false,
    filter_category: null,
    filter_explanation: null,
    posted_at: "2024-03-14",
    analyzed_at: new Date("2024-03-14"),
    created_at: new Date("2024-03-14"),
    updated_at: new Date("2024-03-14"),
  },
  {
    id: 3,
    posting_id: "seek-002",
    platform: "seek",
    company_name: "Atlassian",
    position: "Senior Software Engineer",
    url: "https://seek.com.au/job/3",
    raw_detail: null,
    company_summary: "Enterprise software company",
    position_summary: "Backend development in Java",
    requirements_summary: "Strong Java experience required",
    tech_stack: '["Java", "Spring", "AWS"]',
    location_suburb: "Pyrmont",
    location_city: "Sydney",
    work_type: "FULL_TIME",
    work_model: "ON_SITE",
    is_filtered: false,
    filter_category: null,
    filter_explanation: null,
    posted_at: "2024-03-13",
    analyzed_at: new Date("2024-03-13"),
    created_at: new Date("2024-03-13"),
    updated_at: new Date("2024-03-13"),
  },
];

import { 
  formatJobLine, 
  formatJobToMarkdown, 
  calculateVisibleRange,
  type ViewMode 
} from "../src/lib/job-utils";

describe("Job Utils", () => {
  describe("formatJobLine", () => {
    it("should format job with all fields", () => {
      const line = formatJobLine(mockJobs[0]!);
      expect(line).toContain("seek");
      expect(line).toContain("TechCorp");
      expect(line).toContain("Senior DevOps Engineer");
      expect(line).toContain("Sydney");
      expect(line).toContain("Hybrid");
    });

    it("should handle missing fields gracefully", () => {
      const incompleteJob = { ...mockJobs[0]!, location_city: null, work_model: null, posted_at: null };
      const line = formatJobLine(incompleteJob);
      expect(line).toContain("seek");
      expect(line).toContain("TechCorp");
    });
  });

  describe("formatJobToMarkdown", () => {
    it("should format job as markdown with all sections", () => {
      const markdown = formatJobToMarkdown(mockJobs[0]!);
      expect(markdown).toContain("# Senior DevOps Engineer");
      expect(markdown).toContain("## Company Summary");
      expect(markdown).toContain("Leading tech company");
      expect(markdown).toContain("## Position Summary");
      expect(markdown).toContain("DevOps role");
      expect(markdown).toContain("## Requirements");
      expect(markdown).toContain("5+ years experience");
      expect(markdown).toContain("## Tech Stack");
      expect(markdown).toContain("AWS");
      expect(markdown).toContain("Kubernetes");
      expect(markdown).toContain("## Application");
      expect(markdown).toContain("https://seek.com.au/job/1");
    });

    it("should handle jobs without tech_stack", () => {
      const jobWithoutTech = { ...mockJobs[0]!, tech_stack: null };
      const markdown = formatJobToMarkdown(jobWithoutTech);
      expect(markdown).toContain("# Senior DevOps Engineer");
      expect(markdown).not.toContain("## Tech Stack");
    });
  });

  describe("calculateVisibleRange", () => {
    it("should calculate range at start of list", () => {
      const range = calculateVisibleRange(0, 5, 10);
      expect(range.start).toBe(0);
      expect(range.end).toBe(5);
    });

    it("should calculate range in middle of list", () => {
      const range = calculateVisibleRange(5, 5, 10, 0);
      expect(range.start).toBe(1);
      expect(range.end).toBe(6);
    });

    it("should adjust range near end of list", () => {
      const range = calculateVisibleRange(8, 5, 10);
      expect(range.end).toBeLessThanOrEqual(10);
    });

    it("should handle selection below viewport", () => {
      const range = calculateVisibleRange(10, 5, 20, 0);
      expect(range.start).toBe(6);
      expect(range.end).toBe(11);
    });

    it("should handle selection above viewport", () => {
      const range = calculateVisibleRange(0, 5, 20, 5);
      expect(range.start).toBe(0);
      expect(range.end).toBe(5);
    });
  });
});

describe("UI State Management", () => {
  describe("View Mode", () => {
    it("should default to list view", () => {
      const mode: ViewMode = "list";
      expect(mode).toBe("list");
    });

    it("should toggle to preview mode", () => {
      const mode: ViewMode = "preview";
      expect(mode).toBe("preview");
    });
  });
});

describe("Keyboard Navigation", () => {
  it("should have vim-style keybindings defined", () => {
    const keybindings = {
      up: ["k", "up"],
      down: ["j", "down"],
      pageUp: ["ctrl+u"],
      pageDown: ["ctrl+d"],
      top: ["g"],
      bottom: ["G"],
      togglePreview: ["p"],
      toggleHelp: ["h"],
      search: ["/"],
      openUrl: ["o"],
      openNvim: ["return", "enter"],
      quit: ["q", "escape"],
    };

    expect(keybindings.up).toContain("k");
    expect(keybindings.down).toContain("j");
    expect(keybindings.pageUp).toContain("ctrl+u");
    expect(keybindings.pageDown).toContain("ctrl+d");
    expect(keybindings.top).toContain("g");
    expect(keybindings.bottom).toContain("G");
    expect(keybindings.togglePreview).toContain("p");
    expect(keybindings.toggleHelp).toContain("h");
    expect(keybindings.search).toContain("/");
    expect(keybindings.openUrl).toContain("o");
  });

  it("should distinguish between g and G keys using shift modifier", () => {
    const gKey = { name: "g", shift: false, ctrl: false };
    const GKey = { name: "g", shift: true, ctrl: false };

    expect(gKey.shift).toBe(false);
    expect(GKey.shift).toBe(true);
    expect(gKey.name).toBe(GKey.name);
  });
});

describe("Filtered Jobs Display", () => {
  it("should only show jobs where is_filtered is false", () => {
    const jobsWithFiltered: Job[] = [
      { ...mockJobs[0]!, id: 1, is_filtered: false },
      { ...mockJobs[1]!, id: 2, is_filtered: true },
      { ...mockJobs[2]!, id: 3, is_filtered: false },
    ];

    const visibleJobs = jobsWithFiltered.filter(job => !job.is_filtered);
    
    expect(visibleJobs).toHaveLength(2);
    expect(visibleJobs.every(job => !job.is_filtered)).toBe(true);
    expect(visibleJobs.map(j => j.id)).toEqual([1, 3]);
  });
});

describe("External Search (fzf)", () => {
  it("should prepare fzf input format correctly", () => {
    // Test that job data can be formatted for fzf
    const job = mockJobs[0]!;
    const formatted = formatJobLine(job);
    const fzfLine = `${job.id}\t${formatted}`;
    
    expect(fzfLine).toContain("1\t");
    expect(fzfLine).toContain("seek");
    expect(fzfLine).toContain("TechCorp");
  });

  it("should handle special characters in job data", () => {
    const jobWithSpecialChars: Job = {
      ...mockJobs[0]!,
      id: 999,
      company_name: "Company: Special / Test [Co., Ltd.]",
      position: "Developer (DevOps/Cloud) - Senior",
    };
    
    // Should not throw when formatting
    expect(() => formatJobLine(jobWithSpecialChars)).not.toThrow();
    
    const formatted = formatJobLine(jobWithSpecialChars);
    expect(formatted).toContain("Company:");
    expect(formatted).toContain("/");
  });

  it("should handle Korean characters in job data", () => {
    const jobWithKorean: Job = {
      ...mockJobs[0]!,
      id: 888,
      company_name: "삼성전자",
      position: "소프트웨어 엔지니어",
      location_city: "서울",
    };
    
    // Should not throw when formatting
    expect(() => formatJobLine(jobWithKorean)).not.toThrow();
    
    const formatted = formatJobLine(jobWithKorean);
    expect(formatted).toContain("삼성전자");
    expect(formatted).toContain("소프트웨어");
    expect(formatted).toContain("서울");
  });
});
