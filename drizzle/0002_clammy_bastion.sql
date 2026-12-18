ALTER TABLE `workspace_projects` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `workspace_projects` ADD `metadata_updated` integer DEFAULT 0 NOT NULL;