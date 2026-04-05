/**
 * LinkedIn Job Scraper
 *
 * Scrapes job listings from LinkedIn's job search pages using Playwright.
 *
 * Architecture:
 * - LinkedIn uses a split-pane layout: left panel shows job list, right panel
 *   shows job details. Each panel has its own independent scroll container.
 * - Job cards are loaded via lazy loading as the user scrolls the left panel.
 *   To load all ~25 jobs per page, we must scroll gradually in steps.
 * - Pagination is handled via a "View next page" button at the bottom of the
 *   left panel.
 *
 * Key selectors:
 * - Job cards: [data-job-id]
 * - Job links: a[href*="/jobs/view"]
 * - Next page button: button[aria-label="View next page"]
 * - Left panel scroll container: dynamically found by overflow-y + position
 */
import { BaseScraper } from './base-scraper';
import type { ScraperOptions, ScraperResult } from '../types';
import { createLogger } from '../services/logger.service';

// Scraping configuration defaults
const SCRAPING_CONFIG = {
  browser: {
    timeout: parseInt(process.env.BROWSER_TIMEOUT || "60000"),
    elementTimeout: parseInt(process.env.ELEMENT_TIMEOUT || "15000"),
    navigationTimeout: parseInt(process.env.NAVIGATION_TIMEOUT || "45000"),
  },
  scraping: {
    defaultMaxPages: parseInt(process.env.MAX_PAGES || "10"),
    delayBetweenRequests: {
      min: parseInt(process.env.DELAY_MIN || "4000"),
      max: parseInt(process.env.DELAY_MAX || "6000"),
    },
    delayPageLoad: {
      min: parseInt(process.env.DELAY_PAGE_LOAD_MIN || "3000"),
      max: parseInt(process.env.DELAY_PAGE_LOAD_MAX || "5000"),
    },
    delayPageNavigation: {
      min: parseInt(process.env.DELAY_PAGE_NAV_MIN || "4000"),
      max: parseInt(process.env.DELAY_PAGE_NAV_MAX || "6000"),
    },
  },
  retry: {
    maxRetries: parseInt(process.env.SCRAPE_MAX_RETRIES || "3"),
    retryDelay: parseInt(process.env.SCRAPE_RETRY_DELAY || "5000"),
  }
};

type ScrapedJob = ScraperResult['jobs'][number];

/**
 * Information about the scrollable left panel container.
 */
interface ScrollPanelInfo {
  /** Total scrollable height in pixels */
  scrollH: number;
  /** Visible height in pixels */
  clientH: number;
  /** Maximum scroll position (scrollH - clientH) */
  maxScroll: number;
}

export class LinkedInScraper extends BaseScraper {
  private logger = createLogger('LinkedInScraper');

  get name(): string {
    return 'linkedin';
  }

  // =========================================================================
  // Login Status Check
  // =========================================================================

  /**
   * Checks if the browser is logged into LinkedIn.
   *
   * Navigates to the LinkedIn homepage and looks for profile indicators
   * (profile photo) vs sign-in buttons to determine login state.
   *
   * @returns Object with isLoggedIn flag and optional username
   */
  override async checkLoginStatus(): Promise<{
    isLoggedIn: boolean;
    username?: string;
  }> {
    this.logger.debug('Checking login status');

    try {
      await this.page.goto('https://www.linkedin.com/', {
        waitUntil: 'domcontentloaded',
        timeout: SCRAPING_CONFIG.browser.navigationTimeout
      });

      await this.page.waitForTimeout(3000);

      // Check for profile icon (logged in) vs sign-in button (logged out)
      const profileIcon = await this.page.locator(
        '.global-nav__me-photo, [data-testid="profile-icon"], img[alt*="profile"]'
      ).count();
      const signInButton = await this.page.locator(
        'a[href*="login"], .nav__button-secondary'
      ).count();

      if (profileIcon > 0) {
        this.logger.info('Login status: logged in');
        return { isLoggedIn: true };
      }

      if (signInButton > 0) {
        this.logger.info('Login status: not logged in');
        return { isLoggedIn: false };
      }

      this.logger.warn('Login status: unknown');
      return { isLoggedIn: false };
    } catch (error) {
      this.logger.error('Error checking login status', error);
      return { isLoggedIn: false };
    }
  }

