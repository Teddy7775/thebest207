import { sqliteTable, text, integer, primaryKey, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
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

// One live draw at a time: `active` is 1 or null. Contributions have their own
// table so that every phone can write at once without a version conflict.
export const draws = sqliteTable('draws', {
 id:text('id').primaryKey(), cycle:text('cycle').notNull(), status:text('status').notNull(),
 rehearsal:integer('rehearsal').notNull(), active:integer('active'), secret:text('secret').notNull(),
 data:text('data').notNull(), proof:text('proof'), revealAt:text('reveal_at'), createdAt:text('created_at').notNull()
},t=>[uniqueIndex('draws_active').on(t.active)]);
export const drawContributions = sqliteTable('draw_contributions', {
 draw:text('draw').notNull(), member:text('member').notNull(), value:text('value').notNull(),
 author:text('author').notNull(), at:text('at').notNull()
},t=>[primaryKey({columns:[t.draw,t.member]})]);

// Codes and session tokens are stored as SHA-256 digests only.
export const loginCodes = sqliteTable('login_codes', {
 id:text('id').primaryKey(), who:text('who').notNull(), email:text('email').notNull(), code:text('code').notNull(),
 tries:integer('tries').notNull(), known:integer('known').notNull(), createdAt:text('created_at').notNull(),
 expiresAt:text('expires_at').notNull(), usedAt:text('used_at')
},t=>[index('login_codes_who').on(t.who,t.createdAt)]);
export const loginSessions = sqliteTable('login_sessions', {
 id:text('id').primaryKey(), email:text('email').notNull(), remember:integer('remember').notNull(),
 createdAt:text('created_at').notNull(), expiresAt:text('expires_at').notNull()
},t=>[index('login_sessions_email').on(t.email)]);
