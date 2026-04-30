ALTER TABLE generated_docs ADD COLUMN status text DEFAULT 'generating' NOT NULL;
ALTER TABLE generated_docs ADD COLUMN error_message text;
ALTER TABLE generated_docs ADD COLUMN updated_at integer DEFAULT (unixepoch()) NOT NULL;
