CREATE TABLE `workspace_releases` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`source_revision` integer NOT NULL,
	`bytes` integer NOT NULL,
	`sha256` text NOT NULL,
	`created` integer NOT NULL,
	`published_at` integer,
	`content` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `workspace_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_release_revision` ON `workspace_releases` (`project_id`,`path`,`source_revision`);--> statement-breakpoint
ALTER TABLE `workspace_projects` ADD `active_release` text;