import { BaseScraper } from './base-scraper';
import type { ScraperOptions, ScraperResult } from '../types';
import { createLogger } from '../services/logger.service';

// Scraping configuration defaults
const SCRAPING_CONFIG = {
  browser: {
    timeout: parseInt(process.env.BROWSER_TIMEOUT || "60000"),
    elementTimeout: parseInt(process.env.ELEMENT_TIMEOUT || "15000"),
    navigationTimeout: parseInt(process.env.NAVIGATION_TIMEOUT || "45000"), // Increased for production
  },
  scraping: {
    defaultMaxPages: parseInt(process.env.MAX_PAGES || "10"),
    delayBetweenRequests: {
      min: parseInt(process.env.DELAY_MIN || "4000"),
      max: parseInt(process.env.DELAY_MAX || "6000"),
    },
    delayPageLoad: {
      min: parseInt(process.env.DELAY_PAGE_LOAD_MIN || "2000"),
      max: parseInt(process.env.DELAY_PAGE_LOAD_MAX || "4000"),
    },
    delayPageNavigation: {
      min: parseInt(process.env.DELAY_PAGE_NAV_MIN || "3000"),
      max: parseInt(process.env.DELAY_PAGE_NAV_MAX || "5000"),
    },
  },
  retry: {
    maxRetries: parseInt(process.env.SCRAPE_MAX_RETRIES || "3"),
    retryDelay: parseInt(process.env.SCRAPE_RETRY_DELAY || "5000"),
  }
};

type ScrapedJob = ScraperResult['jobs'][number];

export class SeekScraper extends BaseScraper {
  private logger = createLogger('SeekScraper');

  get name(): string {
    return 'seek';
  }

