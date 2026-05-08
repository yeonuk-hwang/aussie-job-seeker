#!/usr/bin/env bun
import meow from "meow";
import { loadConfig } from "@aussie-job-seeker/config";
import { createCore, LogLevel } from "@aussie-job-seeker/core";
import {
  addUrl,
  listUrls,
  toggleUrl,
  deleteUrl,
  scrape,
  listJobs,
  applyJob,
  unapplyJob,
  copyJobDescription,
  generateCv,
  generateFromFile,
} from "./commands/index.js";

const helpText = `
  Usage
    $ job-seeker <command> [options]

  Commands
    add-url <url>              Add a new search URL
    list-urls                  List all search URLs
    toggle-url <id>            Toggle URL enabled status
    delete-url <ids>           Delete one or more URLs
    scrape [id]                Scrape all enabled URLs or specific URL
    list-jobs                  List all jobs (simple table)
    generate <id>              Generate CV and Cover Letter for a job by ID
    generate-from-file <file>  Generate CV and Cover Letter from a raw detail file

  Other Options
    --title, -t        Title for the search URL or output folder (add-url, generate-from-file)
    --max-pages, -p    Max pages to scrape per URL (default: 5, max: 5)
    --verbose, -v      Enable verbose logging (DEBUG level)
    --help, -h         Show help
    --version          Show version

  Examples
    $ job-seeker add-url https://seek.com.au/jobs --title "Software Jobs"
    $ job-seeker generate 42
    $ job-seeker list-jobs                # simple table output
    $ job-seeker scrape --verbose
    $ job-seeker scrape 1
    $ job-seeker scrape --max-pages 3
    $ job-seeker generate-from-file ./job-detail.txt --title "Google SWE"
`;

const cli = meow(helpText, {
  importMeta: import.meta,
  flags: {
    title: {
      type: "string",
      shortFlag: "t",
    },
    maxPages: {
      type: "number",
      shortFlag: "p",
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
    cv: appConfig.cv,
    geminiApiKey: appConfig.geminiApiKey,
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
      const maxPages = cli.flags.maxPages;
      if (ids.length === 1) {
        await scrape(core, ids[0], undefined, maxPages);
      } else if (ids.length > 1) {
        await scrape(core, undefined, ids, maxPages);
      } else {
        await scrape(core, undefined, undefined, maxPages);
      }
      break;
    }

    case "list-jobs":
      await listJobs(core);
      break;

    case "apply": {
      const id = parseInt(args[0] || "", 10);
      if (isNaN(id)) {
        console.error("✗ Valid ID is required");
        console.error("Usage: job-seeker apply <id>");
        process.exit(1);
      }
      await applyJob(core, id);
      await core.close();
      break;
    }

    case "unapply": {
      const id = parseInt(args[0] || "", 10);
      if (isNaN(id)) {
        console.error("✗ Valid ID is required");
        console.error("Usage: job-seeker unapply <id>");
        process.exit(1);
      }
      await unapplyJob(core, id);
      await core.close();
      break;
    }

    case "copy-desc": {
      const id = parseInt(args[0] || "", 10);
      if (isNaN(id)) {
        console.error("✗ Valid ID is required");
        console.error("Usage: job-seeker copy-desc <id>");
        process.exit(1);
      }
      await copyJobDescription(core, id);
      await core.close();
      break;
    }

    case "generate": {
      const id = parseInt(args[0] || "", 10);
      if (isNaN(id)) {
        console.error("✗ Valid ID is required");
        console.error("Usage: job-seeker generate <id>");
        process.exit(1);
      }
      await generateCv(core, id);
      await core.close();
      break;
    }

    case "generate-from-file": {
      const filePath = args[0];
      if (!filePath) {
        console.error("✗ File path is required");
        console.error("Usage: job-seeker generate-from-file <file> --title <title>");
        process.exit(1);
      }
      const title = cli.flags.title;
      if (!title) {
        console.error("✗ Title is required");
        console.error("Usage: job-seeker generate-from-file <file> --title <title>");
        process.exit(1);
      }
      await generateFromFile(core, filePath, title);
      await core.close();
      break;
    }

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
