import { pgTable, text, jsonb, timestamp, index } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

// Identity is deliberately separate from all public catalog data and responses.
export const productReportsTable = pgTable('product_reports', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  reporterId: text('reporter_id').notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  reviewerId: text('reviewer_id'),
  resolutionNote: text('resolution_note').notNull().default(''),
  before: jsonb('before').$type<Record<string, unknown>>(),
  after: jsonb('after').$type<Record<string, unknown>>(),
}, table => [index('product_reports_status_created_idx').on(table.status, table.createdAt)]);

// Sparse corrections to bundled products. Their original IDs and other fields remain intact.
export const productMetadataOverridesTable = pgTable('product_metadata_overrides', {
  id: text('id').primaryKey(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull(),
  excludedLinks: jsonb('excluded_links').$type<string[]>().notNull().default([]),
});

export const insertProductReportSchema = createInsertSchema(productReportsTable).omit({ createdAt: true });
export type InsertProductReport = z.infer<typeof insertProductReportSchema>;
export type ProductReportRow = typeof productReportsTable.$inferSelect;
export const insertProductMetadataOverrideSchema = createInsertSchema(productMetadataOverridesTable);
export type InsertProductMetadataOverride = z.infer<typeof insertProductMetadataOverrideSchema>;
