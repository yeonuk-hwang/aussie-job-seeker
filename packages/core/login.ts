import { createBrowserContext } from "./src/browser";

async function login() {
  console.log("Opening browser for login...");

  const context = await createBrowserContext();
  const pages = context.pages();
  const page = pages.length > 0 ? pages[0]! : await context.newPage();

  console.log("Please login manually in the browser window.");
  console.log("Press Ctrl+C when done.\n");

  await page.goto("https://www.seek.com.au/", {
    waitUntil: "domcontentloaded",
  });

  // Wait indefinitely for user to login
  await new Promise(() => {});
}

login().catch(console.error);
