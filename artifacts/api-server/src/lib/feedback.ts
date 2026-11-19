import { randomUUID } from 'node:crypto';
import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import { db, feedbackTable as feedback, productReportsTable as reports, purchaseLinkSuggestionsTable as suggestions } from '@workspace/db';
import type { FeedbackInput, FeedbackUpdate } from '@workspace/api-zod';
import { AppError } from './app-access';

type FeedbackRow = typeof feedback.$inferSelect;
const safeItem = (r: FeedbackRow) => ({
  id: r.id, kind: r.kind, subject: r.subject, message: r.message, pagePath: r.pagePath,
  status: r.status, reply: r.reply, version: r.version,
  createdAt: r.createdAt.toISOString(), updatedAt: r.updatedAt.toISOString(),
});
export function cleanFeedback(input: FeedbackInput) {
  const subject = input.subject.trim(), message = input.message.trim();
  const pagePath = (input.pagePath ?? '').split(/[?#]/)[0];
  if (!subject || subject.length > 160 || !message || message.length > 5000)
    throw new AppError(400, 'Add a subject within 160 characters and a message within 5,000 characters.');
  if (pagePath && (!/^\/(?!\/)[^\s\\]*$/.test(pagePath) || pagePath.length > 500))
    throw new AppError(400, 'Page context must be a local page path, not an external URL.');
  return { kind: input.kind, subject, message, pagePath };
}
export async function submitFeedback(userId: string, input: FeedbackInput) {
  const clean = cleanFeedback(input);
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
    const [existing] = await tx.select().from(feedback).where(and(eq(feedback.userId, userId), eq(feedback.requestId, input.requestId))).limit(1);
    if (existing) {
      if (Object.entries(clean).some(([key, value]) => existing[key as keyof typeof clean] !== value))
        throw new AppError(409, 'This submission ID was already used for different content. Start a new request.');
      return safeItem(existing);
    }
    const recent = await tx.select({ id: feedback.id }).from(feedback).where(and(
      eq(feedback.userId, userId), gte(feedback.createdAt, new Date(Date.now() - 3_600_000)),
    )).limit(10);
    if (recent.length >= 10) throw new AppError(429, 'You have sent several requests. Please try again in an hour.');
    const [row] = await tx.insert(feedback).values({ id: randomUUID(), userId, requestId: input.requestId, ...clean }).returning();
    return safeItem(row);
  });
}
export async function listMyFeedback(userId: string) {
  return (await db.select().from(feedback).where(eq(feedback.userId, userId)).orderBy(desc(feedback.createdAt)).limit(100)).map(safeItem);
}
export async function listAdminFeedback(status: string) {
  return (await db.select().from(feedback).where(status === 'all' ? undefined : eq(feedback.status, status))
    .orderBy(desc(feedback.createdAt)).limit(100)).map(safeItem);
}
export async function updateFeedback(id: string, actorId: string, input: FeedbackUpdate) {
  return db.transaction(async tx => {
    const [current] = await tx.select().from(feedback).where(eq(feedback.id, id)).limit(1).for('update');
    if (!current) throw new AppError(404, 'Feedback request not found.');
    if (current.version !== input.version) throw new AppError(409, 'This request changed. Reload it before saving your reply.');
    const [row] = await tx.update(feedback).set({
      status: input.status, reply: input.reply.trim(), version: current.version + 1, updatedAt: new Date(), updatedBy: actorId,
    }).where(eq(feedback.id, id)).returning();
    return safeItem(row);
  });
}
export async function adminOverview() {
  const [groups, [pending], [openReports]] = await Promise.all([
    db.select({ status: feedback.status, value: count() }).from(feedback).groupBy(feedback.status),
    db.select({ value: count() }).from(suggestions).where(eq(suggestions.status, 'pending')),
    db.select({ value: count() }).from(reports).where(eq(reports.status, 'open')),
  ]);
  const counts = Object.fromEntries(groups.map(g => [g.status, g.value]));
  return {
    openFeedback: counts.open ?? 0, inProgressFeedback: counts.in_progress ?? 0, resolvedFeedback: counts.resolved ?? 0,
    pendingPurchaseLinks: pending.value, openProductReports: openReports.value,
    api: 'ok' as const, database: 'ok' as const, checkedAt: new Date().toISOString(),
  };
}