  // =========================================================================
  // Search Results Scraping
  // =========================================================================

  /**
   * Scrapes job listings from a LinkedIn search results URL.
   *
   * Process:
   * 1. Navigate to the search URL and wait for job cards to load.
   * 2. For each page, scroll gradually to trigger lazy loading of all ~25 jobs.
   * 3. Extract job data (title, company, URL, posting_id) from each card.
   * 4. Paginate to the next page using the "View next page" button.
   * 5. Repeat until max pages reached or no more pages available.
   *
   * @param url - LinkedIn job search URL
   * @param options - Scraping options (e.g., maxPages)
   * @param retryCount - Current retry attempt (internal)
   * @returns Scraping result with jobs, pages visited, and any errors
   */
  async scrapeSearchResults(
    url: string,
    options?: ScraperOptions,
    retryCount = 0
  ): Promise<ScraperResult> {
    this.logger.info('Starting scrapeSearchResults', { url, retryCount });

    const jobs: ScrapedJob[] = [];
    const errors: string[] = [];
    let totalPagesVisited = 0;
    const seenJobIds = new Set<string>();

    try {
      // Navigate to search URL
      await this.page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: SCRAPING_CONFIG.browser.navigationTimeout
      });

      // Wait for initial job listings to load
      await this.page.waitForTimeout(5000);

      let loadSuccessful = false;
      try {
        await this.page.waitForSelector('[data-job-id]', { timeout: 10000 });
        loadSuccessful = true;
        this.logger.debug('Job listings loaded');
      } catch {
        this.logger.warn('Job listings not found after initial load, retrying...');
        await this.page.waitForTimeout(5000);
        const count = await this.page.locator('[data-job-id]').count();
        if (count > 0) {
          loadSuccessful = true;
          this.logger.info(`Found ${count} jobs after retry`);
        }
      }

      if (!loadSuccessful) {
        throw new Error('Could not find job listings on the page');
      }

      // Additional delay for dynamic content to settle
      await this.randomDelay(
        SCRAPING_CONFIG.scraping.delayPageLoad.min,
        SCRAPING_CONFIG.scraping.delayPageLoad.max
      );

      // Pagination loop
      let currentPage = 1;
      const maxPages = options?.maxPages || SCRAPING_CONFIG.scraping.defaultMaxPages;

      while (currentPage <= maxPages) {
        totalPagesVisited++;
        this.logger.debug(`Processing page ${currentPage}/${maxPages}`);

        try {
          // Wait for job cards to be present
          await this.page.waitForSelector('[data-job-id]', {
            timeout: SCRAPING_CONFIG.browser.elementTimeout
          });

          // Extract all jobs from the current page (includes scroll to load all)
          const pageJobs = await this.extractJobsFromSearchPage();

          // Deduplicate and add to results
          let newJobsCount = 0;
          for (const job of pageJobs) {
            if (!seenJobIds.has(job.posting_id)) {
              seenJobIds.add(job.posting_id);
              jobs.push(job);
              newJobsCount++;
            }
          }

          this.logger.info(
            `Page ${currentPage}: Found ${pageJobs.length} jobs (${newJobsCount} new, total unique: ${jobs.length})`
          );

          // Stop if no new jobs found
          if (newJobsCount === 0) {
            this.logger.info('No new jobs found on this page, stopping pagination');
            break;
          }
        } catch (error) {
          const errorMsg = `Error extracting jobs from page ${currentPage}: ${error}`;
          this.logger.error(errorMsg);
          errors.push(errorMsg);
        }

        // Check if there's a next page
        const hasNextPage = await this.hasNextPage();
        if (!hasNextPage) {
          this.logger.info('No more pages available');
          break;
        }

        // Navigate to next page
        try {
          await this.goToNextPage();
          currentPage++;
        } catch (error) {
          this.logger.error('Failed to navigate to next page, stopping pagination', error);
          break;
        }
      }

