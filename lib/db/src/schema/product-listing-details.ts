import { pgTable, text, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

// Also references bundled product IDs; these intentionally have no catalog FK.
export const productListingDetailsTable = pgTable('product_listing_details', {
  productId: text('product_id').primaryKey(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  evidence: jsonb('evidence').$type<Record<string, unknown>[]>().notNull().default([]),
  status: text('status').notNull(),
  warnings: jsonb('warnings').$type<string[]>().notNull().default([]),
  attemptedUrl: text('attempted_url'),
  checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
});
export const insertProductListingDetailsSchema = createInsertSchema(productListingDetailsTable);
export type InsertProductListingDetails = z.infer<typeof insertProductListingDetailsSchema>;
export type ProductListingDetailsRow = typeof productListingDetailsTable.$inferSelect;
