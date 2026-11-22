import { and, eq, isNull, lte, or } from 'drizzle-orm';
import { ReplitConnectors } from '@replit/connectors-sdk';
import {
  authAccess,
  authUser,
  db,
  memberProfileReportNotificationsTable as notifications,
} from '@workspace/db';
import { appPermissions } from './app-permissions';
import { authEmailFrom } from './auth-email';
import { logger } from './logger';

const connectors = new ReplitConnectors();
const MAX_ATTEMPTS = 8;
const MAX_RETRY_DELAY_MS = 6 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 60_000;
const CLAIM_LEASE_MS = 5 * 60_000;
const BATCH_SIZE = 25;

export type MemberProfileReportNotificationMessage = { subject: string; text: string };
export type MemberProfileReportNotificationRecipient = { userId: string; email: string };
export type MemberProfileReportNotificationDependencies = {
  getRecipients: () => Promise<MemberProfileReportNotificationRecipient[]>;
  send: (to: string, message: MemberProfileReportNotificationMessage) => Promise<void>;
  queueUrl: () => string | undefined;
};

export async function listMemberProfileReportNotificationRecipients(): Promise<MemberProfileReportNotificationRecipient[]> {
  const users = await db.select({
    userId: authUser.id,
    email: authUser.email,
    emailVerified: authUser.emailVerified,
    roles: authAccess.roles,
  }).from(authAccess).innerJoin(authUser, eq(authAccess.userId, authUser.id))
    .where(eq(authUser.emailVerified, true));

  return users
    .filter(user => user.emailVerified && appPermissions({ roles: user.roles }).canReview)
    .map(user => ({ userId: user.userId, email: user.email }));
}

function getReviewerQueueUrl() {
  const configuredOrigin = process.env.SWATCH_PUBLIC_URL
    ?? process.env.REPLIT_DOMAINS?.split(',')[0]?.trim()
    ?? process.env.BETTER_AUTH_URL
    ?? process.env.REPLIT_DEV_DOMAIN;
  if (!configuredOrigin) return undefined;

  try {
    const url = new URL(configuredOrigin.includes('://') ? configuredOrigin : `https://${configuredOrigin}`);
    if (!['http:', 'https:'].includes(url.protocol)) return undefined;
    return new URL('/member-reports', url.origin).toString();
  } catch {
    return undefined;
  }
}

async function sendReviewerEmail(to: string, message: MemberProfileReportNotificationMessage) {
  const response = await connectors.proxy('resend', '/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: authEmailFrom,
      to: [to],
      subject: message.subject,
      text: message.text,
    }),
  });
  if (!response.ok) {
    const error = new Error('Reviewer notification delivery rejected') as Error & { statusCode: number };
    error.statusCode = response.status;
    throw error;
  }
}

const productionDependencies: MemberProfileReportNotificationDependencies = {
  getRecipients: listMemberProfileReportNotificationRecipients,
  send: sendReviewerEmail,
  queueUrl: getReviewerQueueUrl,
};

function permanentDeliveryFailure(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const status = (error as { status?: unknown; statusCode?: unknown }).status
    ?? (error as { statusCode?: unknown }).statusCode;
  return typeof status === 'number'
    && status >= 400
    && status < 500
    && status !== 408
    && status !== 429;
}

function retryDelay(attempt: number) {
  return Math.min(60_000 * 2 ** Math.max(0, attempt - 1), MAX_RETRY_DELAY_MS);
}

async function claimPendingNotifications(reportId?: string) {
  const now = new Date();
  return db.transaction(async tx => {
    const rows = await tx.select().from(notifications).where(and(
      eq(notifications.status, 'pending'),
      lte(notifications.nextAttemptAt, now),
      or(isNull(notifications.lockedUntil), lte(notifications.lockedUntil, now)),
      ...(reportId ? [eq(notifications.reportId, reportId)] : []),
    )).orderBy(notifications.nextAttemptAt).limit(BATCH_SIZE).for('update', { skipLocked: true });

    if (!rows.length) return [];
    const lease = new Date(now.getTime() + CLAIM_LEASE_MS);
    for (const row of rows) {
      await tx.update(notifications).set({ lockedUntil: lease, updatedAt: now })
        .where(eq(notifications.reportId, row.reportId));
    }
    return rows;
  });
}

