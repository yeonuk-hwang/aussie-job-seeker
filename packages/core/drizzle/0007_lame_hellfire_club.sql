CREATE TABLE `generated_docs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`job_id` integer NOT NULL,
	`output_dir` text NOT NULL,
	`cv_pdf_path` text,
	`cv_yaml_path` text,
	`cover_letter_pdf_path` text,
	`cover_letter_typ_path` text,
	`generated_at` integer,
	`created_at` integer
);
