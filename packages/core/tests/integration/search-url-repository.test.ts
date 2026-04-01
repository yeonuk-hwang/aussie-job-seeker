import {
  describe,
  it,
  expect,
  beforeEach,
} from "bun:test";
import { SQLiteSearchUrlRepository } from "../../src/repositories/search-url-repository";
import { createTestDatabase } from "./test-utils/test-utils";
import type { drizzle } from "drizzle-orm/bun-sqlite";

describe("SQLiteSearchUrlRepository", () => {
  let db: ReturnType<typeof drizzle>;
  let repository: SQLiteSearchUrlRepository;

  beforeEach(async () => {
    // Create a fresh database with migrations for each test
    db = await createTestDatabase();
    repository = new SQLiteSearchUrlRepository(db);
  });

  describe("saveSearchUrl", () => {
    it("should save a new search URL", async () => {
      const result = await repository.saveSearchUrl({
        url: "https://www.seek.com.au/software-engineer-jobs",
        title: "Software Engineer Jobs",
        platform: "seek",
        enabled: true,
      });

      expect(result.id).toBeDefined();
      expect(result.url).toBe("https://www.seek.com.au/software-engineer-jobs");
      expect(result.title).toBe("Software Engineer Jobs");
      expect(result.platform).toBe("seek");
      expect(result.enabled).toBe(true);
    });

    it("should return existing URL if already exists", async () => {
      const url = "https://www.seek.com.au/devops-jobs";

      // First save
      const first = await repository.saveSearchUrl({
        url,
        platform: "seek",
        enabled: true,
      });

      // Second save should return the same record
      const second = await repository.saveSearchUrl({
        url,
        platform: "seek",
        enabled: false,
      });

      expect(second.id).toBe(first.id);
    });

    it("should save URL without title", async () => {
      const result = await repository.saveSearchUrl({
        url: "https://www.seek.com.au/data-jobs",
        platform: "seek",
        enabled: true,
      });

      expect(result.url).toBe("https://www.seek.com.au/data-jobs");
      expect(result.title).toBeNull();
    });
  });

  describe("getAllSearchUrls", () => {
    it("should return empty array when no URLs exist", async () => {
      const urls = await repository.getAllSearchUrls();
      expect(urls).toHaveLength(0);
    });

    it("should return all saved URLs", async () => {
      await repository.saveSearchUrl({
        url: "https://www.seek.com.au/job1",
        platform: "seek",
        enabled: true,
      });
      await repository.saveSearchUrl({
        url: "https://www.seek.com.au/job2",
        platform: "seek",
        enabled: false,
      });

      const urls = await repository.getAllSearchUrls();
      expect(urls).toHaveLength(2);
    });
  });

  describe("getEnabledSearchUrls", () => {
    it("should return only enabled URLs", async () => {
      await repository.saveSearchUrl({
        url: "https://www.seek.com.au/enabled-job",
        platform: "seek",
        enabled: true,
      });
      await repository.saveSearchUrl({
        url: "https://www.seek.com.au/disabled-job",
        platform: "seek",
        enabled: false,
      });

      const urls = await repository.getEnabledSearchUrls();
      expect(urls).toHaveLength(1);
      expect(urls[0]!.url).toBe("https://www.seek.com.au/enabled-job");
    });
  });

  describe("getSearchUrlById", () => {
    it("should return URL by ID", async () => {
      const saved = await repository.saveSearchUrl({
        url: "https://www.seek.com.au/test-job",
        platform: "seek",
        enabled: true,
      });

      const found = await repository.getSearchUrlById(saved.id!);
      expect(found).not.toBeNull();
      expect(found!.url).toBe("https://www.seek.com.au/test-job");
    });

    it("should return null for non-existent ID", async () => {
      const found = await repository.getSearchUrlById(9999);
      expect(found).toBeNull();
    });
  });

  describe("toggleSearchUrl", () => {
    it("should toggle URL enabled status", async () => {
      const saved = await repository.saveSearchUrl({
        url: "https://www.seek.com.au/toggle-job",
        platform: "seek",
        enabled: true,
      });

      // Toggle to disabled
      let updated = await repository.toggleSearchUrl(saved.id!, false);
      expect(updated!.enabled).toBe(false);

      // Toggle back to enabled
      updated = await repository.toggleSearchUrl(saved.id!, true);
      expect(updated!.enabled).toBe(true);
    });

    it("should return null for non-existent ID", async () => {
      const result = await repository.toggleSearchUrl(9999, false);
      expect(result).toBeNull();
    });
  });

  describe("deleteSearchUrl", () => {
    it("should delete URL by ID", async () => {
      const saved = await repository.saveSearchUrl({
        url: "https://www.seek.com.au/delete-job",
        platform: "seek",
        enabled: true,
      });

      const deleted = await repository.deleteSearchUrl(saved.id!);
      expect(deleted).toBe(true);

      const found = await repository.getSearchUrlById(saved.id!);
      expect(found).toBeNull();
    });

    it("should return false for non-existent ID", async () => {
      const result = await repository.deleteSearchUrl(9999);
      expect(result).toBe(false);
    });
  });

  describe("getSearchUrlByUrl", () => {
    it("should find URL by URL string", async () => {
      const url = "https://www.seek.com.au/find-by-url";
      await repository.saveSearchUrl({
        url,
        platform: "seek",
        enabled: true,
      });

      const found = await repository.getSearchUrlByUrl(url);
      expect(found).not.toBeNull();
      expect(found!.url).toBe(url);
    });

    it("should return null for non-existent URL", async () => {
      const found = await repository.getSearchUrlByUrl(
        "https://www.seek.com.au/non-existent",
      );
      expect(found).toBeNull();
    });
  });
});
