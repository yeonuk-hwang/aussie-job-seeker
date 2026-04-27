import { BaseScraper } from "./base-scraper";
import type { ScraperOptions, ScraperResult } from "../types";
import { createLogger } from "../services/logger.service";

type ScrapedJob = ScraperResult["jobs"][number];

interface ScrollPanelInfo {
  scrollH: number;
  clientH: number;
  maxScroll: number;
}

export class LinkedInScraper extends BaseScraper {
  private logger = createLogger("LinkedInScraper");

  get name(): string {
    return "linkedin";
  }

  override async checkLoginStatus(): Promise<{
    isLoggedIn: boolean;
    username?: string;
  }> {
    this.logger.debug("Checking login status");

    try {
      await this.page.goto("https://www.linkedin.com/", {
        waitUntil: "domcontentloaded",
        timeout: this.config.navigationTimeout,
      });

      await this.page.waitForTimeout(3000);

      const profileIcon = await this.page
        .locator(
          '.global-nav__me-photo, [data-testid="profile-icon"], img[alt*="profile"]',
        )
        .count();
      const signInButton = await this.page
        .locator('a[href*="login"], .nav__button-secondary')
        .count();

      if (profileIcon > 0) {
        this.logger.info("Login status: logged in");
        return { isLoggedIn: true };
      }

      if (signInButton > 0) {
        this.logger.info("Login status: not logged in");
        return { isLoggedIn: false };
      }

      this.logger.warn("Login status: unknown");
      return { isLoggedIn: false };
    } catch (error) {
      this.logger.error("Error checking login status", error);
      return { isLoggedIn: false };
    }
  }

  async scrapeSearchResults(
    url: string,
    options?: ScraperOptions,
    retryCount = 0,
  ): Promise<ScraperResult> {
    this.logger.info("Starting scrapeSearchResults", { url, retryCount });

    const jobs: ScrapedJob[] = [];
    const errors: string[] = [];
    let totalPagesVisited = 0;
    const seenJobIds = new Set<string>();

    try {
      await this.page.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: this.config.navigationTimeout,
      });

      await this.page.waitForTimeout(5000);

      let loadSuccessful = false;
      try {
        await this.page.waitForSelector("[data-job-id]", { timeout: 10000 });
        loadSuccessful = true;
        this.logger.debug("Job listings loaded");
      } catch {
        this.logger.warn(
          "Job listings not found after initial load, retrying...",
        );
        await this.page.waitForTimeout(5000);
        const count = await this.page.locator("[data-job-id]").count();
        if (count > 0) {
          loadSuccessful = true;
          this.logger.info(`Found ${count} jobs after retry`);
        }
      }

      if (!loadSuccessful) {
        throw new Error("Could not find job listings on the page");
      }

      await this.randomDelay(
        this.config.delayPageLoad.min,
        this.config.delayPageLoad.max,
      );

      let currentPage = 1;
      const maxPages = options?.maxPages || this.config.defaultMaxPages;

      while (currentPage <= maxPages) {
        totalPagesVisited++;
        this.logger.debug(`Processing page ${currentPage}/${maxPages}`);

        try {
          await this.page.waitForSelector("[data-job-id]", {
            timeout: this.config.elementTimeout,
          });

          const pageJobs = await this.extractJobsFromSearchPage();

          let newJobsCount = 0;
          for (const job of pageJobs) {
            if (!seenJobIds.has(job.posting_id)) {
              seenJobIds.add(job.posting_id);
              jobs.push(job);
              newJobsCount++;
            }
          }

          this.logger.info(
            `Page ${currentPage}: Found ${pageJobs.length} jobs (${newJobsCount} new, total unique: ${jobs.length})`,
          );

          if (newJobsCount === 0) {
            this.logger.info(
              "No new jobs found on this page, stopping pagination",
            );
            break;
          }
        } catch (error) {
          const errorMsg = `Error extracting jobs from page ${currentPage}: ${error}`;
          this.logger.error(errorMsg);
          errors.push(errorMsg);
        }

        const hasNextPage = await this.hasNextPage();
        if (!hasNextPage) {
          this.logger.info("No more pages available");
          break;
        }

        try {
          await this.goToNextPage();
          currentPage++;
        } catch (error) {
          this.logger.error(
            "Failed to navigate to next page, stopping pagination",
            error,
          );
          break;
        }
      }

      this.logger.info("Scraping completed successfully", {
        totalJobs: jobs.length,
        pagesVisited: totalPagesVisited,
        errors: errors.length,
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error("Error during scraping", {
        error: errorMessage,
        retryCount,
      });
      errors.push(`Error during scraping: ${errorMessage}`);

      if (retryCount < this.config.retry.maxRetries) {
        this.logger.info(
          `Retrying scrape (attempt ${retryCount + 1}/${this.config.retry.maxRetries})`,
        );
        await this.delay(this.config.retry.retryDelay);
        return this.scrapeSearchResults(url, options, retryCount + 1);
      }
    }

    return { jobs, totalPagesVisited, errors };
  }

