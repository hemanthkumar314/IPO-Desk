import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const accounts=sqliteTable('accounts',{userId:text('user_id').primaryKey(),data:text('data').notNull(),updatedAt:text('updated_at').notNull()});
export const market=sqliteTable('market_cache',{key:text('key').primaryKey(),data:text('data').notNull(),fetchedAt:text('fetched_at').notNull()});
export const lookupLimits=sqliteTable('lookup_limits',{key:text('key').primaryKey(),count:integer('count').notNull(),window:integer('window').notNull()});
