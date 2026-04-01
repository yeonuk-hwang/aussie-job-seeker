import type { SearchUrlRepository } from "../repositories/search-url-repository.interface";
import type { SearchUrl, NewSearchUrl } from "../schema";
import type { Platform } from "../types";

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

export class SearchUrlWorkflow {
  constructor(private repository: SearchUrlRepository) {}

  /**
   * Add a new search URL to the database
   */
  async addSearchUrl(input: SearchUrlInput): Promise<SearchUrl> {
    const platform = input.platform || this.detectPlatform(input.url);

    const newSearchUrl: NewSearchUrl = {
      url: input.url,
      title: input.title || null,
      platform,
      enabled: true,
    };

    return await this.repository.saveSearchUrl(newSearchUrl);
  }

  /**
   * List all search URLs
   */
  async listSearchUrls(): Promise<SearchUrlListItem[]> {
    const urls = await this.repository.getAllSearchUrls();
    return urls.map((url) => ({
      id: url.id!,
      title: url.title,
      url: url.url,
      platform: url.platform,
      enabled: url.enabled ?? true,
      createdAt: url.created_at || new Date(),
    }));
  }

  /**
   * Toggle the enabled status of a search URL
   */
  async toggleSearchUrl(id: number): Promise<SearchUrl | null> {
    const url = await this.repository.getSearchUrlById(id);
    if (!url) {
      return null;
    }

    const newEnabled = !(url.enabled ?? true);
    return await this.repository.toggleSearchUrl(id, newEnabled);
  }

  /**
   * Delete a search URL by ID
   */
  async deleteSearchUrl(id: number): Promise<boolean> {
    return await this.repository.deleteSearchUrl(id);
  }

  /**
   * Get all enabled search URLs for scraping
   */
  async getEnabledSearchUrls(): Promise<SearchUrl[]> {
    return await this.repository.getEnabledSearchUrls();
  }

  /**
   * Get a search URL by ID
   */
  async getSearchUrlById(id: number): Promise<SearchUrl | null> {
    return await this.repository.getSearchUrlById(id);
  }

  /**
   * Detect platform from URL
   */
  private detectPlatform(url: string): Platform {
    if (url.includes("seek.com.au")) {
      return "seek";
    }
    if (url.includes("linkedin.com")) {
      return "linkedin";
    }
    // Default to seek for unknown platforms
    return "seek";
  }
}
