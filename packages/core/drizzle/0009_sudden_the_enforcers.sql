CREATE TABLE `job_tech_stacks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`tech_stack_id` integer NOT NULL,
	`created_at` integer,
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tech_stack_id`) REFERENCES `tech_stacks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_tech_idx` ON `job_tech_stacks` (`job_id`,`tech_stack_id`);--> statement-breakpoint
CREATE TABLE `tech_stacks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`canonical_name` text NOT NULL,
	`normalized_name` text NOT NULL,
	`category` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tech_stacks_normalized_name_unique` ON `tech_stacks` (`normalized_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `tech_stacks_normalized_idx` ON `tech_stacks` (`normalized_name`);