import type { Page } from "playwright-core";
import type { ScraperConfig } from "@aussie-job-seeker/config";
import type { BaseScraper } from "./base-scraper";

const registry = new Map<
  string,
  (page: Page, config: ScraperConfig) => BaseScraper
>();

export function registerPlatform(
  name: string,
  factory: (page: Page, config: ScraperConfig) => BaseScraper,
): void {
  registry.set(name, factory);
}

export function createScraper(
  platform: string,
  page: Page,
  config: ScraperConfig,
): BaseScraper {
  const factory = registry.get(platform);
  if (!factory) {
    throw new Error(`Unsupported platform: ${platform}`);
  }
  return factory(page, config);
}

export function listRegisteredPlatforms(): string[] {
  return Array.from(registry.keys());
}
