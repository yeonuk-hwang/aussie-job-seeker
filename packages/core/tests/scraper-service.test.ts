import { describe, it, expect, mock, beforeEach } from "bun:test";
import { ScraperService, type ScrapeResult } from "../src/services/scraper.service";
import type { SearchUrlRepository, JobRepository } from "../src/repositories";

describe("ScraperService", () => {
  describe("close", () => {
    it("should expose a close method", () => {
      const mockSearchUrlRepo = {} as SearchUrlRepository;
      const mockJobRepo = {} as JobRepository;
      const service = new ScraperService(mockSearchUrlRepo, mockJobRepo);

      expect(typeof service.close).toBe("function");
    });
  });
});
