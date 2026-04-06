import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import { addUrl, listUrls, toggleUrl, deleteUrl, listJobs, scrape } from "../src/commands/index.js";
import type { JobSeekerCore } from "@job-seeker/core";

// Mock console methods
const mockConsoleLog = [] as string[];
const mockConsoleError = [] as string[];

const originalLog = console.log;
const originalError = console.error;
const originalExit = process.exit;

describe("CLI Commands", () => {
  let mockCore: JobSeekerCore;

  beforeEach(() => {
    // Clear mock arrays
    mockConsoleLog.length = 0;
    mockConsoleError.length = 0;

    // Mock console methods
    console.log = (...args: any[]) => {
      mockConsoleLog.push(args.join(" "));
    };
    console.error = (...args: any[]) => {
      mockConsoleError.push(args.join(" "));
    };

    // Mock process.exit
    process.exit = (() => {
      throw new Error("PROCESS_EXIT");
    }) as any;

    // Create mock core
    mockCore = {
      addSearchUrl: async (input: { url: string; title?: string }) => ({
        id: 1,
        url: input.url,
        title: input.title || null,
        platform: "seek",
        enabled: true,
      }),
      listSearchUrls: async () => [
        {
          id: 1,
          title: "Test URL",
          url: "https://seek.com.au/test",
          platform: "seek",
          enabled: true,
          createdAt: new Date("2024-01-01"),
        },
      ],
      toggleSearchUrl: async (id: number) =>
        id === 1
          ? {
              id,
              url: "https://seek.com.au/test",
              title: "Test URL",
              platform: "seek",
              enabled: false,
            }
          : null,
      deleteSearchUrl: async (id: number) => id === 1,
      listJobs: async () => [
        {
          id: 1,
          posting_id: "12345",
          platform: "seek",
          company_name: "Test Company",
          position: "Software Engineer",
          url: "https://seek.com.au/job/12345",
          is_filtered: false,
        },
      ],
    } as unknown as JobSeekerCore;
  });

  afterEach(() => {
    console.log = originalLog;
    console.error = originalError;
    process.exit = originalExit;
  });

  describe("addUrl", () => {
    it("should add a URL with title", async () => {
      await addUrl(mockCore, {
        url: "https://seek.com.au/test",
        title: "Test Title",
      });

      expect(mockConsoleLog.some((log) => log.includes("Added search URL"))).toBe(true);
      expect(mockConsoleLog.some((log) => log.includes("Test Title"))).toBe(true);
    });

    it("should add a URL without title", async () => {
      await addUrl(mockCore, { url: "https://seek.com.au/test" });

      expect(mockConsoleLog.some((log) => log.includes("Added search URL"))).toBe(true);
      expect(mockConsoleLog.some((log) => log.includes("N/A"))).toBe(true);
    });

    it("should handle errors", async () => {
      mockCore.addSearchUrl = async () => {
        throw new Error("Database error");
      };

      try {
        await addUrl(mockCore, { url: "https://seek.com.au/test" });
      } catch (e: any) {
        expect(e.message).toBe("PROCESS_EXIT");
      }

      expect(mockConsoleError.some((err) => err.includes("Failed to add URL"))).toBe(true);
    });
  });

  describe("listUrls", () => {
    it("should list all URLs", async () => {
      await listUrls(mockCore);

      expect(mockConsoleLog.some((log) => log.includes("Found 1 search URL"))).toBe(true);
      expect(mockConsoleLog.some((log) => log.includes("Test URL"))).toBe(true);
    });

    it("should handle empty list", async () => {
      mockCore.listSearchUrls = async () => [];

      await listUrls(mockCore);

      expect(mockConsoleLog.some((log) => log.includes("No search URLs found"))).toBe(true);
    });
  });

  describe("toggleUrl", () => {
    it("should toggle URL", async () => {
      await toggleUrl(mockCore, 1);

      expect(mockConsoleLog.some((log) => log.includes("Toggled URL 1"))).toBe(true);
      expect(mockConsoleLog.some((log) => log.includes("Enabled = false"))).toBe(true);
    });

    it("should handle non-existent URL", async () => {
      try {
        await toggleUrl(mockCore, 999);
      } catch (e: any) {
        expect(e.message).toBe("PROCESS_EXIT");
      }

      expect(mockConsoleError.some((err) => err.includes("not found"))).toBe(true);
    });
  });

  describe("deleteUrl", () => {
    it("should delete URLs", async () => {
      await deleteUrl(mockCore, [1, 2]);

      expect(mockConsoleLog.some((log) => log.includes("Deleted URL 1"))).toBe(true);
    });

    it("should handle empty IDs", async () => {
      try {
        await deleteUrl(mockCore, []);
      } catch (e: any) {
        expect(e.message).toBe("PROCESS_EXIT");
      }

      expect(mockConsoleError.some((err) => err.includes("No IDs provided"))).toBe(true);
    });
  });

  describe("listJobs", () => {
    it("should list all jobs", async () => {
      await listJobs(mockCore);

      expect(mockConsoleLog.some((log) => log.includes("Found 1 job"))).toBe(true);
      expect(mockConsoleLog.some((log) => log.includes("Test Company"))).toBe(true);
    });

    it("should handle empty list", async () => {
      mockCore.listJobs = async () => [];

      await listJobs(mockCore);

      expect(mockConsoleLog.some((log) => log.includes("No jobs found"))).toBe(true);
    });
  });

  describe("scrape", () => {
    const mockScrapeResult = {
      searchUrlId: 1,
      totalFound: 5,
      newJobsCount: 3,
      savedCount: 3,
      errors: [],
    };

    let closeSpy: ReturnType<typeof mock>;
    let scrapeSpy: ReturnType<typeof mock>;
    let scrapeAllSpy: ReturnType<typeof mock>;

    beforeEach(() => {
      closeSpy = mock(async () => {});
      scrapeSpy = mock(async (id: number) => mockScrapeResult);
      scrapeAllSpy = mock(async () => [mockScrapeResult]);

      mockCore.scrape = scrapeSpy as any;
      mockCore.scrapeAllEnabled = scrapeAllSpy as any;
      mockCore.close = closeSpy as any;
    });

    it("should scrape a single ID and close", async () => {
      await scrape(mockCore, 1);

      expect(mockConsoleLog.some((log) => log.includes("Scraped URL 1"))).toBe(true);
      expect(closeSpy.mock.calls.length).toBe(1);
    });

    it("should scrape multiple IDs (25, 26) and close once", async () => {
      await scrape(mockCore, undefined, [25, 26]);

      expect(scrapeSpy.mock.calls.length).toBe(2);
      expect(closeSpy.mock.calls.length).toBe(1);
    });

    it("should scrape all enabled URLs when no ID provided and close", async () => {
      await scrape(mockCore);

      expect(scrapeAllSpy.mock.calls.length).toBe(1);
      expect(closeSpy.mock.calls.length).toBe(1);
    });

    it("should always close even when scrape throws", async () => {
      scrapeSpy = mock(async () => {
        throw new Error("Scrape failed");
      });
      mockCore.scrape = scrapeSpy as any;

      try {
        await scrape(mockCore, 1);
      } catch {
        // Expected
      }

      expect(closeSpy.mock.calls.length).toBe(1);
    });
  });
});
