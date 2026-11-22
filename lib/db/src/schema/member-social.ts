import { primaryKey, pgTable, text, timestamp, index, boolean, jsonb } from 'drizzle-orm/pg-core';

export const memberProfilesTable = pgTable('member_profiles', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  handle: text('handle').notNull(),
  avatar: text('avatar').notNull().default(''),
  kind: text('kind', { enum: ['real', 'demo'] }).notNull().default('real'),
  listed: boolean('listed').notNull().default(true),
  sourceActive: boolean('source_active').notNull().default(true),
  identityManaged: boolean('identity_managed').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const memberProfileAuditTable = pgTable('member_profile_audit', {
  id: text('id').primaryKey(),
  memberId: text('member_id').notNull().references(() => memberProfilesTable.id),
  actorId: text('actor_id').notNull(),
  action: text('action').notNull(),
  changes: jsonb('changes').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const memberFollowsTable = pgTable('member_follows', {
  followerId: text('follower_id').notNull().references(() => memberProfilesTable.id, { onDelete: 'cascade' }),
  followedId: text('followed_id').notNull().references(() => memberProfilesTable.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  primaryKey({ columns: [table.followerId, table.followedId] }),
  index('member_follows_followed_created_idx').on(table.followedId, table.createdAt),
  index('member_follows_follower_created_idx').on(table.followerId, table.createdAt),
]);

export const memberBlocksTable = pgTable('member_blocks', {
  blockerId: text('blocker_id').notNull().references(() => memberProfilesTable.id, { onDelete: 'cascade' }),
  blockedId: text('blocked_id').notNull().references(() => memberProfilesTable.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  primaryKey({ columns: [table.blockerId, table.blockedId] }),
  index('member_blocks_blocked_idx').on(table.blockedId),
]);

export type MemberProfile = typeof memberProfilesTable.$inferSelect;
export type MemberFollow = typeof memberFollowsTable.$inferSelect;
export type MemberBlock = typeof memberBlocksTable.$inferSelect;
