import { chromium } from "playwright-extra";
import type { BrowserContext } from "playwright-core";
import stealthPlugin from "puppeteer-extra-plugin-stealth";
import { config } from "../config";

chromium.use(stealthPlugin());

export async function createBrowserContext(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(config.browser.authSessionDir, {
    headless: false,
    viewport: config.browser.viewport,
  });
}

