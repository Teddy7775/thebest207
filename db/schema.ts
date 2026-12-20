import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const communities = sqliteTable('communities', {
 id: text('id').primaryKey(), owner: text('owner').notNull(), state: text('state').notNull(),
 version: integer('version').notNull().default(0), updatedAt: text('updated_at').notNull(),
});
export const archives = sqliteTable('archives', {
 id: text('id').primaryKey(), cycle: text('cycle').notNull(), content: text('content').notNull(), createdAt: text('created_at').notNull(),
});

export const ledgerEntries = sqliteTable('ledger_entries', {
 id:text('id').primaryKey(), cycle:text('cycle').notNull(), session:text('session'),
 member:text('member'), kind:text('kind').notNull(), account:text('account').notNull(),
 cents:integer('cents').notNull(), day:text('day').notNull(), revision:integer('revision').notNull(),
 source:text('source'), data:text('data').notNull()
});
