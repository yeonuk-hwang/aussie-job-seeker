import { BaseScraper } from './base-scraper';
import type { ScraperOptions, ScraperResult } from '../types';
import { config } from '../config';

type ScrapedJob = ScraperResult['jobs'][number];

export class SeekScraper extends BaseScraper {
  get name(): string {
    return 'seek';
  }

  override async checkLoginStatus(): Promise<{
    isLoggedIn: boolean;
    username?: string;
  }> {
    // Navigate to platform homepage
    await this.page.goto('https://www.seek.com.au/', { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('load');
    
    const accountNameEl = this.page.locator('[data-automation="account name"]').first();
    const signInEl = this.page.locator('[data-automation="sign-in-register"]');
    
    const hasAccountName = await accountNameEl.count();
    const hasSignIn = await signInEl.count();
    
    if (hasAccountName > 0) {
      const accountName = await accountNameEl.textContent();
      return { isLoggedIn: true, username: accountName?.trim() };
    }
    
    if (hasSignIn > 0) {
      return { isLoggedIn: false };
    }
    
    return { isLoggedIn: false };
  }

  async scrapeSearchResults(url: string, options?: ScraperOptions): Promise<ScraperResult> {
    const jobs: ScrapedJob[] = [];
    const errors: string[] = [];
    let totalPagesVisited = 0;
    const seenJobIds = new Set<string>();

    try {
      await this.page.goto(url, { 
        waitUntil: 'domcontentloaded', 
        timeout: config.browser.timeout 
      });
      await this.page.waitForLoadState('load');
      await this.randomDelay(
        config.scraping.delayPageLoad.min,
        config.scraping.delayPageLoad.max
      );

      let currentPage = 1;
      const maxPages = options?.maxPages || config.scraping.defaultMaxPages;

      while (currentPage <= maxPages) {
        totalPagesVisited++;

        try {
          await this.page.waitForSelector('article[data-job-id]', { timeout: config.browser.elementTimeout });
          const pageJobs = await this.extractJobsFromSearchPage();
          
          let newJobsCount = 0;
          for (const job of pageJobs) {
            if (!seenJobIds.has(job.posting_id)) {
              seenJobIds.add(job.posting_id);
              jobs.push(job);
              newJobsCount++;
            }
          }
          
          console.log(`Page ${currentPage}: Found ${pageJobs.length} jobs (${newJobsCount} new, total unique: ${jobs.length})`);
          
          if (newJobsCount === 0) {
            console.log('No new jobs found on this page, stopping pagination.');
            break;
          }
        } catch (error) {
          errors.push(`Error extracting jobs from page ${currentPage}: ${error}`);
        }

        const hasNextPage = await this.hasNextPage();
        
        if (!hasNextPage) {
          console.log('No more pages available.');
          break;
        }
        
        try {
          await this.goToNextPage();
          currentPage++;
        } catch (error) {
          console.error('Failed to navigate to next page, stopping pagination.');
          break; // Stop pagination on error
        }
      }

    } catch (error) {
      errors.push(`Error during scraping: ${error}`);
    }

    return { jobs, totalPagesVisited, errors };
  }

  async fetchJobDetail(postingId: string): Promise<{
    detail: string | null;
    error?: string;
  }> {
    const jobUrl = `https://www.seek.com.au/job/${postingId}`;
    
    try {
      await this.page.goto(jobUrl, { 
        waitUntil: 'domcontentloaded', 
        timeout: config.browser.timeout 
      });
      await this.page.waitForLoadState('load');
      await this.randomDelay(
        config.scraping.delayBetweenRequests.min,
        config.scraping.delayBetweenRequests.max
      );
      
      await this.page.waitForSelector('[data-automation="jobDetailsPage"]', { timeout: config.browser.elementTimeout });
      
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

      return { detail: detail || null };
    } catch (error: any) {
      return { 
        detail: null, 
        error: error?.message || String(error) 
      };
    }
  }

  private async extractJobsFromSearchPage(): Promise<ScrapedJob[]> {
    const jobCards = await this.page.locator('article[data-job-id]').all();
    const jobs: ScrapedJob[] = [];

    for (const card of jobCards) {
      try {
        const job = await this.extractJobFromCard(card);
        if (job) {
          jobs.push(job);
        }
      } catch (error) {
        console.error('Error extracting job from card:', error);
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
      console.error('Error extracting job card:', error);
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
      return false;
    }
  }

  private async goToNextPage(): Promise<void> {
    try {
      const nextButton = this.page.locator('a[aria-label="Next"]');
      await nextButton.scrollIntoViewIfNeeded();
      await nextButton.click({ force: true });
      await this.page.waitForLoadState('networkidle');
      await this.randomDelay(
        config.scraping.delayPageNavigation.min,
        config.scraping.delayPageNavigation.max
      );
    } catch (error) {
      console.error('Error navigating to next page:', error);
      throw error; // Re-throw to stop pagination
    }
  }
}