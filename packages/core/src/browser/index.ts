import { chromium } from "playwright-extra";
import type { BrowserContext } from "playwright-core";
import stealthPlugin from "puppeteer-extra-plugin-stealth";
import envPaths from "env-paths";
import { join } from "path";

chromium.use(stealthPlugin());

const paths = envPaths("job-seeker", { suffix: "" });
const defaultAuthDir = join(paths.data, "auth-session");

// Default browser configuration
const defaultViewport = { width: 1920, height: 1080 };

export async function createBrowserContext(authSessionDir?: string): Promise<BrowserContext> {
  const sessionDir = authSessionDir || process.env.AUTH_SESSION_DIR || defaultAuthDir;
  
  const viewportWidth = process.env.VIEWPORT_WIDTH ? parseInt(process.env.VIEWPORT_WIDTH, 10) : defaultViewport.width;
  const viewportHeight = process.env.VIEWPORT_HEIGHT ? parseInt(process.env.VIEWPORT_HEIGHT, 10) : defaultViewport.height;
  
  return chromium.launchPersistentContext(sessionDir, {
    headless: false,
    viewport: { width: viewportWidth, height: viewportHeight },
  });
}

