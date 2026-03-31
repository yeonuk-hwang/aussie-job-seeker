CREATE TABLE `job_search_urls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`search_url_id` integer NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`search_url_id`) REFERENCES `search_urls`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_search_url_idx` ON `job_search_urls` (`job_id`,`search_url_id`);--> statement-breakpoint
CREATE TABLE `search_urls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`url` text NOT NULL,
	`title` text,
	`platform` text NOT NULL,
	`enabled` integer DEFAULT true,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `search_urls_url_unique` ON `search_urls` (`url`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_scraping_progress` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`search_url_id` integer NOT NULL,
	`last_processed_posting_id` text,
	`completed_count` integer DEFAULT 0,
	`total_count` integer,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`search_url_id`) REFERENCES `search_urls`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_scraping_progress`("id", "search_url_id", "last_processed_posting_id", "completed_count", "total_count", "created_at", "updated_at") SELECT "id", "search_url_id", "last_processed_posting_id", "completed_count", "total_count", "created_at", "updated_at" FROM `scraping_progress`;--> statement-breakpoint
DROP TABLE `scraping_progress`;--> statement-breakpoint
ALTER TABLE `__new_scraping_progress` RENAME TO `scraping_progress`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `scraping_progress_search_url_id_unique` ON `scraping_progress` (`search_url_id`);--> statement-breakpoint
DROP INDEX `jobs_posting_id_unique`;--> statement-breakpoint
ALTER TABLE `jobs` ADD `platform` text NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `platform_posting_idx` ON `jobs` (`platform`,`posting_id`);--> statement-breakpoint
ALTER TABLE `jobs` DROP COLUMN `search_url`;