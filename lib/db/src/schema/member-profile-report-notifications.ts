import { index, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { memberProfileReportsTable } from './member-profile-reports';

export const memberProfileReportNotificationsTable = pgTable('member_profile_report_notifications', {
  reportId: text('report_id').primaryKey().references(() => memberProfileReportsTable.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  sentReviewerIds: jsonb('sent_reviewer_ids').$type<string[]>().notNull().default([]),
  permanentFailureReviewerIds: jsonb('permanent_failure_reviewer_ids').$type<string[]>().notNull().default([]),
  failureCode: text('failure_code'),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index('member_profile_report_notifications_retry_idx').on(table.status, table.nextAttemptAt),
]);

export type MemberProfileReportNotificationRow = typeof memberProfileReportNotificationsTable.$inferSelect;