      this.logger.info('Scraping completed successfully', {
        totalJobs: jobs.length,
        pagesVisited: totalPagesVisited,
        errors: errors.length
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error('Error during scraping', { error: errorMessage, retryCount });
      errors.push(`Error during scraping: ${errorMessage}`);

      // Retry logic
      if (retryCount < SCRAPING_CONFIG.retry.maxRetries) {
        this.logger.info(
          `Retrying scrape (attempt ${retryCount + 1}/${SCRAPING_CONFIG.retry.maxRetries})`
        );
        await this.delay(SCRAPING_CONFIG.retry.retryDelay);
        return this.scrapeSearchResults(url, options, retryCount + 1);
      }
    }

    return { jobs, totalPagesVisited, errors };
  }

  // =========================================================================
  // Job Detail Fetching
  // =========================================================================

  /**
   * Fetches the full job description/detail from a job's detail page.
   *
   * Navigates to the job view URL and extracts the description text using
   * multiple CSS selectors with fallback strategies.
   *
   * @param postingId - LinkedIn job posting ID
   * @param retryCount - Current retry attempt (internal)
   * @returns Object with detail text or error message
   */
  async fetchJobDetail(
    postingId: string,
    retryCount = 0
  ): Promise<{ detail: string | null; error?: string }> {
    const jobUrl = `https://www.linkedin.com/jobs/view/${postingId}`;
    const maxRetries = 2;

    this.logger.debug('Fetching job detail', { postingId, url: jobUrl, retryCount });

    try {
      await this.page.goto(jobUrl, {
        waitUntil: 'domcontentloaded',
        timeout: SCRAPING_CONFIG.browser.navigationTimeout
      });

      // Wait for content to load
      await this.page.waitForTimeout(3000);

      // Anti-detection delay
      await this.randomDelay(
        SCRAPING_CONFIG.scraping.delayBetweenRequests.min,
        SCRAPING_CONFIG.scraping.delayBetweenRequests.max
      );

      // Try multiple CSS selectors for job description
      const detailSelectors = [
        '.jobs-description__content',
        '.jobs-description-content__text',
        '.jobs-box__html-content',
        '[data-test-id="job-description"]',
        '.job-details-jobs-unified-top-card__content',
        'article.jobs-description',
        '.jobs-unified-description',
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

      // Fallback: extract text from the main job details area
      if (!detail || detail.length < 50) {
        detail = await this.page.evaluate(() => {
          const selectors = [
            '.jobs-unified-top-card',
            '.job-details-jobs-unified-top-card',
            '.jobs-details__main-content',
            '[class*="jobs-details"]',
            'main',
          ];

          for (const sel of selectors) {
            const content = document.querySelector(sel);
            if (content) {
              const clone = content.cloneNode(true) as Element;
              clone.querySelectorAll('style, script, noscript, svg, button, nav, header')
                .forEach(el => el.remove());
              const text = clone.textContent || '';
              if (text.length > 100) return text;
            }
          }
          return null;
        });
      }

      // Clean up whitespace
      if (detail) {
        detail = detail
          .replace(/\s+/g, ' ')
          .replace(/\n\s*\n/g, '\n\n')
          .trim();
      }

      this.logger.debug('Job detail fetched successfully', {
        postingId,
        detailLength: detail?.length
      });
      return { detail };
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      this.logger.error(`Error fetching job detail for ${postingId}`, {
        error: errorMessage,
        retryCount
      });

      // Retry on network errors
      if (retryCount < maxRetries && (
        errorMessage.includes('interrupted') ||
        errorMessage.includes('ERR_NETWORK_CHANGED') ||
        errorMessage.includes('net::') ||
        errorMessage.includes('timeout') ||
        errorMessage.includes('Timeout')
      )) {
        this.logger.info(`Retrying job ${postingId} (attempt ${retryCount + 1}/${maxRetries})`);
        await this.page.waitForTimeout(3000);
        return this.fetchJobDetail(postingId, retryCount + 1);
      }

      return { detail: null, error: errorMessage };
    }
  }

  // =========================================================================
  // Job Card Extraction
  // =========================================================================

  /**
   * Extracts all job listings from the current search results page.
   *
   * First scrolls the left panel gradually to trigger lazy loading of all
   * ~25 jobs, then extracts data from each job card.
   *
   * @returns Array of scraped job objects
   */
  private async extractJobsFromSearchPage(): Promise<ScrapedJob[]> {
    // Scroll to load all lazy-loaded job cards
    await this.scrollToLoadAllJobs();

    const jobCards = await this.page.locator('[data-job-id]').all();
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

  /**
   * Scrolls the left panel gradually to trigger LinkedIn's lazy loading.
   *
   * LinkedIn only loads job cards as the user scrolls. Scrolling to the bottom
   * immediately doesn't work - we must scroll in gradual steps. This method:
   *
   * 1. Finds the scrollable left panel container by checking overflow-y and
   *    position (left side of screen, reasonable dimensions).
   * 2. Scrolls from top to bottom in 15 equal steps.
   * 3. Waits 1.5s between steps for lazy loading to trigger.
   *
   * This approach loads all ~25 jobs per page instead of just 8-10.
   */
  private async scrollToLoadAllJobs(): Promise<void> {
    this.logger.debug('Scrolling to load all jobs on current page');

    // Step 1: Find the left panel scroll container
    const panelInfo = await this.findScrollPanel();

    if (!panelInfo || panelInfo.maxScroll <= 0) {
      this.logger.debug('No scrollable panel found');
      return;
    }

    this.logger.debug(
      `Panel: scrollH=${panelInfo.scrollH}, clientH=${panelInfo.clientH}, maxScroll=${panelInfo.maxScroll}`
    );

    // Step 2: Scroll gradually in 15 steps from top to bottom
    const totalSteps = 15;
    const step = panelInfo.maxScroll / totalSteps;

    for (let i = 0; i <= totalSteps; i++) {
      const scrollTop = Math.min(i * step, panelInfo.maxScroll);

      await this.page.evaluate((pos) => {
        const all = document.querySelectorAll('*');
        for (const el of all) {
          const style = window.getComputedStyle(el);
          // Find the left panel scroll container
          if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
            const rect = el.getBoundingClientRect();
            if (
              rect.left < window.innerWidth / 2 &&  // Left side of screen
              rect.width > 300 &&                   // Reasonable width
              rect.height > 300 &&                  // Reasonable height
              el.scrollHeight > el.clientHeight     // Actually scrollable
            ) {
              el.scrollTop = pos;
              el.dispatchEvent(new Event('scroll', { bubbles: true }));
              return;
            }
          }
        }
      }, scrollTop);

      // Wait for lazy loading to trigger
      await this.page.waitForTimeout(1500);
    }

    const finalCount = await this.page.locator('[data-job-id]').count();
    this.logger.debug(`Finished scrolling, total jobs: ${finalCount}`);
  }

  /**
   * Finds the scrollable left panel container on LinkedIn's search results page.
   *
   * The left panel is identified by:
   * - Having overflow-y set to 'auto' or 'scroll'
   * - Being on the left side of the viewport
   * - Having reasonable dimensions (>300px width and height)
   * - Having scrollable content (scrollHeight > clientHeight)
   *
   * @returns ScrollPanelInfo or null if not found
   */
  private async findScrollPanel(): Promise<ScrollPanelInfo | null> {
    return this.page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (const el of all) {
        const style = window.getComputedStyle(el);
        if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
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

  /**
   * Extracts job data from a single job card element.
   *
   * Extracts:
   * - posting_id: from data-job-id attribute
   * - position: from link aria-label, strong text, or link text
   * - company_name: from subtitle element
   * - url: from the job view link
   *
   * Uses short timeouts and graceful error handling to avoid blocking on
   * partially loaded cards.
   *
   * @param card - Playwright Locator for the job card element
   * @returns ScrapedJob object or null if extraction failed
   */
  private async extractJobFromCard(card: any): Promise<ScrapedJob | null> {
    try {
      const jobId = await card.getAttribute('data-job-id');
      if (!jobId) return null;

      // Check if the job link exists before trying to extract it
      const linkLocator = card.locator('a[href*="/jobs/view"]').first();
      const linkCount = await linkLocator.count();

      if (linkCount === 0) {
        this.logger.debug(`No link found for job ${jobId}`);
        return null;
      }

      // Get href with short timeout to avoid blocking
      let href: string | null = null;
      try {
        href = await linkLocator.getAttribute('href', { timeout: 5000 });
      } catch {
        this.logger.debug(`Timeout getting href for job ${jobId}`);
        return null;
      }

      if (!href) {
        this.logger.debug(`No href found for job ${jobId}`);
        return null;
      }

      // Extract job title with multiple fallback strategies
      let title = '';

      // Strategy 1: aria-label on the link
      try {
        const ariaLabel = await linkLocator.getAttribute('aria-label', { timeout: 3000 });
        if (ariaLabel) {
          title = ariaLabel.trim();
        }
      } catch {
        // Fallback to next strategy
      }

      // Strategy 2: strong element text
      if (!title) {
        try {
          const strongText = await card.locator('strong').first().textContent({ timeout: 3000 });
          if (strongText) {
            title = strongText.trim();
          }
        } catch {
          // Fallback to next strategy
        }
      }

      // Strategy 3: link text (first non-empty line)
      if (!title) {
        try {
          const linkText = await linkLocator.textContent({ timeout: 3000 });
          const lines = linkText
            ?.split('\n')
            .map((l: string) => l.trim())
            .filter((l: string) => l.length > 0);
          title = lines?.[0] || '';
        } catch {
          this.logger.debug(`Could not extract title for job ${jobId}`);
        }
      }

      // Extract company name (optional)
      let companyName: string | null = null;
      try {
        const companyEl = card.locator(
          '.artdeco-entity-lockup__subtitle, [class*="company"]'
        ).first();
        companyName = await companyEl.textContent({ timeout: 3000 });
        companyName = companyName?.trim() || null;
      } catch {
        // Company name is optional, skip on error
      }

      // Build full URL
      const fullUrl = href.startsWith('http') ? href : `https://www.linkedin.com${href}`;
      const cleanUrl = fullUrl.split('?')[0] || fullUrl;

      return {
        platform: 'linkedin',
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

  // =========================================================================
  // Pagination
  // =========================================================================

  /**
   * Checks if there's a next page available.
   *
   * Looks for the "View next page" button and checks if it's enabled.
   *
   * @returns true if next page is available
   */
  private async hasNextPage(): Promise<boolean> {
    try {
      const nextButton = this.page.locator(
        'button[aria-label="View next page"]'
      ).first();
      const count = await nextButton.count();

      if (count === 0) {
        this.logger.debug('Next button not found');
        return false;
      }

      // Check if button is disabled
      const isDisabled = await nextButton.evaluate(el =>
        el.hasAttribute('disabled') ||
        el.getAttribute('aria-disabled') === 'true' ||
        el.classList.contains('disabled') ||
        el.classList.contains('artdeco-button--disabled')
      );

      this.logger.debug(`Next button found, disabled: ${isDisabled}`);
      return !isDisabled;
    } catch (error) {
      this.logger.debug('Error checking for next page', error);
      return false;
    }
  }

  /**
   * Navigates to the next page of search results.
   *
   * Clicks the "View next page" button and waits for the new job cards to load.
   * Waits for both the job cards and their links to be available.
   */
  private async goToNextPage(): Promise<void> {
    this.logger.debug('Navigating to next page');

    try {
      const nextButton = this.page.locator(
        'button[aria-label="View next page"]'
      ).first();

      // Scroll button into view and click
      await nextButton.scrollIntoViewIfNeeded();
      await nextButton.click();

      // Wait for page transition and job cards to load
      await this.page.waitForTimeout(5000);
      await this.page.waitForSelector('[data-job-id]', { timeout: 20000 });

      // Wait for job card links to be available (needed for extraction)
      await this.page.waitForSelector(
        '[data-job-id] a[href*="/jobs/view"]',
        { timeout: 10000 }
      ).catch(() => {
        this.logger.debug('Job card links not fully loaded yet, continuing anyway');
      });

      this.logger.debug('Successfully navigated to next page');
    } catch (error) {
      this.logger.error('Error navigating to next page', error);
      throw error;
    }
  }

  // =========================================================================
  // Utility
  // =========================================================================

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
