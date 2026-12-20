CREATE TABLE `release_feed_cache` (
	`slot` integer PRIMARY KEY NOT NULL,
	`attempt` integer NOT NULL,
	`last_good` integer,
	`head` text,
	`plugin` integer,
	`instructions` integer,
	`state` text NOT NULL
);