  async fetchJobDetail(
    postingId: string,
    retryCount = 0,
  ): Promise<{ detail: string | null; error?: string }> {
    const jobUrl = `https://www.linkedin.com/jobs/view/${postingId}`;
    const maxRetries = 2;

    this.logger.debug("Fetching job detail", {
      postingId,
      url: jobUrl,
      retryCount,
    });

    try {
      await this.page.goto(jobUrl, {
        waitUntil: "domcontentloaded",
        timeout: this.config.navigationTimeout,
      });

      await this.page.waitForTimeout(3000);

      await this.randomDelay(
        this.config.delayBetweenRequests.min,
        this.config.delayBetweenRequests.max,
      );

      const detailSelectors = [
        ".jobs-description__content",
        ".jobs-description-content__text",
        ".jobs-box__html-content",
        '[data-test-id="job-description"]',
        ".job-details-jobs-unified-top-card__content",
        "article.jobs-description",
        ".jobs-unified-description",
      ];

      let detail: string | null = null;

      for (const selector of detailSelectors) {
        try {
          const element = this.page.locator(selector).first();
          const count = await element.count();
          if (count > 0) {
            detail = await element.textContent();
            if (detail && detail.length > 50) break;
          }
        } catch {
          // Try next selector
        }
      }

      if (!detail || detail.length < 50) {
        detail = await this.page.evaluate(() => {
          const selectors = [
            ".jobs-unified-top-card",
            ".job-details-jobs-unified-top-card",
            ".jobs-details__main-content",
            '[class*="jobs-details"]',
            "main",
          ];

          for (const sel of selectors) {
            const content = document.querySelector(sel);
            if (content) {
              const clone = content.cloneNode(true) as Element;
              clone
                .querySelectorAll(
                  "style, script, noscript, svg, button, nav, header",
                )
                .forEach((el) => el.remove());
              const text = clone.textContent || "";
              if (text.length > 100) return text;
            }
          }
          return null;
        });
      }

      if (detail) {
        detail = detail
          .replace(/\s+/g, " ")
          .replace(/\n\s*\n/g, "\n\n")
          .trim();
      }

      this.logger.debug("Job detail fetched successfully", {
        postingId,
        detailLength: detail?.length,
      });
      return { detail };
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      this.logger.error(`Error fetching job detail for ${postingId}`, {
        error: errorMessage,
        retryCount,
      });

      if (
        retryCount < maxRetries &&
        (errorMessage.includes("interrupted") ||
          errorMessage.includes("ERR_NETWORK_CHANGED") ||
          errorMessage.includes("net::") ||
          errorMessage.includes("timeout") ||
          errorMessage.includes("Timeout"))
      ) {
        this.logger.info(
          `Retrying job ${postingId} (attempt ${retryCount + 1}/${maxRetries})`,
        );
        await this.page.waitForTimeout(3000);
        return this.fetchJobDetail(postingId, retryCount + 1);
      }

      return { detail: null, error: errorMessage };
    }
  }

  private async extractJobsFromSearchPage(): Promise<ScrapedJob[]> {
    await this.scrollToLoadAllJobs();

    const jobCards = await this.page.locator("[data-job-id]").all();
    const jobs: ScrapedJob[] = [];

    this.logger.debug(`Extracting jobs from ${jobCards.length} cards`);

    for (let i = 0; i < jobCards.length; i++) {
      const card = jobCards[i]!;
      try {
        const job = await this.extractJobFromCard(card);
        if (job) {
          jobs.push(job);
        }
      } catch (error) {
        this.logger.error(`Error extracting job from card ${i}`, error);
      }
    }

    return jobs;
  }

  private async scrollToLoadAllJobs(): Promise<void> {
    this.logger.debug("Scrolling to load all jobs on current page");

    const panelInfo = await this.findScrollPanel();

    if (!panelInfo || panelInfo.maxScroll <= 0) {
      this.logger.debug("No scrollable panel found");
      return;
    }

    this.logger.debug(
      `Panel: scrollH=${panelInfo.scrollH}, clientH=${panelInfo.clientH}, maxScroll=${panelInfo.maxScroll}`,
    );

    const totalSteps = 15;
    const step = panelInfo.maxScroll / totalSteps;

    for (let i = 0; i <= totalSteps; i++) {
      const scrollTop = Math.min(i * step, panelInfo.maxScroll);

      await this.page.evaluate((pos) => {
        const all = document.querySelectorAll("*");
        for (const el of all) {
          const style = window.getComputedStyle(el);
          if (style.overflowY === "auto" || style.overflowY === "scroll") {
            const rect = el.getBoundingClientRect();
            if (
              rect.left < window.innerWidth / 2 &&
              rect.width > 300 &&
              rect.height > 300 &&
              el.scrollHeight > el.clientHeight
            ) {
              el.scrollTop = pos;
              el.dispatchEvent(new Event("scroll", { bubbles: true }));
              return;
            }
          }
        }
      }, scrollTop);

      await this.page.waitForTimeout(1500);
    }

    const finalCount = await this.page.locator("[data-job-id]").count();
    this.logger.debug(`Finished scrolling, total jobs: ${finalCount}`);
  }

