import { pgTable, text, timestamp, integer, jsonb } from 'drizzle-orm/pg-core';

export const entriesTable = pgTable('member_entries', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  kind: text('kind', { enum: ['look', 'board', 'pin', 'shelf'] }).notNull(),
  visibility: text('visibility', { enum: ['public', 'friends', 'private'] }).notNull().default('private'),
  content: jsonb('content').$type<Record<string, unknown>>().notNull(),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const entryUploadsTable = pgTable('entry_uploads', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  objectPath: text('object_path').notNull().unique(),
  name: text('name').notNull(),
  contentType: text('content_type').notNull(),
  size: integer('size').notNull(),
  state: text('state', { enum: ['pending', 'complete'] }).notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

