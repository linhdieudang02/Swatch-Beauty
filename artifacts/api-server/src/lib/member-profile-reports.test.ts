import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import {
  authAccess, authUser, db, memberProfileReportNotificationsTable as notifications,
  memberProfileReportsTable as reports, memberProfilesTable as profiles, pool,
} from '@workspace/db';
import {
  ListMemberProfileReportsResponse, ReportMemberProfileBody, ResolveMemberProfileReportBody,
} from '@workspace/api-zod';
import {
  listMemberProfileReports, listMyMemberProfileReports, resolveMemberProfileReport,
  submitMemberProfileReport, withdrawMyMemberProfileReport,
} from './member-profile-reports';
import {
  listMemberProfileReportNotificationRecipients, notifyMemberProfileReportReviewers,
} from './member-profile-report-notifications';

const run = randomUUID();
const reporterId = `reporter-${run}`;
const memberId = `member-${run}`;
const reportIds: string[] = [];
const reviewerIds = [`reviewer-${run}`, `admin-${run}`, `member-user-${run}`, `unverified-reviewer-${run}`];

after(async () => {
  if (reportIds.length) await db.delete(reports).where(inArray(reports.id, reportIds));
  await db.delete(authAccess).where(inArray(authAccess.userId, reviewerIds));
  await db.delete(authUser).where(inArray(authUser.id, reviewerIds));
  await db.delete(profiles).where(inArray(profiles.id, [reporterId, memberId]));
  await pool.end();
});

test('profile report contract requires a reason and rejects extra identity fields', () => {
  assert.equal(ReportMemberProfileBody.strict().safeParse({ reason: 'harassment', details: 'Repeated abuse' }).success, true);
  assert.equal(ReportMemberProfileBody.strict().safeParse({ details: 'No reason' }).success, false);
  assert.equal(ReportMemberProfileBody.strict().safeParse({ reason: 'harassment', reporterId }).success, false);
  assert.equal(ResolveMemberProfileReportBody.strict().safeParse({ status: 'resolved', note: 'Reviewed' }).success, true);
  assert.equal(ResolveMemberProfileReportBody.strict().safeParse({ status: 'open', note: 'Invalid status' }).success, false);
});

test('reports remain private, appear in the reviewer queue, and can be resolved once', async () => {
  await db.insert(profiles).values([
    { id: reporterId, name: 'Private reporter', handle: 'private-reporter', avatar: '' },
    { id: memberId, name: 'Reported member', handle: 'reported-member', avatar: '' },
  ]);
  const receipt = await submitMemberProfileReport(memberId, reporterId, {
    reason: 'harassment', details: 'Repeated abusive messages.',
  });
  reportIds.push(receipt.id);
  assert.equal(receipt.status, 'open');

  const listed = ListMemberProfileReportsResponse.parse(await listMemberProfileReports('open'));
  const report = listed.find(item => item.id === receipt.id);
  assert(report);
  assert.equal(report.memberName, 'Reported member');
  assert.equal(report.reason, 'harassment');
  assert(!JSON.stringify(report).includes(reporterId));
  assert(!('reporterId' in report));

  await assert.rejects(
    submitMemberProfileReport(memberId, reporterId, { reason: 'spam' }),
    { status: 409 },
  );
  const resolved = await resolveMemberProfileReport(receipt.id, `reviewer-${run}`, {
    status: 'resolved', note: 'Reviewed and addressed.',
  });
  assert.equal(resolved.status, 'resolved');
  await assert.rejects(resolveMemberProfileReport(receipt.id, 'another-reviewer', {
    status: 'dismissed', note: 'Already handled.',
  }), { status: 409 });
  const resolvedItem = (await listMemberProfileReports('resolved')).find(item => item.id === receipt.id);
  assert.equal(resolvedItem?.resolutionNote, 'Reviewed and addressed.');
  assert(!JSON.stringify(resolvedItem).includes(reporterId));
});

