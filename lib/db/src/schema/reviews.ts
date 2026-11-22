import { pgTable, text, doublePrecision, jsonb, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

export const reviewsTable = pgTable('reviews', {
  id: text('id').primaryKey(),
  authorId: text('author_id').notNull(),
  authorName: text('author_name').notNull(),
  authorAvatar: text('author_avatar').notNull().default(''),
  productId: text('product_id').notNull(),
  rating: doublePrecision('rating').notNull(),
  shade: text('shade').notNull().default(''),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  text: text('text').notNull().default(''),
  status: text('status').notNull().default('visible'),
  visibility: text('visibility', { enum: ['public', 'friends', 'private'] }).notNull().default('public'),
  moderationNote: text('moderation_note').notNull().default(''),
  moderatedBy: text('moderated_by'),
  moderatedAt: timestamp('moderated_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  uniqueIndex('reviews_author_product_idx').on(table.authorId, table.productId),
  index('reviews_product_status_created_idx').on(table.productId, table.status, table.createdAt),
  index('reviews_author_status_created_idx').on(table.authorId, table.status, table.createdAt),
]);

export const reviewReportsTable = pgTable('review_reports', {
  id: text('id').primaryKey(),
  reviewId: text('review_id').notNull(),
  reporterId: text('reporter_id').notNull(),
  details: text('details').notNull().default(''),
  evidence: jsonb('evidence').$type<Record<string, unknown>>().notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  reviewerId: text('reviewer_id'),
  resolutionNote: text('resolution_note').notNull().default(''),
}, table => [
  index('review_reports_status_created_idx').on(table.status, table.createdAt),
  index('review_reports_review_created_idx').on(table.reviewId, table.createdAt),
]);

export const insertReviewSchema = createInsertSchema(reviewsTable).omit({ createdAt: true, updatedAt: true });
export type InsertReview = z.infer<typeof insertReviewSchema>;
export type ReviewRow = typeof reviewsTable.$inferSelect;
export const insertReviewReportSchema = createInsertSchema(reviewReportsTable).omit({ createdAt: true });
export type InsertReviewReport = z.infer<typeof insertReviewReportSchema>;
export type ReviewReportRow = typeof reviewReportsTable.$inferSelect;
