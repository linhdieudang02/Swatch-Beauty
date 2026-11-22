import { boolean, index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { createInsertSchema } from 'drizzle-zod';
import type { z } from 'zod/v4';

// Keep identity snapshots even if an account is later deleted or renamed.
export const appRoleAudit = pgTable('app_role_audit', {
  id: text('id').primaryKey(),
  actorId: text('actor_id').notNull(),
  actorName: text('actor_name').notNull(),
  targetId: text('target_id').notNull(),
  targetName: text('target_name').notNull(),
  role: text('role').$type<'admin' | 'catalog_reviewer'>().notNull(),
  grant: boolean('grant').notNull(),
  beforeRoles: jsonb('before_roles').$type<string[]>().notNull(),
  afterRoles: jsonb('after_roles').$type<string[]>().notNull(),
  reason: text('reason').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('app_role_audit_created_idx').on(t.createdAt, t.id)]);

export const insertAppRoleAuditSchema = createInsertSchema(appRoleAudit).omit({ createdAt: true });
export type InsertAppRoleAudit = z.infer<typeof insertAppRoleAuditSchema>;
export type AppRoleAudit = typeof appRoleAudit.$inferSelect;
