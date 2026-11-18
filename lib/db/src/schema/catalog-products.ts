import { pgTable, text, jsonb, timestamp } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

// Only public product metadata lives here. Personal collections stay separate.
export const catalogProductsTable = pgTable('catalog_products', {
  id: text('id').primaryKey(),
  identityKey: text('identity_key').unique(),
  payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});
export const catalogLinksTable = pgTable('catalog_links', {
  key: text('key').primaryKey(),
  productId: text('product_id').notNull(),
});
export const insertCatalogProductSchema = createInsertSchema(catalogProductsTable).omit({ createdAt: true });
export type InsertCatalogProduct = z.infer<typeof insertCatalogProductSchema>;
export type CatalogProductRow = typeof catalogProductsTable.$inferSelect;