  override async checkLoginStatus(): Promise<{
    isLoggedIn: boolean;
    username?: string;
  }> {
    this.logger.debug('Checking login status');
    
    try {
      // Navigate to platform homepage
      await this.page.goto('https://www.seek.com.au/', { 
        waitUntil: 'domcontentloaded',
        timeout: SCRAPING_CONFIG.browser.navigationTimeout
      });
      
      // Wait for load with timeout and catch errors
      await this.page.waitForLoadState('load', { timeout: 20000 }).catch(() => {
        this.logger.warn('Login check page load timeout, continuing with domcontentloaded state');
      });
      
      const accountNameEl = this.page.locator('[data-automation="account name"]').first();
      const signInEl = this.page.locator('[data-automation="sign-in-register"]');
      
      const hasAccountName = await accountNameEl.count();
      const hasSignIn = await signInEl.count();
      
      if (hasAccountName > 0) {
        const accountName = await accountNameEl.textContent();
        this.logger.info('Login status: logged in', { username: accountName?.trim() });
        return { isLoggedIn: true, username: accountName?.trim() };
      }
      
      if (hasSignIn > 0) {
        this.logger.info('Login status: not logged in');
        return { isLoggedIn: false };
      }
      
      this.logger.warn('Login status: unknown (no recognized elements found)');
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
      
      // Navigate with longer timeout
      await this.page.goto(url, { 
        waitUntil: 'domcontentloaded', 
        timeout: SCRAPING_CONFIG.browser.navigationTimeout 
      });
      
      this.logger.debug('Page domcontentloaded, waiting for load state');
      
      // Wait for load state with proper timeout handling
      let loadSuccessful = false;
      let loadErrorMessage = '';
      
      try {
        await this.page.waitForLoadState('load', { timeout: 25000 });
        this.logger.debug('Page fully loaded');
        loadSuccessful = true;
      } catch (loadError) {
        loadErrorMessage = loadError instanceof Error ? loadError.message : String(loadError);
        this.logger.warn('Page load timeout, will check for content with shorter timeout', { 
          error: loadErrorMessage
        });
      }
      
      // If load failed, try to wait for content with timeout - but don't hang
      if (!loadSuccessful) {
        this.logger.debug('Checking if content is available after load timeout');
        try {
          // Use waitForSelector with short timeout instead of locator.count() which can hang
          await this.page.waitForSelector('article[data-job-id]', { timeout: 5000 });
          this.logger.info('Content is available despite load timeout, continuing');
        } catch (selectorError) {
          const selectorErrorMessage = selectorError instanceof Error ? selectorError.message : String(selectorError);
          this.logger.error('Content not available after load timeout', { 
            loadError: loadErrorMessage,
            selectorError: selectorErrorMessage
          });
          throw new Error(`Page load timeout and no content available: ${loadErrorMessage}`);
        }
      }
      
      // Additional delay to ensure dynamic content is rendered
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
          // Wait for job cards with explicit timeout
          await this.page.waitForSelector('article[data-job-id]', { 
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
      
      // Retry logic for the entire scraping operation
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
    const jobUrl = `https://www.seek.com.au/job/${postingId}`;
    const maxRetries = 2;
    
    this.logger.debug('Fetching job detail', { postingId, url: jobUrl, retryCount });
    
    try {
      // Navigate to job page with error handling
      await this.page.goto(jobUrl, { 
        waitUntil: 'domcontentloaded', 
        timeout: SCRAPING_CONFIG.browser.navigationTimeout 
      });
      
      // Wait for load state with shorter timeout to avoid hanging
      await this.page.waitForLoadState('load', { timeout: 15000 }).catch(() => {
        this.logger.debug(`Page load timeout for job ${postingId}, continuing anyway`);
      });
      
      // Additional delay to ensure content is rendered
      await this.randomDelay(
        SCRAPING_CONFIG.scraping.delayBetweenRequests.min,
        SCRAPING_CONFIG.scraping.delayBetweenRequests.max
      );
      
      // Wait for job details with retry
      try {
        await this.page.waitForSelector('[data-automation="jobDetailsPage"]', { 
          timeout: SCRAPING_CONFIG.browser.elementTimeout 
        });
      } catch (selectorError) {
        // If selector not found, wait a bit more and try once more
        this.logger.debug(`First selector attempt failed for job ${postingId}, retrying...`);
        await this.page.waitForTimeout(2000);
        await this.page.waitForSelector('[data-automation="jobDetailsPage"]', { 
          timeout: 5000 
        });
      }
      
      const detail = await this.page.evaluate(() => {
        const jobDetailsElement = document.querySelector('[data-automation="jobDetailsPage"]');
        if (!jobDetailsElement) return null;
        
        const clone = jobDetailsElement.cloneNode(true) as Element;
        const removeElements = clone.querySelectorAll('style, script, noscript, svg');
        removeElements.forEach(el => el.remove());
        
        let text = clone.textContent || '';
        text = text
          .replace(/\s+/g, ' ')
          .replace(/\n\s*\n/g, '\n\n')
          .trim();
        
        return text;
      });

      this.logger.debug('Job detail fetched successfully', { postingId, detailLength: detail?.length });
      return { detail: detail || null };
      
    } catch (error: any) {
      const errorMessage = error?.message || String(error);
      this.logger.error(`Error fetching job detail for ${postingId}`, { error: errorMessage, retryCount });
      
      // Retry on navigation errors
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
    const jobCards = await this.page.locator('article[data-job-id]').all();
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

  private async extractJobFromCard(card: any): Promise<ScrapedJob | null> {
    try {
      const jobId = await card.getAttribute('data-job-id');
      if (!jobId) return null;

      const titleLink = card.locator('a[data-automation="jobTitle"]');
      const jobTitle = await titleLink.textContent();
      const jobUrlAttr = await titleLink.getAttribute('href');
      
      if (!jobTitle || !jobUrlAttr) {
        return null;
      }

      const postingId = this.extractPostingId(jobUrlAttr);
      
      const companyLink = card.locator('[data-automation="jobCompany"]');
      const companyName = await companyLink.textContent();

      return {
        platform: "seek",
        company_name: companyName?.trim() || null,
        position: jobTitle.trim(),
        url: `https://www.seek.com.au${jobUrlAttr}`,
        posting_id: postingId,
      };
    } catch (error) {
      this.logger.error('Error extracting job card', error);
      return null;
    }
  }

  private extractPostingId(url: string): string {
    const match = url.match(/\/job\/(\d+)/);
    return match && match[1] ? match[1] : '';
  }

  private async hasNextPage(): Promise<boolean> {
    try {
      const nextButton = this.page.locator('a[aria-label="Next"]');
      const count = await nextButton.count();
      if (count === 0) return false;
      
      const isDisabled = await nextButton.getAttribute('aria-disabled');
      if (isDisabled === 'true') return false;
      
      return true;
    } catch (error) {
      this.logger.debug('Error checking for next page', error);
      return false;
    }
  }

  private async goToNextPage(): Promise<void> {
    this.logger.debug('Navigating to next page');
    
    try {
      const nextButton = this.page.locator('a[aria-label="Next"]');
      await nextButton.scrollIntoViewIfNeeded();
      await nextButton.click({ force: true });
      
      // Use domcontentloaded with timeout
      await this.page.waitForLoadState('domcontentloaded', { timeout: 30000 });
      
      // Additional wait for content to render
      await this.randomDelay(
        SCRAPING_CONFIG.scraping.delayPageNavigation.min,
        SCRAPING_CONFIG.scraping.delayPageNavigation.max
      );
      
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
