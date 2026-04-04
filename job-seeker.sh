#!/bin/bash
# Job Seeker CLI wrapper script
# Usage: ./job-seeker.sh <command> [args]
# Or add to your PATH and use: job-seeker <command> [args]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bun run "$SCRIPT_DIR/apps/cli/src/index.ts" "$@"
