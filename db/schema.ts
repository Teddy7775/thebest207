import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const communities = sqliteTable('communities', {
 id: text('id').primaryKey(), owner: text('owner').notNull(), state: text('state').notNull(),
 version: integer('version').notNull().default(0), updatedAt: text('updated_at').notNull(),
});
export const archives = sqliteTable('archives', {
 id: text('id').primaryKey(), cycle: text('cycle').notNull(), content: text('content').notNull(), createdAt: text('created_at').notNull(),
});
