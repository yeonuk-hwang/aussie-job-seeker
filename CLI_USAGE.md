# Job Seeker CLI

## Quick Start

You can run the CLI in several ways:

### Option 1: Using npm scripts (Recommended)

From the project root directory:

```bash
# Show help
bun run cli --help

# Add a search URL
bun run add-url "https://www.seek.com.au/software-engineer-jobs" --title "Software Jobs"

# List all URLs
bun run list-urls

# Toggle URL enabled status
bun run toggle-url 1

# Delete URL(s)
bun run delete-url 2
bun run delete-url 2 3 4  # Delete multiple URLs at once

# Scrape all enabled URLs
bun run scrape-all

# Scrape specific URL by ID
bun run scrape 3

# Verify database
bun run verify
```

### Option 2: Using the shell script

```bash
# Make sure it's executable (already done)
chmod +x job-seeker.sh

# Run commands
./job-seeker.sh list-urls
./job-seeker.sh add-url "https://www.seek.com.au/devops-jobs" --title "DevOps"
./job-seeker.sh scrape
```

### Option 3: Add alias to your shell

Add to your `~/.bashrc` or `~/.zshrc`:

```bash
alias js='bun run /path/to/job-seeking-helper-node/apps/cli/src/index.ts'
```

Then use:
```bash
js list-urls
js add-url "https://www.seek.com.au/software-engineer-jobs" --title "Jobs"
js scrape
```

### Option 4: Install globally (after publishing)

```bash
# After the package is published to npm
bun install -g @aussie-job-seeker/cli

# Then use anywhere
job-seeker list-urls
job-seeker scrape
```

## Available Commands

| Command | Description | Example |
|---------|-------------|---------|
| `add-url <url> [--title <title>]` | Add a new search URL | `bun run add-url "https://seek.com/jobs" --title "My Jobs"` |
| `list-urls` | List all search URLs | `bun run list-urls` |
| `toggle-url <id>` | Enable/disable a URL | `bun run toggle-url 1` |
| `delete-url <id1> [id2] ...` | Delete one or more URLs | `bun run delete-url 2` or `bun run delete-url 2 3 4` |
| `scrape [id]` | Scrape all enabled or specific URL by ID | `bun run scrape` or `bun run scrape 3` |
| `verify` | Check database contents | `bun run verify` |

## Options

| Option | Description | Example |
|--------|-------------|---------|
| `--title, -t <title>` | Set title for URL (with add-url) | `bun run add-url "URL" -t "Title"` |
| `--help, -h` | Show help message | `bun run cli --help` |

## Workflow Example

```bash
# 1. Add some search URLs
bun run add-url "https://www.seek.com.au/software-engineer-jobs/in-All-Adelaide-SA" --title "Adelaide Software Jobs"
bun run add-url "https://www.seek.com.au/devops-engineer-jobs/in-All-Adelaide-SA" -t "Adelaide DevOps Jobs"

# 2. Check what URLs are saved
bun run list-urls

# 3. Scrape all enabled URLs
bun run scrape-all

# 4. Verify results in database
bun run verify

# 5. Delete URLs you no longer need
bun run delete-url 2 3
```
