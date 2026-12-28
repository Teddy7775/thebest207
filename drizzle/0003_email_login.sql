CREATE TABLE `login_codes` (
	`id` text PRIMARY KEY NOT NULL,
	`who` text NOT NULL,
	`email` text NOT NULL,
	`code` text NOT NULL,
	`tries` integer NOT NULL,
	`known` integer NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL,
	`used_at` text
);
--> statement-breakpoint
CREATE INDEX `login_codes_who` ON `login_codes` (`who`,`created_at`);
--> statement-breakpoint
CREATE TABLE `login_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`remember` integer NOT NULL,
	`created_at` text NOT NULL,
	`expires_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `login_sessions_email` ON `login_sessions` (`email`);
