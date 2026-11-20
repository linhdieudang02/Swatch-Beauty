import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { authUser } from './auth-user';

// Never exposed through Better Auth's update-user/sign-up input.
export const authAccess = pgTable('auth_access', {
  userId: text('user_id').primaryKey().references(() => authUser.id, { onDelete: 'cascade' }),
  roles: jsonb('roles').$type<string[]>().notNull().default([]),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

// A one-time cutover lock prevents registration before identity import completes.
export const authMigration = pgTable('auth_migration', {
  key: text('key').primaryKey(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
});
