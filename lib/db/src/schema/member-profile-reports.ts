import { index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const memberProfileReportsTable = pgTable('member_profile_reports', {
  id: text('id').primaryKey(),
  memberId: text('member_id').notNull(),
  reporterId: text('reporter_id').notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull().default(''),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  reviewerId: text('reviewer_id'),
  resolutionNote: text('resolution_note').notNull().default(''),
}, table => [
  index('member_profile_reports_status_created_idx').on(table.status, table.createdAt),
  index('member_profile_reports_member_created_idx').on(table.memberId, table.createdAt),
  uniqueIndex('member_profile_reports_open_unique_idx').on(table.reporterId, table.memberId).where(sql`status = 'open'`),
]);

export type MemberProfileReportRow = typeof memberProfileReportsTable.$inferSelect;
