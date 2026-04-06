#!/usr/bin/env bun
import meow from "meow";
import { loadConfig } from "@job-seeker/config";
import { createCore, LogLevel } from "@job-seeker/core";
import {
  addUrl,
  listUrls,
  toggleUrl,
  deleteUrl,
  scrape,
  listJobs,
} from "./commands/index.js";

const helpText = `
  Usage
    $ job-seeker <command> [options]

  Commands
    add-url <url>      Add a new search URL
    list-urls          List all search URLs
    toggle-url <id>    Toggle URL enabled status
    delete-url <ids>   Delete one or more URLs
    scrape [id]        Scrape all enabled URLs or specific URL
    list-jobs          List all jobs

  Options
    --title, -t        Title for the search URL (add-url only)
    --verbose, -v      Enable verbose logging (DEBUG level)
    --help, -h         Show help
    --version          Show version

  Examples
    $ job-seeker add-url https://seek.com.au/jobs --title "Software Jobs"
    $ job-seeker list-urls
    $ job-seeker toggle-url 1
    $ job-seeker delete-url 1 2 3
    $ job-seeker scrape --verbose
    $ job-seeker scrape 1
    $ job-seeker list-jobs
`;

const cli = meow(helpText, {
  importMeta: import.meta,
  flags: {
    title: {
      type: "string",
      shortFlag: "t",
    },
    verbose: {
      type: "boolean",
      shortFlag: "v",
    },
    help: {
      type: "boolean",
      shortFlag: "h",
    },
  },
});

async function main() {
  const [command, ...args] = cli.input;

  if (!command || cli.flags.help) {
    cli.showHelp();
    return;
  }

  // Load configuration and create core
  const appConfig = loadConfig();
  const logLevel = cli.flags.verbose ? LogLevel.DEBUG : LogLevel.INFO;
  const core = createCore({
    databasePath: appConfig.database.path,
    logLevel,
  });

  switch (command) {
    case "add-url": {
      const url = args[0];
      if (!url) {
        console.error("✗ URL is required");
        console.error("Usage: job-seeker add-url <url> [--title <title>]");
        process.exit(1);
      }
      await addUrl(core, { url, title: cli.flags.title });
      break;
    }

    case "list-urls":
      await listUrls(core);
      break;

    case "toggle-url": {
      const id = parseInt(args[0] || "", 10);
      if (isNaN(id)) {
        console.error("✗ Valid ID is required");
        console.error("Usage: job-seeker toggle-url <id>");
        process.exit(1);
      }
      await toggleUrl(core, id);
      break;
    }

    case "delete-url": {
      const ids = args.map((arg) => parseInt(arg, 10)).filter((n) => !isNaN(n));
      await deleteUrl(core, ids);
      break;
    }

    case "scrape": {
      const ids = args.map((arg) => parseInt(arg, 10)).filter((n) => !isNaN(n));
      if (args.length > 0 && ids.length === 0) {
        console.error("✗ Invalid ID(s)");
        process.exit(1);
      }
      if (ids.length === 1) {
        await scrape(core, ids[0]);
      } else if (ids.length > 1) {
        await scrape(core, undefined, ids);
      } else {
        await scrape(core);
      }
      break;
    }

    case "list-jobs":
      await listJobs(core);
      break;

    default:
      console.error(`✗ Unknown command: ${command}`);
      cli.showHelp();
      process.exit(1);
  }
}

main().catch((error) => {
  console.error("✗ Unexpected error:", error);
  process.exit(1);
});
