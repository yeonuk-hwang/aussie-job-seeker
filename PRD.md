# Job Seeker TUI/CLI Specification

## Overview
A unified terminal-based interface for managing job search and applications.

## Core Features

### 1. Job Data Model
```typescript
interface Job {
  id: number;
  posting_id: string;
  platform: "seek" | "linkedin";
  company_name: string;
  position: string;
  url: string;
  
  // LLM Analysis Fields
  company_summary: string;
  position_summary: string;
  requirements_summary: string;
  tech_stack: string[];
  location_city: string;
  location_suburb: string;
  work_type: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "CASUAL";
  work_model: "ON_SITE" | "HYBRID" | "FULLY_REMOTE";
  posted_at: string; // YYYY-MM-DD
  
  // Filtering
  is_filtered: boolean;
  filter_category: FilterCategory;
  filter_explanation: string;
  
  // Application Tracking
  applied_at: Date | null;
  
  // Metadata
  raw_detail: string;
  analyzed_at: Date;
  created_at: Date;
  updated_at: Date;
}

type FilterCategory = 
  | "CITIZENSHIP_OR_PR"
  | "REQUIRES_WORKING_RIGHTS"
  | "SECURITY_CLEARANCE"
  | "LOCATION_MODEL"
  | "NON_SOFTWARE_ENGINEERING";
```

### 2. Query System

#### Saved Queries (JSON-based)
Location: `packages/core/data/queries.json`

Default queries:
- `recent`: Recent unfiltered, unapplied jobs
- `remote`: Remote work model only
- `newest`: Newly posted jobs
- `applied`: Previously applied jobs

#### Company Exclusions
Location: `packages/core/data/excluded-companies.json`
- Automatically applied to all saved queries
- Adds: `AND company_name NOT IN (...)`

#### Direct SQL
Users can input full SQL queries:
```bash
bun run cli list -s "SELECT * FROM jobs WHERE ..."
```

### 3. Job List Display Format

```
[✓] seek     │ Company Name         │ Software Engineer                 │ Sydney         │ Full Time  │ Remote         │ Apr 8
[ ] linkedin │ Another Corp         │ Senior Developer                  │ Melbourne      │ Contract   │ Hybrid         │ Apr 7
```

Legend:
- `[✓]` - Applied
- `[ ]` - Not applied

Columns:
1. Applied status marker
2. Platform (seek/linkedin)
3. Company name (truncated)
4. Position (truncated)
5. City
6. Work type
7. Work model
8. Posted date

### 4. Preview Pane Content

```
[✓ APPLIED on 2024-04-08] Software Engineer

Company: Company Name
Platform: seek
Location: Sydney (CBD)
Work Type: Full Time
Work Model: Remote
Posted: 2024-04-08

Company Summary:
A leading tech company...

Position Summary:
Looking for a skilled engineer...

Requirements:
5+ years experience...

Tech Stack:
React, Node.js, TypeScript

URL: https://seek.com.au/job/123
```

### 5. Keyboard Shortcuts (TUI)

#### Navigation
- `j` / `↓` - Move down
- `k` / `↑` - Move up
- `Ctrl+d` - Page down
- `Ctrl+u` - Page up
- `g` - Go to top
- `G` - Go to bottom

#### View
- `p` - Toggle preview pane
- `h` - Toggle help

#### Search
- `/` - Open search/filter
- Type to fuzzy filter
- `Esc` - Clear search

#### Actions
- `Enter` - Open job URL in browser
- `Ctrl+o` - Open job URL (alternative)
- `a` - Mark as applied (with confirmation/feedback)
- `u` - Unmark as applied
- `y` - Copy job description to clipboard
- `d` - Copy job detail/raw description
- `n` - Copy job posting URL
- `q` - Quit

#### Real-time Updates
- Applied status should update immediately in the list view
- List should refresh after marking applied/unapplied

### 6. CLI Commands

