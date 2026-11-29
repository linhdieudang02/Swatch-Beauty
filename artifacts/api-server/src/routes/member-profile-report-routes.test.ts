import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { clerkClient } from '@clerk/express';
import { and, eq, inArray } from 'drizzle-orm';
import {
  authAccess,
  authUser,
  db,
  memberProfileReportsTable,
  memberProfilesTable,
  pool,
} from '@workspace/db';
import { logger } from '../lib/logger';
import memberSocialRouter from './member-social';

const run = randomUUID();
const ids = {
  reporter: `reporter-${run}`,
  ordinary: `ordinary-${run}`,
  reviewer: `reviewer-${run}`,
  publicViewer: `public-viewer-${run}`,
  resolvedTarget: `resolved-target-${run}`,
  dismissedTarget: `dismissed-target-${run}`,
};
const userIds = [ids.reporter, ids.ordinary, ids.reviewer, ids.publicViewer];
const profileIds = [...userIds, ids.resolvedTarget, ids.dismissedTarget];
const reportIds: string[] = [];
let server: Server;
let baseUrl: string;
let originalGetUser: PropertyDescriptor | undefined;

const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  req.log = logger;
  next();
});
app.use(memberSocialRouter);

before(async () => {
  await db.insert(authUser).values(userIds.map((id) => ({
    id,
    name: `Route test ${id}`,
    email: `${id}@member-report-routes.example`,
    emailVerified: true,
  })));
  await db.insert(authAccess).values([
    { userId: ids.reporter, roles: [] },
    { userId: ids.ordinary, roles: [] },
    { userId: ids.reviewer, roles: ['catalog_reviewer'] },
    { userId: ids.publicViewer, roles: [] },
  ]);
  originalGetUser = Object.getOwnPropertyDescriptor(clerkClient.users, 'getUser');
  Object.defineProperty(clerkClient.users, 'getUser', {
    configurable: true,
    value: async (id: string) => ({
      id,
      firstName: 'Route test',
      lastName: 'Member',
      username: `member-${id.slice(-8)}`,
      imageUrl: '',
      publicMetadata: {},
      primaryEmailAddress: {
        emailAddress: `${id}@member-report-routes.example`,
        verification: { status: 'verified' },
      },
    }),
  });

  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  if (reportIds.length) {
    await db.delete(memberProfileReportsTable).where(inArray(memberProfileReportsTable.id, reportIds));
  }
  await db.delete(authAccess).where(inArray(authAccess.userId, userIds));
  await db.delete(authUser).where(inArray(authUser.id, userIds));
  await db.delete(memberProfilesTable).where(inArray(memberProfilesTable.id, profileIds));
  if (originalGetUser) Object.defineProperty(clerkClient.users, 'getUser', originalGetUser);
  else delete (clerkClient.users as unknown as Record<string, unknown>).getUser;
  await pool.end();
});

