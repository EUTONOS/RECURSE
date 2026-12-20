CREATE TABLE `review_notice_delivery` (
	`owner` text NOT NULL,
	`run` text NOT NULL,
	`kind` text NOT NULL,
	`version` integer NOT NULL,
	`receipt` text NOT NULL,
	PRIMARY KEY(`owner`, `run`, `kind`, `version`),
	FOREIGN KEY (`run`) REFERENCES `reviews`(`id`) ON UPDATE no action ON DELETE cascade
);
