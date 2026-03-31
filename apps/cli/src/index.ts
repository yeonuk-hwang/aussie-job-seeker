import { scrape } from '@job-seeker/core';
import { config } from 'dotenv';
import { resolve } from 'path';

// Load environment variables from .env file in the CLI package
config({ path: resolve(import.meta.dirname, '../.env') });

function getUrlsFromArgs(args: string[]): string[] {
  const urls = args.filter(arg => !arg.startsWith('--'));
  if (urls.length === 0) {
    console.log('Usage: bun run src/index.ts <search-url-1> [search-url-2] ...');
    console.log('Example: bun run src/index.ts "https://www.seek.com.au/software-engineer-jobs/in-All-Australia/remote"');
    process.exit(1);
  }
  return urls;
}

async function main() {
  const urls = getUrlsFromArgs(process.argv.slice(2));
  
  for (const url of urls) {
    console.log(`\n${'='.repeat(80)}`);
    console.log(`Processing: ${url}`);
    console.log('='.repeat(80));
    
    await scrape(url);
  }
  
  console.log('\n✓ Done!');
}

main().catch(console.error);