#### Basic Commands
```bash
# List jobs with fzf interface
bun run cli list
bun run cli list -q remote        # Use saved query
bun run cli list -s "SQL query"   # Direct SQL

# Manage saved queries
bun run cli queries               # List all saved queries
bun run cli queries --edit        # Edit queries.json

# Job actions
bun run cli apply <id>            # Mark job as applied
bun run cli unapply <id>          # Unmark job
bun run cli copy-desc <id>        # Copy description to clipboard
bun run cli open <id>             # Open URL in browser

# Scraping
bun run cli scrape                # Scrape all enabled URLs
bun run cli scrape <id>           # Scrape specific URL
bun run cli scrape 25 26          # Scrape multiple URLs

# URL Management
bun run cli add-url <url> --title "Title"
bun run cli list-urls
bun run cli toggle-url <id>
bun run cli delete-url <id>
```

### 7. Filter Categories (LLM-based)

1. **CITIZENSHIP_OR_PR** - Requires Australian citizenship or PR
2. **REQUIRES_WORKING_RIGHTS** - Explicitly requires existing working rights (not just asking in screening questions)
3. **SECURITY_CLEARANCE** - Requires security clearance (NV1, NV2, etc.)
4. **LOCATION_MODEL** - Non-Adelaide location that's not fully remote
5. **NON_SOFTWARE_ENGINEERING** - Not IT/software related (mining, civil engineering, trades, etc.)

### 8. TUI Architecture

#### Tech Stack
- **Framework**: React TUI (ink or similar) OR custom with fzf
- **Database**: bun:sqlite with Drizzle ORM
- **State Management**: React hooks/context
- **Process**: Single persistent process (not spawning fzf externally)

#### Components
1. **JobList** - Scrollable list with virtual scrolling
2. **PreviewPane** - Job detail view (markdown/plain text)
3. **SearchBar** - Fuzzy search input
4. **StatusBar** - Current status and shortcuts hint
5. **HelpModal** - Keyboard shortcuts reference

#### State Management
```typescript
interface AppState {
  jobs: Job[];
  filteredJobs: Job[];
  selectedIndex: number;
  scrollOffset: number;
  viewMode: "list" | "preview";
  searchQuery: string;
  showHelp: boolean;
  loading: boolean;
}
```

### 9. Data Flow

1. **Startup**
   - Load configuration
   - Connect to database
   - Load saved queries
   - Load company exclusions

2. **Query Execution**
   - User selects query or inputs SQL
   - Apply company exclusions automatically
   - Execute SQL against database
   - Return jobs list

3. **Filtering (in TUI)**
   - User types in search box
   - Fuzzy match against job fields
   - Real-time update of filtered list
   - Preserve selection when possible

4. **Actions**
   - Apply/Unapply: Update database immediately
   - Refresh list to show updated status
   - Show notification/toast
   - Copy to clipboard: Use platform-specific command

### 10. Requirements

#### Functional
- [ ] Display job list with applied status
- [ ] Fuzzy search/filter in real-time
- [ ] Preview pane with job details
- [ ] Mark jobs as applied/unapplied
- [ ] Copy job description to clipboard
- [ ] Open job URL in browser
- [ ] Support saved SQL queries
- [ ] Support direct SQL input
- [ ] Company exclusion list
- [ ] Keyboard-driven interface
- [ ] Immediate feedback on actions

#### Non-functional
- [ ] Fast startup (< 1 second)
- [ ] Smooth scrolling (60fps)
- [ ] Responsive search (< 100ms for 1000 jobs)
- [ ] Persistent database connection
- [ ] Cross-platform (macOS, Linux)

### 11. File Structure

```
packages/core/
  data/
    queries.json              # Saved SQL queries
    excluded-companies.json   # Company exclusion list
  src/
    schema/
      index.ts                # Database schema
    services/
      query.service.ts        # Query management
      job.service.ts          # Job CRUD operations
      scraper.service.ts      # Scraping logic
    llm/
      schemas.ts              # LLM output schemas
      prompts.ts              # System prompts
      analyzer.ts             # LLM analysis

apps/cli/
  src/
    commands/
      index.ts                # CLI command implementations
    lib/
      job-format.ts           # Job formatting utilities
    index.ts                  # CLI entry point

apps/tui/
  src/
    components/               # TUI components
    hooks/                    # React hooks
    index.tsx                 # TUI entry point
```

### 12. Future Enhancements

- [ ] Notes field for jobs (personal notes)
- [ ] Tags/categories for jobs
- [ ] Export to CSV/JSON
- [ ] Integration with job application tracking
- [ ] Automated follow-up reminders
- [ ] Cover letter generation
- [ ] Interview scheduling
