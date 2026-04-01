#!/usr/bin/env bun
import { config } from "dotenv";
import { resolve } from "path";
import {
  SearchUrlWorkflow,
  scrape,
  getDatabase,
  SQLiteSearchUrlRepository,
} from "@job-seeker/core";
import Table from "cli-table3";

// Load environment variables
config({ path: resolve(import.meta.dirname, "../.env"), quiet: true });

function createWorkflow() {
  const db = getDatabase();
  const repository = new SQLiteSearchUrlRepository(db);
  return new SearchUrlWorkflow(repository);
}

async function addUrl(url: string, title?: string) {
  const workflow = createWorkflow();
  try {
    const result = await workflow.addSearchUrl({ url, title });
    console.log(`✓ Added search URL:`);
    console.log(`  ID: ${result.id}`);
    console.log(`  URL: ${result.url}`);
    console.log(`  Title: ${result.title || "N/A"}`);
    console.log(`  Platform: ${result.platform}`);
    console.log(`  Enabled: ${result.enabled}`);
  } catch (error) {
    console.error("✗ Failed to add URL:", error);
    process.exit(1);
  }
}

async function listUrls() {
  const workflow = createWorkflow();
  try {
    const urls = await workflow.listSearchUrls();
    if (urls.length === 0) {
      console.log("No search URLs found.");
      return;
    }

    console.log(`\nFound ${urls.length} search URL(s):\n`);
    const table = new Table({
      head: ["ID", "Title", "URL", "Platform", "Enabled"],
      style: { head: ["cyan"], border: ["gray"] },
    });

    for (const u of urls) {
      table.push([u.id, u.title || "N/A", u.url, u.platform, u.enabled ? "✓" : "✗"]);
    }
    console.log(table.toString());
  } catch (error) {
    console.error("✗ Failed to list URLs:", error);
    process.exit(1);
  }
}

async function toggleUrl(idStr: string) {
  const id = parseInt(idStr, 10);
  if (isNaN(id)) {
    console.error("✗ Invalid ID");
    process.exit(1);
  }

  const workflow = createWorkflow();
  try {
    const result = await workflow.toggleSearchUrl(id);
    if (!result) {
      console.error(`✗ URL with ID ${id} not found`);
      process.exit(1);
    }
    console.log(`✓ Toggled URL ${id}: Enabled = ${result.enabled}`);
  } catch (error) {
    console.error("✗ Failed to toggle URL:", error);
    process.exit(1);
  }
}

async function deleteUrl(idStrs: string[]) {
  if (idStrs.length === 0) {
    console.error("✗ Usage: delete-url <id1> [id2] ...");
    process.exit(1);
  }

  const workflow = createWorkflow();
  const ids = idStrs.map((s) => parseInt(s, 10)).filter((n) => !isNaN(n));

  try {
    for (const id of ids) {
      const success = await workflow.deleteSearchUrl(id);
      console.log(success ? `✓ Deleted URL ${id}` : `✗ Failed to delete ${id}`);
    }
  } catch (error) {
    console.error("✗ Failed to delete URL(s):", error);
    process.exit(1);
  }
}

async function scrapeUrls(idStr?: string) {
  const workflow = createWorkflow();

  if (idStr) {
    const id = parseInt(idStr, 10);
    if (isNaN(id)) {
      console.error("✗ Invalid ID");
      process.exit(1);
    }
    const searchUrl = await workflow.getSearchUrlById(id);
    if (!searchUrl) {
      console.error(`✗ URL with ID ${id} not found`);
      process.exit(1);
    }
    await scrape(searchUrl.url, searchUrl.platform as "seek" | "linkedin");
  } else {
    const urls = await workflow.getEnabledSearchUrls();
    if (urls.length === 0) {
      console.log("No enabled URLs found");
      return;
    }
    for (const url of urls) {
      await scrape(url.url, url.platform as "seek" | "linkedin");
    }
  }
}

function showHelp() {
  console.log(`
Job Seeker CLI

Commands:
  add-url <url> [--title <title>]   Add a new search URL
  list-urls                         List all search URLs
  toggle-url <id>                   Toggle URL enabled status
  delete-url <id1> [id2] ...        Delete one or more URLs
  scrape [id]                       Scrape all enabled URLs or specific URL
`);
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === "--help" || command === "-h") {
    showHelp();
    return;
  }

  switch (command) {
    case "add-url":
      if (args.length < 2) {
        console.error("✗ Usage: add-url <url> [--title <title>]");
        process.exit(1);
      }
      const titleIdx = args.indexOf("--title");
      const title = titleIdx > 0 ? args[titleIdx + 1] : undefined;
      await addUrl(args[1]!, title);
      break;

    case "list-urls":
      await listUrls();
      break;

    case "toggle-url":
      if (args.length < 2) {
        console.error("✗ Usage: toggle-url <id>");
        process.exit(1);
      }
      await toggleUrl(args[1]!);
      break;

    case "delete-url":
      await deleteUrl(args.slice(1));
      break;

    case "scrape":
      await scrapeUrls(args[1]);
      break;

    default:
      console.error(`✗ Unknown command: ${command}`);
      showHelp();
      process.exit(1);
  }
}

main().catch((error) => {
  console.error("✗ Unexpected error:", error);
  process.exit(1);
});
