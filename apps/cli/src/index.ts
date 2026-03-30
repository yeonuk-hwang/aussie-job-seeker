import { createBrowserContext, checkSeekLoginStatus } from '@job-seeker/core';

async function main() {
  console.log('Checking Seek.com.au login status...\n');
  
  const context = await createBrowserContext();
  const pages = context.pages();
  const page = pages.length > 0 ? pages[0] : await context.newPage();
  
  if (!page) {
    throw new Error('Failed to get page');
  }
  
  await page.goto('https://www.seek.com.au/');
  await page.waitForLoadState('networkidle');
  
  const status = await checkSeekLoginStatus(page);
  
  if (status.isLoggedIn) {
    console.log(`✓ Logged in${status.username ? ` as: ${status.username}` : ''}`);
  } else {
    console.log('✗ Not logged in');
  }
  
  await context.close();
}

main().catch(console.error);