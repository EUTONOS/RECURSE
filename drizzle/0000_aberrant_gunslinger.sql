CREATE TABLE `reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`profile` text NOT NULL,
	`kind` text NOT NULL,
	`step` integer NOT NULL,
	`state` text NOT NULL,
	`token` text NOT NULL,
	`prev` text NOT NULL,
	`fingerprint` text NOT NULL,
	`signal` text NOT NULL,
	`started` integer NOT NULL,
	`updated` integer NOT NULL,
	`checkpoints` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `owner_updated` ON `reviews` (`owner`,`updated`);