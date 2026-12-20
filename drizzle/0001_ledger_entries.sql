CREATE TABLE `ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`cycle` text NOT NULL,
	`session` text,
	`member` text,
	`kind` text NOT NULL,
	`account` text NOT NULL,
	`cents` integer NOT NULL,
	`day` text NOT NULL,
	`revision` integer NOT NULL,
	`source` text,
	`data` text NOT NULL
);
