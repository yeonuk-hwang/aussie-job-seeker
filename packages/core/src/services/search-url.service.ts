import type { SearchUrl, NewSearchUrl } from "../schema";
import type { Platform } from "../types";
import type { SearchUrlRepository } from "../repositories";
import { createLogger } from "./logger.service";

export interface SearchUrlInput {
  url: string;
  title?: string;
  platform?: Platform;
}

export interface SearchUrlListItem {
  id: number;
  title: string | null;
  url: string;
  platform: string;
  enabled: boolean;
  createdAt: Date;
}

export class SearchUrlService {
  private logger = createLogger("SearchUrlService");

  constructor(private repository: SearchUrlRepository) {
    this.logger.info("SearchUrlService initialized");
  }

  async add(input: SearchUrlInput): Promise<SearchUrl> {
    this.logger.info("Adding new search URL", { url: input.url, title: input.title });
    
    const platform = input.platform || this.detectPlatform(input.url);
    this.logger.debug("Detected platform", { platform, url: input.url });

    const newSearchUrl: NewSearchUrl = {
      url: input.url,
      title: input.title || null,
      platform,
      enabled: true,
    };

    try {
      const result = await this.repository.saveSearchUrl(newSearchUrl);
      this.logger.info("Successfully added search URL", { 
        id: result.id, 
        url: result.url,
        platform: result.platform 
      });
      return result;
    } catch (error) {
      this.logger.error("Failed to add search URL", { url: input.url, error });
      throw error;
    }
  }

  async list(): Promise<SearchUrlListItem[]> {
    this.logger.debug("Listing all search URLs");
    
    try {
      const urls = await this.repository.getAllSearchUrls();
      this.logger.info("Retrieved search URLs", { count: urls.length });
      
      return urls
        .map((url) => ({
          id: url.id!,
          title: url.title,
          url: url.url,
          platform: url.platform,
          enabled: url.enabled ?? true,
          createdAt: url.created_at || new Date(),
        }))
        .sort((a, b) => {
          const platformCmp = a.platform.localeCompare(b.platform);
          if (platformCmp !== 0) return platformCmp;
          return (a.title || "").localeCompare(b.title || "");
        });
    } catch (error) {
      this.logger.error("Failed to list search URLs", error);
      throw error;
    }
  }

  async toggle(id: number): Promise<SearchUrl | null> {
    this.logger.info("Toggling search URL", { id });
    
    const url = await this.repository.getSearchUrlById(id);
    if (!url) {
      this.logger.warn("Search URL not found for toggle", { id });
      return null;
    }

    const newEnabled = !(url.enabled ?? true);
    this.logger.debug("Toggling URL status", { 
      id, 
      oldStatus: url.enabled, 
      newStatus: newEnabled 
    });

    try {
      const result = await this.repository.toggleSearchUrl(id, newEnabled);
      this.logger.info("Successfully toggled URL", { id, enabled: newEnabled });
      return result;
    } catch (error) {
      this.logger.error("Failed to toggle URL", { id, error });
      throw error;
    }
  }

  async delete(id: number): Promise<boolean> {
    this.logger.info("Deleting search URL", { id });
    
    try {
      const success = await this.repository.deleteSearchUrl(id);
      if (success) {
        this.logger.info("Successfully deleted search URL", { id });
      } else {
        this.logger.warn("Failed to delete search URL - not found", { id });
      }
      return success;
    } catch (error) {
      this.logger.error("Failed to delete search URL", { id, error });
      throw error;
    }
  }

  async getById(id: number): Promise<SearchUrl | null> {
    this.logger.debug("Getting search URL by ID", { id });
    
    try {
      const result = await this.repository.getSearchUrlById(id);
      if (result) {
        this.logger.debug("Found search URL", { id, url: result.url });
      } else {
        this.logger.debug("Search URL not found", { id });
      }
      return result;
    } catch (error) {
      this.logger.error("Failed to get search URL by ID", { id, error });
      throw error;
    }
  }

  async update(id: number, data: Partial<SearchUrlInput>): Promise<SearchUrl | null> {
    this.logger.info("Updating search URL", { id, ...data });
    
    try {
      const updateData: Partial<NewSearchUrl> = {};
      if (data.url !== undefined) updateData.url = data.url;
      if (data.title !== undefined) updateData.title = data.title || null;
      if (data.platform !== undefined) updateData.platform = data.platform;
      
      const result = await this.repository.updateSearchUrl(id, updateData);
      if (result) {
        this.logger.info("Successfully updated search URL", { id });
      } else {
        this.logger.warn("Search URL not found for update", { id });
      }
      return result;
    } catch (error) {
      this.logger.error("Failed to update search URL", { id, error });
      throw error;
    }
  }

  async getEnabled(): Promise<SearchUrl[]> {
    this.logger.debug("Getting enabled search URLs");
    
    try {
      const urls = await this.repository.getEnabledSearchUrls();
      this.logger.info("Retrieved enabled search URLs", { count: urls.length });
      return urls;
    } catch (error) {
      this.logger.error("Failed to get enabled search URLs", error);
      throw error;
    }
  }

  private detectPlatform(url: string): Platform {
    if (url.includes("seek.com.au")) {
      return "seek";
    }
    if (url.includes("linkedin.com")) {
      return "linkedin";
    }
    this.logger.debug("Unknown platform, defaulting to seek", { url });
    return "seek";
  }
}
