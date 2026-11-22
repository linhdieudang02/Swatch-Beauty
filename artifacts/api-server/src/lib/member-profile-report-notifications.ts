import { ReplitConnectors } from '@replit/connectors-sdk';
import { eq } from 'drizzle-orm';
import { authAccess, authUser, db } from '@workspace/db';
import { appPermissions } from './app-permissions';
import { authEmailFrom } from './auth-email';
import { logger } from './logger';

const connectors = new ReplitConnectors();

export type MemberProfileReportNotificationMessage = { subject: string; text: string };
export type MemberProfileReportNotificationDependencies = {
  getRecipients: () => Promise<string[]>;
  send: (to: string, message: MemberProfileReportNotificationMessage) => Promise<void>;
  queueUrl: () => string | undefined;
};

export async function listMemberProfileReportNotificationRecipients() {
  const users = await db.select({
    email: authUser.email,
    emailVerified: authUser.emailVerified,
    roles: authAccess.roles,
  }).from(authAccess).innerJoin(authUser, eq(authAccess.userId, authUser.id))
    .where(eq(authUser.emailVerified, true));

  return users
    .filter(user => user.emailVerified && appPermissions({ roles: user.roles }).canReview)
    .map(user => user.email);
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
  if (!response.ok) throw new Error('Reviewer notification delivery rejected');
}

const productionDependencies: MemberProfileReportNotificationDependencies = {
  getRecipients: listMemberProfileReportNotificationRecipients,
  send: sendReviewerEmail,
  queueUrl: getReviewerQueueUrl,
};

export async function notifyMemberProfileReportReviewers(
  dependencies: MemberProfileReportNotificationDependencies = productionDependencies,
) {
  try {
    const queueUrl = dependencies.queueUrl();
    if (!queueUrl) {
      logger.error('Member profile report notification skipped because the app URL is not configured');
      return;
    }

    const recipients = await dependencies.getRecipients();
    if (!recipients.length) return;

    const message: MemberProfileReportNotificationMessage = {
      subject: 'New member profile report',
      text: `A new member profile report is ready for review.\n\nOpen the private reviewer queue:\n${queueUrl}\n\nSign in with an authorized reviewer account to view report details.`,
    };
    const results = await Promise.allSettled(
      recipients.map(recipient => dependencies.send(recipient, message)),
    );
    const failed = results.filter(result => result.status === 'rejected').length;
    if (failed) logger.error({ failed }, 'Some member profile report notifications could not be delivered');
  } catch {
    // The report is already committed. Notification problems must never make
    // the reporter retry and accidentally interpret the saved report as lost.
    logger.error('Member profile report notifications could not be delivered');
  }
}