async function request(
  path: string,
  userId: string | null,
  method = 'GET',
  body?: unknown,
  reviewer = false,
) {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(userId ? { 'x-test-user': userId } : {}),
      ...(reviewer ? { 'x-test-reviewer': 'true' } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('report routes keep reports private and restrict decisions to authorized reviewers', async () => {
  const unauthenticatedReport = await request(
    `/members/${ids.resolvedTarget}/reports`, null, 'POST', { reason: 'harassment' },
  );
  assert.equal(unauthenticatedReport.status, 401);

  const submitted = await request(
    `/members/${ids.resolvedTarget}/reports`,
    ids.reporter,
    'POST',
    { reason: 'harassment', details: 'Private report details for route coverage.' },
  );
  assert.equal(submitted.status, 201);
  const receipt = await submitted.json() as { id: string; status: string };
  reportIds.push(receipt.id);
  assert.equal(receipt.status, 'open');
  assert.deepEqual(Object.keys(receipt).sort(), ['id', 'status']);

  assert.equal((await request('/members/me/reports', null)).status, 401);
  const ownReportsResponse = await request('/members/me/reports', ids.reporter);
  assert.equal(ownReportsResponse.status, 200);
  const ownReports = await ownReportsResponse.json() as Array<Record<string, unknown>>;
  const ownReport = ownReports.find((report) => report.id === receipt.id);
  assert(ownReport);
  assert.equal(ownReport.status, 'open');
  assert.equal(ownReport.reason, 'harassment');
  assert.equal(ownReport.details, 'Private report details for route coverage.');
  assert(!('reporterId' in ownReport));
  assert(!('memberId' in ownReport));
  assert.deepEqual(await (await request('/members/me/reports', ids.ordinary)).json(), []);
  assert.deepEqual(await (await request('/members/me/reports', ids.resolvedTarget)).json(), []);
  assert.equal((await request(`/members/me/reports/${receipt.id}`, null, 'DELETE')).status, 401);
  assert.equal((await request(`/members/me/reports/${receipt.id}`, ids.ordinary, 'DELETE')).status, 404);
  assert.equal((await request(`/members/me/reports/unknown-${run}`, ids.reporter, 'DELETE')).status, 404);

  for (const userId of [null, ids.ordinary]) {
    const expectedStatus = userId ? 403 : 401;
    assert.equal((await request('/member-reports?status=open', userId)).status, expectedStatus);
    assert.equal((await request(
      `/member-reports/${receipt.id}/resolve`,
      userId,
      'POST',
      { status: 'resolved', note: 'Unauthorized decision attempt.' },
    )).status, expectedStatus);
  }

  const queueResponse = await request('/member-reports?status=open', ids.reviewer, 'GET', undefined, true);
  assert.equal(queueResponse.status, 200);
  const queue = await queueResponse.json() as Array<Record<string, unknown>>;
  const queuedReport = queue.find((report) => report.id === receipt.id);
  assert(queuedReport);
  assert.equal(queuedReport.memberId, ids.resolvedTarget);
  assert.equal(queuedReport.details, 'Private report details for route coverage.');
  assert(!JSON.stringify(queuedReport).includes(ids.reporter));
  assert(!('reporterId' in queuedReport));

  const publicProfile = await request(`/members/${ids.resolvedTarget}/social`, ids.publicViewer);
  assert.equal(publicProfile.status, 200);
  const publicJson = await publicProfile.text();
  assert(!publicJson.includes(ids.reporter));
  assert(!publicJson.includes('Private report details for route coverage.'));

  const resolved = await request(
    `/member-reports/${receipt.id}/resolve`,
    ids.reviewer,
    'POST',
    { status: 'resolved', note: 'Reviewed and addressed.' },
    true,
  );
  assert.equal(resolved.status, 200);
  assert.deepEqual(await resolved.json(), { id: receipt.id, status: 'resolved' });
  const resolvedList = await request('/member-reports?status=resolved', ids.reviewer, 'GET', undefined, true);
  assert.equal(resolvedList.status, 200);
  const resolvedReports = await resolvedList.json() as Array<Record<string, unknown>>;
  const resolvedItem = resolvedReports.find((report) => report.id === receipt.id);
  assert(resolvedItem);
  assert.equal(resolvedItem.resolutionNote, 'Reviewed and addressed.');
  assert(!JSON.stringify(resolvedItem).includes(ids.reporter));
  const reporterOutcomeResponse = await request('/members/me/reports', ids.reporter);
  assert.equal(reporterOutcomeResponse.status, 200);
  const reporterOutcomes = await reporterOutcomeResponse.json() as Array<Record<string, unknown>>;
  const reporterOutcome = reporterOutcomes.find((report) => report.id === receipt.id);
  assert(reporterOutcome);
  assert.equal(reporterOutcome.status, 'resolved');
  assert.equal(reporterOutcome.resolutionNote, 'Reviewed and addressed.');
  assert(!('memberId' in reporterOutcome));
  assert(!('reviewerId' in reporterOutcome));
  assert.equal((await request(`/members/me/reports/${receipt.id}`, ids.reporter, 'DELETE')).status, 409);
  assert.equal((await request(`/members/me/reports/${receipt.id}`, ids.reporter, 'DELETE')).status, 409);

  const dismissal = await request(
    `/members/${ids.dismissedTarget}/reports`,
    ids.reporter,
    'POST',
    { reason: 'spam', details: 'Dismissal route test.' },
  );
  assert.equal(dismissal.status, 201);
  const dismissalReceipt = await dismissal.json() as { id: string; status: string };
  reportIds.push(dismissalReceipt.id);
  assert.equal(dismissalReceipt.status, 'open');

  const dismissed = await request(
    `/member-reports/${dismissalReceipt.id}/resolve`,
    ids.reviewer,
    'POST',
    { status: 'dismissed', note: 'Reviewed and dismissed.' },
    true,
  );
  assert.equal(dismissed.status, 200);
  assert.deepEqual(await dismissed.json(), { id: dismissalReceipt.id, status: 'dismissed' });
  const dismissedList = await request('/member-reports?status=dismissed', ids.reviewer, 'GET', undefined, true);
  assert.equal(dismissedList.status, 200);
  const dismissedReports = await dismissedList.json() as Array<Record<string, unknown>>;
  const dismissedItem = dismissedReports.find((report) => report.id === dismissalReceipt.id);
  assert(dismissedItem);
  assert.equal(dismissedItem.resolutionNote, 'Reviewed and dismissed.');
  assert(!JSON.stringify(dismissedItem).includes(ids.reporter));
  assert.equal((await request(`/members/me/reports/${dismissalReceipt.id}`, ids.reporter, 'DELETE')).status, 409);

  const withdrawable = await request(
    `/members/${ids.dismissedTarget}/reports`,
    ids.reporter,
    'POST',
    { reason: 'other', details: 'This report will be withdrawn.' },
  );
  const withdrawableReceipt = await withdrawable.json() as { id: string; status: string };
  reportIds.push(withdrawableReceipt.id);
  const withdrawn = await request(`/members/me/reports/${withdrawableReceipt.id}`, ids.reporter, 'DELETE');
  assert.equal(withdrawn.status, 200);
  assert.deepEqual(await withdrawn.json(), { id: withdrawableReceipt.id, withdrawn: true });
  const updatedOwnReports = await request('/members/me/reports', ids.reporter);
  const updatedReports = await updatedOwnReports.json() as Array<Record<string, unknown>>;
  assert(!updatedReports.some((report) => report.id === withdrawableReceipt.id));

  const resubmitted = await request(
    `/members/${ids.dismissedTarget}/reports`,
    ids.reporter,
    'POST',
    { reason: 'harassment', details: 'A new report after withdrawing the earlier one.' },
  );
  assert.equal(resubmitted.status, 201);
  const resubmittedReceipt = await resubmitted.json() as { id: string; status: string };
  reportIds.push(resubmittedReceipt.id);
  assert.notEqual(resubmittedReceipt.id, withdrawableReceipt.id);
  assert.equal(resubmittedReceipt.status, 'open');
  const updatedQueueResponse = await request('/member-reports?status=open', ids.reviewer, 'GET', undefined, true);
  assert.equal(updatedQueueResponse.status, 200);
  const updatedQueue = await updatedQueueResponse.json() as Array<Record<string, unknown>>;
  assert(!updatedQueue.some((report) => report.id === withdrawableReceipt.id));
  assert(updatedQueue.some((report) => (
    report.id === resubmittedReceipt.id
    && report.memberId === ids.dismissedTarget
    && report.status === 'open'
  )));

  const reportRows = await db.select().from(memberProfileReportsTable).where(and(
    eq(memberProfileReportsTable.id, receipt.id),
    eq(memberProfileReportsTable.reporterId, ids.reporter),
  ));
  assert.equal(reportRows.length, 1);
});
