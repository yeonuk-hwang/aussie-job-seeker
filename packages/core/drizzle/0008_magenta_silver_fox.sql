ALTER TABLE `generated_docs` ADD `status` text DEFAULT 'generating' NOT NULL;--> statement-breakpoint
ALTER TABLE `generated_docs` ADD `error_message` text;--> statement-breakpoint
ALTER TABLE `generated_docs` ADD `updated_at` integer;--> statement-breakpoint
ALTER TABLE `generated_docs` DROP COLUMN `created_at`;