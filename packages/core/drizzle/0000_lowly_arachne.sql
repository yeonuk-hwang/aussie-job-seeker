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
CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`posting_id` text NOT NULL,
	`platform` text NOT NULL,
	`company_name` text,
	`position` text NOT NULL,
	`url` text NOT NULL,
	`raw_detail` text,
	`company_summary` text,
	`position_summary` text,
	`requirements_summary` text,
	`tech_stack` text,
	`location_suburb` text,
	`location_city` text,
	`work_type` text,
	`work_model` text,
	`posted_at` text,
	`is_filtered` integer DEFAULT false,
	`filter_category` text,
	`filter_explanation` text,
	`analyzed_at` integer,
	`created_at` integer,
	`updated_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `platform_posting_idx` ON `jobs` (`platform`,`posting_id`);--> statement-breakpoint
CREATE TABLE `scraping_progress` (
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
CREATE UNIQUE INDEX `scraping_progress_search_url_id_unique` ON `scraping_progress` (`search_url_id`);--> statement-breakpoint
CREATE TABLE `search_urls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`url` text NOT NULL,
	`title` text,
	`platform` text NOT NULL,
	`enabled` integer DEFAULT true,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `search_urls_url_unique` ON `search_urls` (`url`);