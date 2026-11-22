import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import {
  authAccess, authUser, db, memberProfileReportsTable as reports, memberProfilesTable as profiles, pool,
} from '@workspace/db';
import {
  ListMemberProfileReportsResponse, ReportMemberProfileBody, ResolveMemberProfileReportBody,
} from '@workspace/api-zod';
import {
  listMemberProfileReports, resolveMemberProfileReport, submitMemberProfileReport,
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

  const delivered: Array<{ to: string; subject: string; text: string }> = [];
  let attempts = 0;
  const fixtureRecipients = new Set([
    `${reviewerIds[0]}@notifications.example`,
    `${reviewerIds[1]}@notifications.example`,
  ]);
  const authorizedRecipients = await listMemberProfileReportNotificationRecipients();
  assert(authorizedRecipients.includes(`${reviewerIds[0]}@notifications.example`));
  assert(authorizedRecipients.includes(`${reviewerIds[1]}@notifications.example`));
  assert(!authorizedRecipients.includes(`${reviewerIds[2]}@notifications.example`));
  assert(!authorizedRecipients.includes(`${reviewerIds[3]}@notifications.example`));

  await notifyMemberProfileReportReviewers({
    getRecipients: async () => authorizedRecipients.filter(email => fixtureRecipients.has(email)),
    queueUrl: () => 'https://swatch.example/member-reports',
    send: async (to, message) => {
      attempts += 1;
      delivered.push({ to, ...message });
      if (attempts === 1) throw new Error('Simulated mail outage');
    },
  });

  assert.equal(delivered.length, fixtureRecipients.size);
  assert(delivered.every(email => email.text.includes('https://swatch.example/member-reports')));
  assert(delivered.every(email => !email.text.includes(reporterId)));
  assert(delivered.every(email => !email.text.includes('Repeated abusive messages')));
});
