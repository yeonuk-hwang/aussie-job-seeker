import {
  describe,
  it,
  expect,
  beforeEach,
  mock,
} from "bun:test";
import { SearchUrlWorkflow } from "../../src/services/search-url.workflow";
import type { SearchUrlRepository } from "../../src/repositories/search-url-repository";
import type { SearchUrl } from "../../src/schema";

describe("SearchUrlWorkflow", () => {
  let workflow: SearchUrlWorkflow;
  let mockRepository: SearchUrlRepository;

  beforeEach(() => {
    mockRepository = {
      saveSearchUrl: mock(() => Promise.resolve({} as SearchUrl)),
      getSearchUrlByUrl: mock(() => Promise.resolve(null)),
      getAllSearchUrls: mock(() => Promise.resolve([])),
      getEnabledSearchUrls: mock(() => Promise.resolve([])),
      toggleSearchUrl: mock(() => Promise.resolve(null)),
      getSearchUrlById: mock(() => Promise.resolve(null)),
      deleteSearchUrl: mock(() => Promise.resolve(false)),
      getProgressBySearchUrlId: mock(() => Promise.resolve(null)),
      saveProgress: mock(() => Promise.resolve()),
    } as unknown as SearchUrlRepository;
    
    workflow = new SearchUrlWorkflow(mockRepository);
  });

  describe("addSearchUrl", () => {
    it("should add a new search URL with auto-detected platform", async () => {
      const mockSave = mock(() =>
        Promise.resolve({
          id: 1,
          url: "https://www.seek.com.au/jobs",
          title: "Test Jobs",
          platform: "seek",
          enabled: true,
        } as SearchUrl),
      );

      (workflow as any).repository.saveSearchUrl = mockSave;

      const result = await workflow.addSearchUrl({
        url: "https://www.seek.com.au/jobs",
        title: "Test Jobs",
      });

      expect(result.platform).toBe("seek");
      expect(mockSave).toHaveBeenCalled();
    });

    it("should detect linkedin platform from URL", async () => {
      const mockSave = mock(() =>
        Promise.resolve({
          id: 2,
          url: "https://www.linkedin.com/jobs",
          title: "LinkedIn Jobs",
          platform: "linkedin",
          enabled: true,
        } as SearchUrl),
      );

      (workflow as any).repository.saveSearchUrl = mockSave;

      const result = await workflow.addSearchUrl({
        url: "https://www.linkedin.com/jobs",
        title: "LinkedIn Jobs",
      });

      expect(result.platform).toBe("linkedin");
    });

    it("should default to seek for unknown platforms", async () => {
      const mockSave = mock(() =>
        Promise.resolve({
          id: 3,
          url: "https://example.com/jobs",
          title: "Other Jobs",
          platform: "seek",
          enabled: true,
        } as SearchUrl),
      );

      (workflow as any).repository.saveSearchUrl = mockSave;

      const result = await workflow.addSearchUrl({
        url: "https://example.com/jobs",
        title: "Other Jobs",
      });

      expect(result.platform).toBe("seek");
    });
  });

  describe("listSearchUrls", () => {
    it("should return formatted list of URLs", async () => {
      const mockUrls: SearchUrl[] = [
        {
          id: 1,
          url: "https://seek.com/job1",
          title: "Job 1",
          platform: "seek",
          enabled: true,
          created_at: new Date("2024-01-01"),
        },
        {
          id: 2,
          url: "https://seek.com/job2",
          title: null,
          platform: "seek",
          enabled: false,
          created_at: new Date("2024-01-02"),
        },
      ];

      (workflow as any).repository.getAllSearchUrls = mock(() =>
        Promise.resolve(mockUrls),
      );

      const result = await workflow.listSearchUrls();

      expect(result).toHaveLength(2);
      expect(result[0]!.id).toBe(1);
      expect(result[0]!.title).toBe("Job 1");
      expect(result[0]!.enabled).toBe(true);
      expect(result[1]!.title).toBeNull();
      expect(result[1]!.enabled).toBe(false);
    });

    it("should return empty array when no URLs", async () => {
      (workflow as any).repository.getAllSearchUrls = mock(() =>
        Promise.resolve([]),
      );

      const result = await workflow.listSearchUrls();

      expect(result).toHaveLength(0);
    });
  });

  describe("toggleSearchUrl", () => {
    it("should toggle URL from enabled to disabled", async () => {
      (workflow as any).repository.getSearchUrlById = mock(() =>
        Promise.resolve({
          id: 1,
          url: "https://seek.com/job",
          title: "Job",
          platform: "seek",
          enabled: true,
          created_at: new Date(),
        } as SearchUrl),
      );

      (workflow as any).repository.toggleSearchUrl = mock(() =>
        Promise.resolve({
          id: 1,
          url: "https://seek.com/job",
          title: "Job",
          platform: "seek",
          enabled: false,
          created_at: new Date(),
        } as SearchUrl),
      );

      const result = await workflow.toggleSearchUrl(1);

      expect(result).not.toBeNull();
      expect(result!.enabled).toBe(false);
    });

    it("should return null for non-existent URL", async () => {
      (workflow as any).repository.getSearchUrlById = mock(() =>
        Promise.resolve(null),
      );

      const result = await workflow.toggleSearchUrl(999);

      expect(result).toBeNull();
    });
  });
});
