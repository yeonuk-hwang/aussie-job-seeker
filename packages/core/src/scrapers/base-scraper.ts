import type { Page } from "playwright-core";
import type { ScraperConfig } from "@aussie-job-seeker/config";
import type { ScraperOptions, ScraperResult } from "../types";

export abstract class BaseScraper {
  constructor(
    protected page: Page,
    protected config: ScraperConfig,
  ) {}

  abstract get name(): string;

  abstract scrapeSearchResults(
    url: string,
    options?: ScraperOptions,
  ): Promise<ScraperResult>;

  abstract fetchJobDetail(postingId: string): Promise<{
    detail: string | null;
    error?: string;
  }>;

  async checkLoginStatus(): Promise<{
    isLoggedIn: boolean;
    username?: string;
  }> {
    throw new Error("checkLoginStatus not implemented");
  }

  protected async randomDelay(minMs: number, maxMs: number): Promise<void> {
    const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
    await this.page.waitForTimeout(delay);
  }
}