test('reporters can withdraw only their own open reports', async () => {
  const withdrawnTargetId = `${memberId}-withdrawal-case`;
  const openReport = await submitMemberProfileReport(withdrawnTargetId, reporterId, { reason: 'other' });
  reportIds.push(openReport.id);

  await assert.rejects(
    withdrawMyMemberProfileReport(openReport.id, `another-${run}`),
    { status: 404 },
  );
  assert((await listMyMemberProfileReports(reporterId)).some(report => report.id === openReport.id));

  assert.deepEqual(await withdrawMyMemberProfileReport(openReport.id, reporterId), {
    id: openReport.id,
    withdrawn: true,
  });
  assert(!(await listMyMemberProfileReports(reporterId)).some(report => report.id === openReport.id));
  await assert.rejects(withdrawMyMemberProfileReport(openReport.id, reporterId), { status: 404 });

  const replacementReport = await submitMemberProfileReport(withdrawnTargetId, reporterId, {
    reason: 'harassment', details: 'A new report after withdrawing the earlier one.',
  });
  reportIds.push(replacementReport.id);
  assert.notEqual(replacementReport.id, openReport.id);
  assert.equal(replacementReport.status, 'open');
  const openQueue = await listMemberProfileReports('open');
  assert(!openQueue.some(report => report.id === openReport.id));
  assert(openQueue.some(report => report.id === replacementReport.id && report.memberId === withdrawnTargetId));

  const reviewedReport = await submitMemberProfileReport(`${memberId}-reviewed`, reporterId, { reason: 'spam' });
  reportIds.push(reviewedReport.id);
  await resolveMemberProfileReport(reviewedReport.id, `reviewer-${run}`, {
    status: 'dismissed', note: 'Reviewed and dismissed.',
  });
  await assert.rejects(withdrawMyMemberProfileReport(reviewedReport.id, reporterId), { status: 409 });
  assert((await listMyMemberProfileReports(reporterId)).some(
    report => report.id === reviewedReport.id && report.status === 'dismissed',
  ));
});

test('members cannot report themselves or exceed the report limit', async () => {
  await assert.rejects(
    submitMemberProfileReport(reporterId, reporterId, { reason: 'other' }),
    { status: 400 },
  );

  const throttledReporter = `throttled-${run}`;
  const throttleReports: string[] = [];
  try {
    for (let i = 0; i < 10; i++) {
      const report = await submitMemberProfileReport(`${memberId}-${i}`, throttledReporter, { reason: 'spam' });
      throttleReports.push(report.id);
    }
    await assert.rejects(
      submitMemberProfileReport(`${memberId}-extra`, throttledReporter, { reason: 'spam' }),
      { status: 429 },
    );
  } finally {
    if (throttleReports.length) await db.delete(reports).where(inArray(reports.id, throttleReports));
  }
});

