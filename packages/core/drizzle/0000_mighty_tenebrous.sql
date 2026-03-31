CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`posting_id` text NOT NULL,
	`company_name` text,
	`position` text NOT NULL,
	`url` text NOT NULL,
	`location` text,
	`detail` text,
	`search_url` text NOT NULL,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jobs_posting_id_unique` ON `jobs` (`posting_id`);--> statement-breakpoint
CREATE TABLE `scraping_progress` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`search_url` text NOT NULL,
	`last_processed_posting_id` text,
	`completed_count` integer DEFAULT 0,
	`total_count` integer,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scraping_progress_search_url_unique` ON `scraping_progress` (`search_url`);