CREATE TABLE `draws` (
	`id` text PRIMARY KEY NOT NULL,
	`cycle` text NOT NULL,
	`status` text NOT NULL,
	`rehearsal` integer NOT NULL,
	`active` integer,
	`secret` text NOT NULL,
	`data` text NOT NULL,
	`proof` text,
	`reveal_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `draws_active` ON `draws` (`active`);
--> statement-breakpoint
CREATE TABLE `draw_contributions` (
	`draw` text NOT NULL,
	`member` text NOT NULL,
	`value` text NOT NULL,
	`author` text NOT NULL,
	`at` text NOT NULL,
	PRIMARY KEY(`draw`, `member`)
);