test('notifications go only to verified reviewers and do not identify the reporter', async () => {
  await db.insert(authUser).values(reviewerIds.map((id, index) => ({
    id,
    name: `Notification fixture ${index}`,
    email: `${id}@notifications.example`,
    emailVerified: id !== reviewerIds[3],
  })));
  await db.insert(authAccess).values([
    { userId: reviewerIds[0]!, roles: ['catalog_reviewer'] },
    { userId: reviewerIds[1]!, roles: ['admin'] },
    { userId: reviewerIds[2]!, roles: [] },
    { userId: reviewerIds[3]!, roles: ['catalog_reviewer'] },
  ]);

  const receipt = await submitMemberProfileReport(memberId, reporterId, {
    reason: 'harassment', details: 'Private details must not be copied into the retry queue.',
  });
  reportIds.push(receipt.id);
  const delivered: Array<{ to: string; subject: string; text: string }> = [];
  const failedReviewerEmail = `${reviewerIds[0]}@notifications.example`;
  const fixtureRecipients = new Set([
    failedReviewerEmail,
    `${reviewerIds[1]}@notifications.example`,
  ]);
  const authorizedRecipients = await listMemberProfileReportNotificationRecipients();
  assert(authorizedRecipients.some(recipient => recipient.email === failedReviewerEmail));
  assert(authorizedRecipients.some(recipient => recipient.email === `${reviewerIds[1]}@notifications.example`));
  assert(!authorizedRecipients.some(recipient => recipient.email === `${reviewerIds[2]}@notifications.example`));
  assert(!authorizedRecipients.some(recipient => recipient.email === `${reviewerIds[3]}@notifications.example`));

  await notifyMemberProfileReportReviewers({
    getRecipients: async () => (await listMemberProfileReportNotificationRecipients())
      .filter(recipient => fixtureRecipients.has(recipient.email)),
    queueUrl: () => 'https://swatch.example/member-reports',
    send: async (to, message) => {
      delivered.push({ to, ...message });
      if (to === failedReviewerEmail) throw new Error('Simulated mail outage');
    },
  }, receipt.id);

  assert.equal(delivered.length, fixtureRecipients.size);
  assert(delivered.every(email => email.text.includes('https://swatch.example/member-reports')));
  assert(delivered.every(email => !email.text.includes(reporterId)));
  assert(delivered.every(email => !email.text.includes('Repeated abusive messages')));

  const [pending] = await db.select().from(notifications).where(eq(notifications.reportId, receipt.id));
  assert.equal(pending?.status, 'pending');
  assert.equal(pending?.attempts, 1);
  assert.equal(pending?.sentReviewerIds.length, 1);
  assert.equal(pending?.failureCode, 'provider_unavailable');

  // A successful recipient is not emailed twice, and a reviewer who loses
  // access before a retry is no longer an eligible recipient.
  const deliveredBeforeRetry = delivered.length;
  await db.delete(authAccess).where(eq(authAccess.userId, reviewerIds[0]!));
  await db.update(notifications).set({ nextAttemptAt: new Date(0) })
    .where(eq(notifications.reportId, receipt.id));
  await notifyMemberProfileReportReviewers({
    getRecipients: async () => (await listMemberProfileReportNotificationRecipients())
      .filter(recipient => fixtureRecipients.has(recipient.email)),
    queueUrl: () => 'https://swatch.example/member-reports',
    send: async (to) => { delivered.push({ to, subject: '', text: '' }); },
  }, receipt.id);
  assert.equal(delivered.length, deliveredBeforeRetry);
  const [retried] = await db.select().from(notifications).where(eq(notifications.reportId, receipt.id));
  assert.equal(retried?.status, 'delivered');
  assert.equal(retried?.sentReviewerIds.length, 1);
  assert.equal(retried?.attempts, 1);
  assert.equal((await db.select().from(reports).where(eq(reports.id, receipt.id))).length, 1);
  await assert.rejects(
    submitMemberProfileReport(memberId, reporterId, { reason: 'spam' }),
    { status: 409 },
  );
});

test('permanent alert failures are recorded without addresses or report details', async () => {
  const receipt = await submitMemberProfileReport(memberId, `${reporterId}-permanent`, {
    reason: 'other', details: 'Do not persist this detail in notification diagnostics.',
  });
  reportIds.push(receipt.id);
  const address = `${reviewerIds[0]}@notifications.example`;
  const permanentError = Object.assign(new Error('provider rejected'), { statusCode: 422 });

  await notifyMemberProfileReportReviewers({
    getRecipients: async () => [{ userId: reviewerIds[0]!, email: address }],
    queueUrl: () => 'https://swatch.example/member-reports',
    send: async () => { throw permanentError; },
  }, receipt.id);

  const [row] = await db.select().from(notifications).where(eq(notifications.reportId, receipt.id));
  assert.equal(row?.status, 'permanent_failure');
  assert.equal(row?.failureCode, 'provider_rejected');
  const persisted = JSON.stringify(row);
  assert(!persisted.includes(address));
  assert(!persisted.includes('Do not persist this detail'));
});
