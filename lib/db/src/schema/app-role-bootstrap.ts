import { pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import { z } from 'zod/v4';

export const appRoleBootstrapTable = pgTable('app_role_bootstrap', {
  key: text('key').primaryKey(),
  userId: text('user_id').notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
});
export const insertAppRoleBootstrapSchema = createInsertSchema(appRoleBootstrapTable).omit({ completedAt: true });
export type InsertAppRoleBootstrap = z.infer<typeof insertAppRoleBootstrapSchema>;
