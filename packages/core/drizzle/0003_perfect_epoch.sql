CREATE TABLE `excluded_companies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`company_name` text NOT NULL,
	`excluded_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `excluded_companies_company_name_unique` ON `excluded_companies` (`company_name`);