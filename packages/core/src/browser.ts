import { chromium } from 'playwright-extra';
import type { BrowserContext, Page } from 'playwright-core';
import stealthPlugin from 'puppeteer-extra-plugin-stealth';
import path from 'path';

chromium.use(stealthPlugin());

const AUTH_SESSION_DIR = path.resolve(process.cwd(), '../../.auth-session');

export async function createBrowserContext(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(AUTH_SESSION_DIR, {
    headless: false,
    viewport: null,
    args: ['--start-maximized'],
  });
}

export async function checkSeekLoginStatus(page: Page): Promise<{ isLoggedIn: boolean; username?: string | undefined }> {
  const accountNameEl = page.locator('[data-automation="account name"]').first();
  const signInEl = page.locator('[data-automation="sign-in-register"]');
  
  const hasAccountName = await accountNameEl.count();
  const hasSignIn = await signInEl.count();
  
  if (hasAccountName > 0) {
    const accountName = await accountNameEl.textContent();
    return { isLoggedIn: true, username: accountName?.trim() ?? undefined };
  }
  
  if (hasSignIn > 0) {
    return { isLoggedIn: false };
  }
  
  return { isLoggedIn: false };
}