  private async findScrollPanel(): Promise<ScrollPanelInfo | null> {
    return this.page.evaluate(() => {
      const all = document.querySelectorAll("*");
      for (const el of all) {
        const style = window.getComputedStyle(el);
        if (style.overflowY === "auto" || style.overflowY === "scroll") {
          const rect = el.getBoundingClientRect();
          if (
            rect.left < window.innerWidth / 2 &&
            rect.width > 300 &&
            rect.height > 300 &&
            el.scrollHeight > el.clientHeight
          ) {
            return {
              scrollH: el.scrollHeight,
              clientH: el.clientHeight,
              maxScroll: el.scrollHeight - el.clientHeight,
            };
          }
        }
      }
      return null;
    });
  }

  private async extractJobFromCard(
    card: any,
  ): Promise<ScrapedJob | null> {
    try {
      const jobId = await card.getAttribute("data-job-id");
      if (!jobId) return null;

      const linkLocator = card.locator('a[href*="/jobs/view"]').first();
      const linkCount = await linkLocator.count();

      if (linkCount === 0) {
        this.logger.debug(`No link found for job ${jobId}`);
        return null;
      }

      let href: string | null = null;
      try {
        href = await linkLocator.getAttribute("href", { timeout: 5000 });
      } catch {
        this.logger.debug(`Timeout getting href for job ${jobId}`);
        return null;
      }

      if (!href) {
        this.logger.debug(`No href found for job ${jobId}`);
        return null;
      }

      let title = "";

      try {
        const ariaLabel = await linkLocator.getAttribute("aria-label", {
          timeout: 3000,
        });
        if (ariaLabel) {
          title = ariaLabel.trim();
        }
      } catch {
        // Fallback
      }

      if (!title) {
        try {
          const strongText = await card
            .locator("strong")
            .first()
            .textContent({ timeout: 3000 });
          if (strongText) {
            title = strongText.trim();
          }
        } catch {
          // Fallback
        }
      }

      if (!title) {
        try {
          const linkText = await linkLocator.textContent({ timeout: 3000 });
          const lines = linkText
            ?.split("\n")
            .map((l: string) => l.trim())
            .filter((l: string) => l.length > 0);
          title = lines?.[0] || "";
        } catch {
          this.logger.debug(`Could not extract title for job ${jobId}`);
        }
      }

      let companyName: string | null = null;
      try {
        const companyEl = card
          .locator(
            ".artdeco-entity-lockup__subtitle, [class*=\"company\"]",
          )
          .first();
        companyName = await companyEl.textContent({ timeout: 3000 });
        companyName = companyName?.trim() || null;
      } catch {
        // Company name is optional
      }

      const fullUrl = href.startsWith("http")
        ? href
        : `https://www.linkedin.com${href}`;
      const cleanUrl = fullUrl.split("?")[0] || fullUrl;

      return {
        platform: "linkedin",
        company_name: companyName,
        position: title,
        url: cleanUrl,
        posting_id: jobId,
      };
    } catch (error) {
      this.logger.debug(`Error extracting job card: ${error}`);
      return null;
    }
  }

  private async hasNextPage(): Promise<boolean> {
    try {
      const nextButton = this.page
        .locator('button[aria-label="View next page"]')
        .first();
      const count = await nextButton.count();

      if (count === 0) {
        this.logger.debug("Next button not found");
        return false;
      }

      const isDisabled = await nextButton.evaluate(
        (el) =>
          el.hasAttribute("disabled") ||
          el.getAttribute("aria-disabled") === "true" ||
          el.classList.contains("disabled") ||
          el.classList.contains("artdeco-button--disabled"),
      );

      this.logger.debug(`Next button found, disabled: ${isDisabled}`);
      return !isDisabled;
    } catch (error) {
      this.logger.debug("Error checking for next page", error);
      return false;
    }
  }

  private async goToNextPage(): Promise<void> {
    this.logger.debug("Navigating to next page");

    try {
      const nextButton = this.page
        .locator('button[aria-label="View next page"]')
        .first();

      await nextButton.scrollIntoViewIfNeeded();
      await nextButton.click();

      await this.page.waitForTimeout(5000);
      await this.page.waitForSelector("[data-job-id]", { timeout: 20000 });

      await this.page
        .waitForSelector('[data-job-id] a[href*="/jobs/view"]', {
          timeout: 10000,
        })
        .catch(() => {
          this.logger.debug(
            "Job card links not fully loaded yet, continuing anyway",
          );
        });

      this.logger.debug("Successfully navigated to next page");
    } catch (error) {
      this.logger.error("Error navigating to next page", error);
      throw error;
    }
  }

  private async delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
