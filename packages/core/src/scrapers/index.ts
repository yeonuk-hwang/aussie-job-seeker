import type { Page } from "playwright-core";
import type { ScraperConfig } from "@aussie-job-seeker/config";
import type { BaseScraper } from "./base-scraper";
import { SeekScraper } from "./seek-scraper";
import { LinkedInScraper } from "./linkedin-scraper";
import {
  registerPlatform,
  createScraper as createScraperFromRegistry,
  listRegisteredPlatforms,
} from "./registry";

// Register built-in platforms
registerPlatform("seek", (page: Page, config: ScraperConfig) => new SeekScraper(page, config));
registerPlatform("linkedin", (page: Page, config: ScraperConfig) => new LinkedInScraper(page, config));

export type { BaseScraper } from "./base-scraper";
export { SeekScraper } from "./seek-scraper";
export { LinkedInScraper } from "./linkedin-scraper";
export { registerPlatform, listRegisteredPlatforms } from "./registry";

export function createScraper(
  platform: string,
  page: Page,
  config: ScraperConfig,
): BaseScraper {
  return createScraperFromRegistry(platform, page, config);
}
