CREATE TABLE `job_analysis` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`detail` text,
	`location` text,
	`salary` text,
	`skills` text,
	`summary` text,
	`created_at` integer,
	`updated_at` integer,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_analysis_job_id_unique` ON `job_analysis` (`job_id`);--> statement-breakpoint
ALTER TABLE `jobs` DROP COLUMN `location`;--> statement-breakpoint
ALTER TABLE `jobs` DROP COLUMN `detail`;