CREATE TABLE `application_statuses` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`display_name` text NOT NULL,
	`color` text,
	`created_at` integer
);
--> statement-breakpoint
CREATE UNIQUE INDEX `application_statuses_name_unique` ON `application_statuses` (`name`);
--> statement-breakpoint
INSERT INTO `application_statuses` (`name`, `display_name`, `created_at`) VALUES
	('APPLIED', 'Applied', strftime('%s','now') * 1000),
	('PHONE_SCREEN', 'Phone Screen', strftime('%s','now') * 1000),
	('INTERVIEW_SCHEDULED', 'Interview Scheduled', strftime('%s','now') * 1000),
	('INTERVIEW_DONE', 'Interview Done', strftime('%s','now') * 1000),
	('OFFER', 'Offer', strftime('%s','now') * 1000),
	('REJECTED', 'Rejected', strftime('%s','now') * 1000),
	('WITHDRAWN', 'Withdrawn', strftime('%s','now') * 1000),
	('GHOSTED', 'Ghosted', strftime('%s','now') * 1000);