async function markNotificationFailure(
  reportId: string,
  currentAttempts: number,
  failureCode: 'provider_unavailable' | 'recipient_lookup_failed' | 'configuration_unavailable',
) {
  const attempts = currentAttempts + 1;
  const now = new Date();
  const exhausted = attempts >= MAX_ATTEMPTS;
  await db.update(notifications).set({
    attempts,
    status: exhausted ? 'permanent_failure' : 'pending',
    failureCode: exhausted ? 'retry_exhausted' : failureCode,
    nextAttemptAt: exhausted ? now : new Date(now.getTime() + retryDelay(attempts)),
    lockedUntil: null,
    updatedAt: now,
  }).where(eq(notifications.reportId, reportId));

  if (exhausted) {
    logger.error({ failureCode: 'retry_exhausted' }, 'Member profile report notification retries were exhausted');
  } else {
    logger.warn({ failureCode }, 'Member profile report notification delivery will be retried');
  }
}

async function processNotification(
  row: typeof notifications.$inferSelect,
  dependencies: MemberProfileReportNotificationDependencies,
) {
  const queueUrl = dependencies.queueUrl();
  if (!queueUrl) {
    await markNotificationFailure(row.reportId, row.attempts, 'configuration_unavailable');
    return;
  }

  let recipients: MemberProfileReportNotificationRecipient[];
  try {
    recipients = await dependencies.getRecipients();
  } catch {
    await markNotificationFailure(row.reportId, row.attempts, 'recipient_lookup_failed');
    return;
  }

  const eligibleRecipients = recipients.filter(recipient =>
    !row.sentReviewerIds.includes(recipient.userId)
    && !row.permanentFailureReviewerIds.includes(recipient.userId),
  );
  if (!eligibleRecipients.length) {
    await db.update(notifications).set({
      status: row.permanentFailureReviewerIds.length
        ? 'permanent_failure'
        : row.sentReviewerIds.length ? 'delivered' : 'no_recipients',
      failureCode: row.permanentFailureReviewerIds.length ? 'provider_rejected' : null,
      lockedUntil: null,
      updatedAt: new Date(),
    }).where(eq(notifications.reportId, row.reportId));
    return;
  }

  const message: MemberProfileReportNotificationMessage = {
    subject: 'New member profile report',
    text: `A new member profile report is ready for review.\n\nOpen the private reviewer queue:\n${queueUrl}\n\nSign in with an authorized reviewer account to view report details.`,
  };
  let sentReviewerIds = [...row.sentReviewerIds];
  let permanentFailureReviewerIds = [...row.permanentFailureReviewerIds];
  let transientFailures = 0;
  let transientFailureCode: 'provider_unavailable' = 'provider_unavailable';

  for (const recipient of eligibleRecipients) {
    try {
      await dependencies.send(recipient.email, message);
      sentReviewerIds = [...sentReviewerIds, recipient.userId];
      await db.update(notifications).set({ sentReviewerIds, updatedAt: new Date() })
        .where(eq(notifications.reportId, row.reportId));
    } catch (error) {
      if (permanentDeliveryFailure(error)) {
        permanentFailureReviewerIds = [...permanentFailureReviewerIds, recipient.userId];
        await db.update(notifications).set({
          permanentFailureReviewerIds,
          failureCode: 'provider_rejected',
          updatedAt: new Date(),
        }).where(eq(notifications.reportId, row.reportId));
      } else {
        transientFailures += 1;
      }
    }
  }

  if (transientFailures) {
    await markNotificationFailure(row.reportId, row.attempts, transientFailureCode);
    return;
  }

  await db.update(notifications).set({
    status: permanentFailureReviewerIds.length ? 'permanent_failure' : 'delivered',
    failureCode: permanentFailureReviewerIds.length ? 'provider_rejected' : null,
    lockedUntil: null,
    updatedAt: new Date(),
  }).where(eq(notifications.reportId, row.reportId));
  if (permanentFailureReviewerIds.length) {
    logger.error(
      { failureCode: 'provider_rejected', failed: permanentFailureReviewerIds.length },
      'Some member profile report notifications were permanently rejected',
    );
  }
}

export async function retryMemberProfileReportNotifications(
  dependencies: MemberProfileReportNotificationDependencies = productionDependencies,
  reportId?: string,
) {
  try {
    const rows = await claimPendingNotifications(reportId);
    for (const row of rows) {
      try {
        await processNotification(row, dependencies);
      } catch {
        // Keep report details and recipient addresses out of delivery diagnostics.
        await markNotificationFailure(row.reportId, row.attempts, 'provider_unavailable');
      }
    }
  } catch {
    logger.error('Member profile report notification retry processing failed');
  }
}

export async function notifyMemberProfileReportReviewers(
  dependencies: MemberProfileReportNotificationDependencies = productionDependencies,
  reportId?: string,
) {
  await retryMemberProfileReportNotifications(dependencies, reportId);
}

export function startMemberProfileReportNotificationRetries() {
  void retryMemberProfileReportNotifications();
  const timer = setInterval(() => void retryMemberProfileReportNotifications(), RETRY_INTERVAL_MS);
  timer.unref();
  return timer;
}
