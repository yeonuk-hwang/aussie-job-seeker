import type { Page } from "playwright-core";
import type { BaseScraper } from "./base-scraper";
import { SeekScraper } from "./seek-scraper";
import { LinkedInScraper } from "./linkedin-scraper";
import type { Platform } from "../types";

export type { BaseScraper } from "./base-scraper";

export function createScraper(platform: Platform, page: Page): BaseScraper {
  switch (platform) {
    case "seek":
      return new SeekScraper(page);
    case "linkedin":
      return new LinkedInScraper(page);
    default:
      throw new Error(`Unsupported platform: ${platform}`);
  }
}

export { SeekScraper } from "./seek-scraper";
export { LinkedInScraper } from "./linkedin-scraper";
