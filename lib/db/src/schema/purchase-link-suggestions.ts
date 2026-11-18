import { sql } from 'drizzle-orm';
import { pgTable, text, timestamp, index, uniqueIndex } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

export const purchaseLinkSuggestionsTable = pgTable('purchase_link_suggestions', {
  id: text('id').primaryKey(),
  productId: text('product_id').notNull(),
  submitterId: text('submitter_id').notNull(),
  name: text('name').notNull(),
  url: text('url').notNull(),
  linkKey: text('link_key').notNull(),
  regionNote: text('region_note').notNull().default(''),
  status: text('status').notNull().default('pending'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewerId: text('reviewer_id'),
  resolutionNote: text('resolution_note').notNull().default(''),
}, table => [
  index('purchase_link_queue_idx').on(table.status, table.createdAt),
  index('purchase_link_product_idx').on(table.productId, table.status),
  index('purchase_link_submitter_idx').on(table.submitterId, table.createdAt),
  uniqueIndex('purchase_link_active_unique').on(table.productId, table.linkKey)
    .where(sql`${table.status} in ('pending', 'approved')`),
]);

export const insertPurchaseLinkSuggestionSchema = createInsertSchema(purchaseLinkSuggestionsTable).omit({ createdAt: true });
export type InsertPurchaseLinkSuggestion = z.infer<typeof insertPurchaseLinkSuggestionSchema>;
