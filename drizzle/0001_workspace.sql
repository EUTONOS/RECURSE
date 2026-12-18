CREATE TABLE `workspace_files` (
	`project_id` text NOT NULL,
	`path` text NOT NULL,
	`portable_path` text NOT NULL,
	`revision` integer NOT NULL,
	`bytes` integer NOT NULL,
	`updated` integer NOT NULL,
	`content` text NOT NULL,
	PRIMARY KEY(`project_id`, `path`),
	FOREIGN KEY (`project_id`) REFERENCES `workspace_projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `workspace_projects` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `workspace_owner_name` ON `workspace_projects` (`owner`,`name`);