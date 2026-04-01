import type { SearchUrl, NewSearchUrl } from "../schema";
import type { Platform } from "../types";
import type { SearchUrlRepository } from "../repositories";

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
  constructor(private repository: SearchUrlRepository) {}

  async add(input: SearchUrlInput): Promise<SearchUrl> {
    const platform = input.platform || this.detectPlatform(input.url);

    const newSearchUrl: NewSearchUrl = {
      url: input.url,
      title: input.title || null,
      platform,
      enabled: true,
    };

    return await this.repository.saveSearchUrl(newSearchUrl);
  }

  async list(): Promise<SearchUrlListItem[]> {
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

  async toggle(id: number): Promise<SearchUrl | null> {
    const url = await this.repository.getSearchUrlById(id);
    if (!url) {
      return null;
    }

    const newEnabled = !(url.enabled ?? true);
    return await this.repository.toggleSearchUrl(id, newEnabled);
  }

  async delete(id: number): Promise<boolean> {
    return await this.repository.deleteSearchUrl(id);
  }

  async getById(id: number): Promise<SearchUrl | null> {
    return await this.repository.getSearchUrlById(id);
  }

  async getEnabled(): Promise<SearchUrl[]> {
    return await this.repository.getEnabledSearchUrls();
  }

  private detectPlatform(url: string): Platform {
    if (url.includes("seek.com.au")) {
      return "seek";
    }
    if (url.includes("linkedin.com")) {
      return "linkedin";
    }
    return "seek";
  }
}
