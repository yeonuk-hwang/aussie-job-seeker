-- Create jobs table with LLM analysis fields
CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    posting_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    company_name TEXT,
    position TEXT NOT NULL,
    url TEXT NOT NULL,
    raw_detail TEXT,
    company_summary TEXT,
    position_summary TEXT,
    requirements_summary TEXT,
    tech_stack TEXT,
    location_suburb TEXT,
    location_city TEXT,
    work_type TEXT,
    work_model TEXT,
    is_filtered INTEGER DEFAULT 0,
    filter_category TEXT,
    filter_explanation TEXT,
    analyzed_at INTEGER,
    created_at INTEGER DEFAULT (unixepoch()),
    updated_at INTEGER DEFAULT (unixepoch())
);

-- Create unique index on platform + posting_id
CREATE UNIQUE INDEX IF NOT EXISTS platform_posting_idx ON jobs(platform, posting_id);

-- Create search_urls table
CREATE TABLE IF NOT EXISTS search_urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL UNIQUE,
    title TEXT,
    platform TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    created_at INTEGER DEFAULT (unixepoch())
);

-- Create job_search_urls junction table
CREATE TABLE IF NOT EXISTS job_search_urls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id INTEGER NOT NULL REFERENCES jobs(id),
    search_url_id INTEGER NOT NULL REFERENCES search_urls(id),
    created_at INTEGER DEFAULT (unixepoch())
);

-- Create unique index on job_id + search_url_id
CREATE UNIQUE INDEX IF NOT EXISTS job_search_url_idx ON job_search_urls(job_id, search_url_id);

-- Create scraping_progress table
CREATE TABLE IF NOT EXISTS scraping_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    search_url_id INTEGER NOT NULL UNIQUE REFERENCES search_urls(id),
    last_processed_posting_id TEXT,
    completed_count INTEGER DEFAULT 0,
    total_count INTEGER,
    created_at INTEGER DEFAULT (unixepoch()),
    updated_at INTEGER DEFAULT (unixepoch())
);
