import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, memberProfileReportsTable as reports, memberProfilesTable as profiles, pool } from '@workspace/db';
import {
  ListMemberProfileReportsResponse, ReportMemberProfileBody, ResolveMemberProfileReportBody,
} from '@workspace/api-zod';
import {
  listMemberProfileReports, resolveMemberProfileReport, submitMemberProfileReport,
} from './member-profile-reports';

const run = randomUUID();
const reporterId = `reporter-${run}`;
const memberId = `member-${run}`;
const reportIds: string[] = [];

after(async () => {
  if (reportIds.length) await db.delete(reports).where(inArray(reports.id, reportIds));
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
