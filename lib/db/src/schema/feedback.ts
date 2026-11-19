import { pgTable, text, integer, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

export const feedbackTable = pgTable('feedback', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  requestId: text('request_id').notNull(),
  kind: text('kind').notNull(),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  pagePath: text('page_path').notNull().default(''),
  status: text('status').notNull().default('open'),
  reply: text('reply').notNull().default(''),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: text('updated_by'),
}, t => [
  uniqueIndex('feedback_request_unique').on(t.userId, t.requestId),
  index('feedback_owner_idx').on(t.userId, t.createdAt),
  index('feedback_queue_idx').on(t.status, t.createdAt),
]);

export const insertFeedbackSchema = createInsertSchema(feedbackTable).omit({ createdAt: true, updatedAt: true });
export type InsertFeedback = z.infer<typeof insertFeedbackSchema>;
