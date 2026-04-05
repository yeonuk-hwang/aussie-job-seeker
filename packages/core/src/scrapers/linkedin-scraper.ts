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

export class LinkedInScraper extends BaseScraper {
  private logger = createLogger('LinkedInScraper');

  get name(): string {
    return 'linkedin';
  }

  override async checkLoginStatus(): Promise<{
    isLoggedIn: boolean;
    username?: string;
  }> {
    this.logger.debug('Checking login status');

    try {
      // Navigate to LinkedIn homepage
      await this.page.goto('https://www.linkedin.com/', {
        waitUntil: 'domcontentloaded',
        timeout: SCRAPING_CONFIG.browser.navigationTimeout
      });

      await this.page.waitForTimeout(3000);

      // Check for profile icon or user menu
      const profileIcon = await this.page.locator('.global-nav__me-photo, [data-testid="profile-icon"], img[alt*="profile"]').count();
      const signInButton = await this.page.locator('a[href*="login"], .nav__button-secondary').count();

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

  async scrapeSearchResults(url: string, options?: ScraperOptions, retryCount = 0): Promise<ScraperResult> {
    this.logger.info('Starting scrapeSearchResults', { url, retryCount });

    const jobs: ScrapedJob[] = [];
    const errors: string[] = [];
    let totalPagesVisited = 0;
    const seenJobIds = new Set<string>();

    try {
      this.logger.debug('Navigating to URL', { url, timeout: SCRAPING_CONFIG.browser.navigationTimeout });

      await this.page.goto(url, {
        waitUntil: 'domcontentloaded',
        timeout: SCRAPING_CONFIG.browser.navigationTimeout
      });

      this.logger.debug('Page domcontentloaded, waiting for content');

      // Wait for job listings to load
      await this.page.waitForTimeout(5000);

      let loadSuccessful = false;
      try {
        await this.page.waitForSelector('[data-job-id]', { timeout: 10000 });
        loadSuccessful = true;
        this.logger.debug('Job listings loaded');
      } catch (selectorError) {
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

      // Additional delay for dynamic content
      await this.randomDelay(
        SCRAPING_CONFIG.scraping.delayPageLoad.min,
        SCRAPING_CONFIG.scraping.delayPageLoad.max
      );

      let currentPage = 1;
      const maxPages = options?.maxPages || SCRAPING_CONFIG.scraping.defaultMaxPages;

      while (currentPage <= maxPages) {
        totalPagesVisited++;
        this.logger.debug(`Processing page ${currentPage}/${maxPages}`);

        try {
          // Wait for job cards
          await this.page.waitForSelector('[data-job-id]', {
            timeout: SCRAPING_CONFIG.browser.elementTimeout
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

          this.logger.info(`Page ${currentPage}: Found ${pageJobs.length} jobs (${newJobsCount} new, total unique: ${jobs.length})`);

          if (newJobsCount === 0) {
            this.logger.info('No new jobs found on this page, stopping pagination');
            break;
          }
        } catch (error) {
          const errorMsg = `Error extracting jobs from page ${currentPage}: ${error}`;
          this.logger.error(errorMsg);
          errors.push(errorMsg);
        }

        const hasNextPage = await this.hasNextPage();

        if (!hasNextPage) {
          this.logger.info('No more pages available');
          break;
        }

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
        this.logger.info(`Retrying scrape (attempt ${retryCount + 1}/${SCRAPING_CONFIG.retry.maxRetries})`);
        await this.delay(SCRAPING_CONFIG.retry.retryDelay);
        return this.scrapeSearchResults(url, options, retryCount + 1);
      }
    }

    return { jobs, totalPagesVisited, errors };
  }

  async fetchJobDetail(postingId: string, retryCount = 0): Promise<{
    detail: string | null;
    error?: string;
  }> {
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

      // Additional delay
      await this.randomDelay(
        SCRAPING_CONFIG.scraping.delayBetweenRequests.min,
        SCRAPING_CONFIG.scraping.delayBetweenRequests.max
      );

      // Try to find job description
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
        } catch (e) {
          // Try next selector
        }
      }

      // If no specific selector worked, try to get the whole job details area
      if (!detail || detail.length < 50) {
        detail = await this.page.evaluate(() => {
          // Try to find the main content area
          const selectors = [
            '.jobs-unified-top-card',
            '.job-details-jobs-unified-top-card',
            '.jobs-details__main-content',
            '[class*="jobs-details"]',
            'main'
          ];

          for (const sel of selectors) {
            const content = document.querySelector(sel);
            if (content) {
              const clone = content.cloneNode(true) as Element;
              const removeElements = clone.querySelectorAll('style, script, noscript, svg, button, nav, header');
              removeElements.forEach(el => el.remove());
              const text = clone.textContent || '';
              if (text.length > 100) return text;
            }
          }
          return null;
        });
      }

      if (detail) {
        // Clean up the text
        detail = detail
          .replace(/\s+/g, ' ')
          .replace(/\n\s*\n/g, '\n\n')
          .trim();
      }

      this.logger.debug('Job detail fetched successfully', { postingId, detailLength: detail?.length });
      return { detail };

    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      this.logger.error(`Error fetching job detail for ${postingId}`, { error: errorMessage, retryCount });

      // Retry on certain errors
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

      return {
        detail: null,
        error: errorMessage
      };
    }
  }

  private async extractJobsFromSearchPage(): Promise<ScrapedJob[]> {
    // First, scroll to load all lazy-loaded content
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

  private async scrollToLoadAllJobs(): Promise<void> {
    this.logger.debug('Scrolling to load all jobs on current page');

    // Find the left panel scroll container info
    const panelInfo = await this.page.evaluate(() => {
      const all = document.querySelectorAll('*');
      for (const el of all) {
        const style = window.getComputedStyle(el);
        if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
          const rect = el.getBoundingClientRect();
          // Left panel: left side of screen, reasonable width and height
          if (rect.left < window.innerWidth / 2 && rect.width > 300 && rect.height > 300 && el.scrollHeight > el.clientHeight) {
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

    if (!panelInfo || panelInfo.maxScroll <= 0) {
      this.logger.debug('No scrollable panel found');
      return;
    }

    this.logger.debug(`Panel: scrollH=${panelInfo.scrollH}, clientH=${panelInfo.clientH}, maxScroll=${panelInfo.maxScroll}`);

    // Scroll gradually from top to bottom to trigger lazy loading
    const totalSteps = 15;
    const step = panelInfo.maxScroll / totalSteps;

    for (let i = 0; i <= totalSteps; i++) {
      const scrollTop = Math.min(i * step, panelInfo.maxScroll);

      await this.page.evaluate((pos) => {
        const all = document.querySelectorAll('*');
        for (const el of all) {
          const style = window.getComputedStyle(el);
          if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
            const rect = el.getBoundingClientRect();
            if (rect.left < window.innerWidth / 2 && rect.width > 300 && rect.height > 300 && el.scrollHeight > el.clientHeight) {
              el.scrollTop = pos;
              el.dispatchEvent(new Event('scroll', { bubbles: true }));
              return;
            }
          }
        }
      }, scrollTop);

      await this.page.waitForTimeout(1500);
    }

    const finalCount = await this.page.locator('[data-job-id]').count();
    this.logger.debug(`Finished scrolling, total jobs: ${finalCount}`);
  }

  private async extractJobFromCard(card: any): Promise<ScrapedJob | null> {
    try {
      const jobId = await card.getAttribute('data-job-id');
      if (!jobId) return null;

      // Get the link element which contains both URL and title
      // First check if link exists to avoid timeout
      const linkLocator = card.locator('a[href*="/jobs/view"]').first();
      const linkCount = await linkLocator.count();
      
      if (linkCount === 0) {
        this.logger.debug(`No link found for job ${jobId}`);
        return null;
      }

      // Get href with shorter timeout
      let href: string | null = null;
      try {
        href = await linkLocator.getAttribute('href', { timeout: 5000 });
      } catch (e) {
        this.logger.debug(`Timeout getting href for job ${jobId}`);
        return null;
      }

      if (!href) {
        this.logger.debug(`No href found for job ${jobId}`);
        return null;
      }

      // Extract title - try aria-label first, then strong element, then link text
      let title = '';
      try {
        const ariaLabel = await linkLocator.getAttribute('aria-label', { timeout: 3000 });
        if (ariaLabel) {
          title = ariaLabel.trim();
        }
      } catch (e) {
        // Fallback to other methods
      }

      if (!title) {
        try {
          const strongText = await card.locator('strong').first().textContent({ timeout: 3000 });
          if (strongText) {
            title = strongText.trim();
          }
        } catch (e) {
          // Fallback to link text
        }
      }

      if (!title) {
        try {
          const linkText = await linkLocator.textContent({ timeout: 3000 });
          // Get first non-empty line
          const lines = linkText?.split('\n').map((l: string) => l.trim()).filter((l: string) => l.length > 0);
          title = lines?.[0] || '';
        } catch (e) {
          this.logger.debug(`Could not extract title for job ${jobId}`);
        }
      }

      // Get company name
      let companyName: string | null = null;
      try {
        const companyEl = card.locator('.artdeco-entity-lockup__subtitle, [class*="company"]').first();
        companyName = await companyEl.textContent({ timeout: 3000 });
        companyName = companyName?.trim() || null;
      } catch (e) {
        // Company name is optional
      }

      // Build full URL
      const fullUrl = href.startsWith('http') ? href : `https://www.linkedin.com${href}`;

      // Clean up URL - remove query parameters for posting_id extraction
      const cleanUrl = fullUrl.split('?')[0] || fullUrl;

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
      // LinkedIn uses buttons for pagination with aria-label="View next page"
      const nextButton = this.page.locator('button[aria-label="View next page"]').first();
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

  private async goToNextPage(): Promise<void> {
    this.logger.debug('Navigating to next page');

    try {
      const nextButton = this.page.locator('button[aria-label="View next page"]').first();

      // Scroll the button into view
      await nextButton.scrollIntoViewIfNeeded();

      // Click the button
      await nextButton.click();

      // Wait for page to load - LinkedIn reloads the job list
      // Use a longer initial wait for the page transition
      await this.page.waitForTimeout(5000);

      // Wait for job cards to appear and stabilize
      await this.page.waitForSelector('[data-job-id]', { timeout: 20000 });

      // Additional wait for all dynamic content (links, images) to load
      await this.page.waitForTimeout(3000);

      // Wait for job card links to be available
      await this.page.waitForSelector('[data-job-id] a[href*="/jobs/view"]', { timeout: 10000 }).catch(() => {
        this.logger.debug('Job card links not fully loaded yet, continuing anyway');
      });

      this.logger.debug('Successfully navigated to next page');
    } catch (error) {
      this.logger.error('Error navigating to next page', error);
      throw error;
    }
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
