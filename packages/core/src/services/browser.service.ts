import type { BrowserContext, Page } from "playwright-core";
import { createBrowserContext } from "../browser";
import type { BaseScraper } from "../scrapers";
import type { Platform } from "../types";
import { createLogger } from "./logger.service";

export class BrowserService {
  private logger = createLogger("BrowserService");
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private loggedInPlatforms = new Set<Platform>();

  constructor(private authSessionDir: string) {}

  async ensureBrowser(): Promise<Page> {
    if (!this.context) {
      this.logger.info("Initializing browser context");
      this.context = await createBrowserContext(this.authSessionDir);
      const pages = this.context.pages();
      this.page =
        pages.length > 0 ? pages[0]! : await this.context.newPage();
      this.logger.info("Browser context initialized", {
        hasExistingPage: pages.length > 0,
      });
      this.loggedInPlatforms.clear();
    }

    if (!this.page) {
      throw new Error("Browser page not available");
    }

    return this.page;
  }

  async ensureLoggedIn(
    platform: Platform,
    scraper: BaseScraper,
  ): Promise<void> {
    if (this.loggedInPlatforms.has(platform)) {
      this.logger.debug("Already logged in for platform", { platform });
      return;
    }

    await this.ensureBrowser();
    this.logger.info("Checking login status", { platform });

    const status = await scraper.checkLoginStatus();

    this.logger.info("Login status check completed", {
      platform,
      isLoggedIn: status.isLoggedIn,
      username: status.username,
    });

    if (!status.isLoggedIn) {
      this.logger.error("Not logged in - aborting scrape", { platform });
      throw new Error(
        `Not logged in to ${platform}. Please login first.`,
      );
    }

    this.loggedInPlatforms.add(platform);
  }

  getPage(): Page | null {
    return this.page;
  }

  async close(): Promise<void> {
    if (this.context) {
      this.logger.info("Closing browser context");
      try {
        await Promise.race([
          this.context.close(),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error("Browser context close timeout")),
              10000,
            ),
          ),
        ]);
        this.logger.info("Browser context closed successfully");
      } catch (closeError) {
        this.logger.error("Failed to close browser context", closeError);
        throw closeError;
      } finally {
        this.context = null;
        this.page = null;
        this.loggedInPlatforms.clear();
      }
    }
  }
}
