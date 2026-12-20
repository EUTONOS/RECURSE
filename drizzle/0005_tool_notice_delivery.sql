CREATE TABLE `tool_notice_delivery` (
	`owner` text NOT NULL,
	`client` text NOT NULL,
	`kind` text NOT NULL,
	`version` integer NOT NULL,
	PRIMARY KEY(`owner`, `client`, `kind`)
);
