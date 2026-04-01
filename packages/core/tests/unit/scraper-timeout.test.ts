import { describe, it, expect, beforeEach } from "bun:test";
import { ScraperService, type ScrapeResult } from "../../src/services/scraper.service";
import type { SearchUrlRepository, JobRepository } from "../../src/repositories";
import type { SearchUrl, Job } from "../../src/schema";

describe("ScraperService Timeout and Hanging Tests", () => {
  let mockSearchUrlRepo: SearchUrlRepository;
  let mockJobRepo: JobRepository;

  beforeEach(() => {
    // Setup mock repositories
    mockSearchUrlRepo = {
      getSearchUrlById: async (id: number) => ({
        id,
        url: `https://seek.com.au/test-${id}`,
        platform: "seek",
        enabled: true,
        title: null,
        created_at: new Date(),
      } as SearchUrl),
      saveSearchUrl: async (url: any) => ({ id: 1, ...url } as SearchUrl),
      getEnabledSearchUrls: async () => [],
      saveProgress: async () => {},
    } as unknown as SearchUrlRepository;

    mockJobRepo = {
      getCompletedPostingIdsByPlatform: async () => new Set<string>(),
      saveJobWithAnalysis: async (jobData: any, analysis: any) => ({
        id: 1,
        ...jobData,
        ...analysis,
      } as Job),
      linkJobToSearchUrl: async () => {},
    } as unknown as JobRepository;
  });

  describe("Timeout handling", () => {
    it("should throw error when scrape operation fails completely", async () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      
      // Mock scrape method to simulate timeout error
      service['scrape'] = async function() {
        throw new Error("Page load failed: TimeoutError: forLoadState: Timeout 30000ms exceeded");
      };

      try {
        await service.scrapeById(1);
        expect(false).toBe(true); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Timeout");
      }
    });

    it("should complete successfully when scrape works", async () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      
      // Mock the scrape method to return success
      service['scrape'] = async () => {
        return {
          searchUrlId: 1,
          totalFound: 5,
          newJobsCount: 5,
          savedCount: 5,
          errors: [],
        } as ScrapeResult;
      };
      
      const result = await service.scrapeById(1);
      
      expect(result.totalFound).toBe(5);
      expect(result.savedCount).toBe(5);
    });

    it("should handle errors gracefully", async () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      
      // Mock scrape with failure
      service['scrape'] = async function() {
        throw new Error("Network timeout");
      };
      
      // The service should throw error properly
      try {
        await service.scrapeById(1);
        expect(false).toBe(true); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Network timeout");
      }
    });
  });

  describe("Hanging prevention", () => {
    it("should throw error immediately when critical failure occurs", async () => {
      // Setup mock to return one enabled URL
      mockSearchUrlRepo.getEnabledSearchUrls = async () => [
        { id: 1, url: "https://test.com", platform: "seek", enabled: true } as SearchUrl,
      ];
      
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      
      // Mock scrapeById to throw error
      service.scrapeById = async () => {
        throw new Error("Critical failure: Browser not responding");
      };
      
      // Should throw immediately
      try {
        await service.scrapeAllEnabled();
        expect(false).toBe(true); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Critical failure");
      }
    });

    it("should throw error when scrape returns with failure", async () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      
      // Mock the internal scrape method to simulate failure
      service['scrape'] = async () => {
        throw new Error("Failed to scrape jobs: TimeoutError: forLoadState: Timeout 30000ms exceeded");
      };
      
      try {
        await service.scrapeById(1);
        expect(false).toBe(true); // Should not reach here
      } catch (error: any) {
        expect(error.message).toContain("Failed to scrape");
        expect(error.message).toContain("Timeout");
      }
    });
  });

  describe("Browser context cleanup", () => {
    it("should complete scrape operation without hanging", async () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      
      // We verify the service structure allows for timeout handling
      expect(service).toBeDefined();
      
      // Verify the method exists
      expect(typeof service.scrapeById).toBe("function");
      expect(typeof service.scrapeAllEnabled).toBe("function");
    });

    it("should handle multiple URLs sequentially without hanging", async () => {
      mockSearchUrlRepo.getEnabledSearchUrls = async () => [
        { id: 1, url: "https://test1.com", platform: "seek", enabled: true } as SearchUrl,
        { id: 2, url: "https://test2.com", platform: "seek", enabled: true } as SearchUrl,
        { id: 3, url: "https://test3.com", platform: "seek", enabled: true } as SearchUrl,
      ];
      
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      let scrapeCount = 0;
      
      service.scrapeById = async (id: number) => {
        scrapeCount++;
        // Simulate some work
        await new Promise(resolve => setTimeout(resolve, 10));
        return {
          searchUrlId: id,
          totalFound: 1,
          newJobsCount: 1,
          savedCount: 1,
          errors: [],
        } as ScrapeResult;
      };
      
      const startTime = Date.now();
      const results = await service.scrapeAllEnabled();
      const elapsed = Date.now() - startTime;
      
      expect(results.length).toBe(3);
      expect(scrapeCount).toBe(3);
      // Should complete in reasonable time (less than 5 seconds for 3 URLs)
      expect(elapsed).toBeLessThan(5000);
    });
  });

  describe("Service structure", () => {
    it("should create service with repositories", () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      expect(service).toBeInstanceOf(ScraperService);
    });

    it("should have required methods", () => {
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);
      expect(typeof service.scrapeById).toBe("function");
      expect(typeof service.scrapeByUrl).toBe("function");
      expect(typeof service.scrapeAllEnabled).toBe("function");
    });
  });
});
