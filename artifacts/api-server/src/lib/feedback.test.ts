import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, feedbackTable as feedback, appRoleBootstrapTable as grants } from '@workspace/db';
import { SubmitFeedbackBody, UpdateAdminFeedbackBody } from '@workspace/api-zod';
import { appPermissions } from './app-permissions';
import { grantConfiguredOwner, verifiedOwnerEmail } from './owner-bootstrap';
import { adminOverview, cleanFeedback, listAdminFeedback, listMyFeedback, submitFeedback, updateFeedback } from './feedback';

const run = randomUUID();
const userA = `qa-feedback-a-${run}`, userB = `qa-feedback-b-${run}`, limitedUser = `qa-feedback-limit-${run}`;
const ownerId = `qa-bootstrap-${run}`;
const input = (extra = {}) => ({ requestId: randomUUID(), kind: 'help' as const, subject: `QA support ${run}`, message: 'Please help with a shelf.', ...extra });
after(async () => {
  await db.delete(feedback).where(inArray(feedback.userId, [userA, userB, limitedUser]));
  await db.delete(grants).where(eq(grants.userId, ownerId));
  await pool.end();
});

test('only explicit server-owned roles grant admin/developer and catalog capabilities', () => {
  assert(appPermissions({ roles: ['admin', 'developer'] }).canAdmin);
  assert(appPermissions({ roles: ['admin', 'developer'] }).canDevelop);
  assert(appPermissions({ role: 'admin' }).canReview);
  assert(appPermissions({ role: 'developer' }).canAdmin);
  assert(!appPermissions({ role: 'catalog_reviewer' }).canAdmin);
  assert(appPermissions({ role: 'catalog_reviewer' }).canReview);
  for (const data of [{}, { isAdmin: true }, { roles: 'admin' }, { unsafeMetadata: { roles: ['admin', 'developer'] } }, { role: 'Admin' }]) {
    assert(!appPermissions(data).canAdmin);
    assert(!appPermissions(data).canDevelop);
  }
});

test('initial owner grant requires a verified configured email and never re-grants revoked permissions', async () => {
  const email = `owner-${run}@example.com`;
  type User = Parameters<typeof grantConfiguredOwner>[0];
  const user = {
    id: ownerId, emailAddresses: [{ emailAddress: email, verification: { status: 'verified' } }],
    publicMetadata: { role: 'catalog_reviewer', preference: 'preserved', roles: ['member'] },
  } as unknown as User;
  assert(verifiedOwnerEmail(user, ` ${email.toUpperCase()} `));
  assert(!verifiedOwnerEmail({ emailAddresses: [{ emailAddress: email, verification: { status: 'unverified' } }] } as unknown as User, email));
  let calls = 0;
  const client = { updateUserMetadata: async (_id: string, metadata: { publicMetadata?: Record<string, unknown> }) => {
    calls++;
    return { ...user, publicMetadata: metadata.publicMetadata } as User;
  } };
  await grantConfiguredOwner(user, 'other@example.com', client);
  assert.equal(calls, 0);
  const granted = await grantConfiguredOwner(user, email, client);
  assert(appPermissions(granted.publicMetadata).canAdmin);
  assert(appPermissions(granted.publicMetadata).canDevelop);
  assert.equal(granted.publicMetadata.preference, 'preserved');
  assert.equal(granted.publicMetadata.role, 'catalog_reviewer');
  const revoked = { ...user, publicMetadata: {} } as User;
  const afterRevoke = await grantConfiguredOwner(revoked, email, client);
  assert(!appPermissions(afterRevoke.publicMetadata).canAdmin);
  assert.equal(calls, 1);
});

test('feedback strips URL tokens and rejects blank content, remote page context and client-owned privileges', () => {
  assert.equal(cleanFeedback(input({ pagePath: '/shelf?token=private#secret' })).pagePath, '/shelf');
  for (const bad of [input({ subject: ' ' }), input({ message: ' ' }), input({ pagePath: 'https://evil.example.com/' }), input({ pagePath: '//evil.example.com' })])
    assert.throws(() => cleanFeedback(bad), { status: 400 });
  assert(!SubmitFeedbackBody.strict().safeParse({ ...input(), userId: userB }).success);
  assert(!SubmitFeedbackBody.strict().safeParse({ ...input(), status: 'resolved', role: 'admin' }).success);
  assert(!UpdateAdminFeedbackBody.strict().safeParse({ status: 'resolved', reply: '', version: 1, updatedBy: 'spoof' }).success);
});

test('simultaneous retries save one private submission; another account never sees it', async () => {
  const value = input();
  const [a, b] = await Promise.all([submitFeedback(userA, value), submitFeedback(userA, value)]);
  assert.equal(a.id, b.id);
  assert.equal(a.status, 'open');
  assert.equal(a.version, 1);
  assert((await listMyFeedback(userA)).some(r => r.id === a.id));
  assert(!(await listMyFeedback(userB)).some(r => r.id === a.id));
  for (const key of ['userId', 'requestId', 'updatedBy']) assert(!(key in a));
  await assert.rejects(submitFeedback(userA, { ...value, message: 'Different request with reused ID' }), { status: 409 });
});

test('admin replies persist to the creator and stale edits cannot overwrite newer responses', async () => {
  const created = await submitFeedback(userB, input());
  assert((await listAdminFeedback('all')).some(r => r.id === created.id));
  assert.equal((await listAdminFeedback('open')).find(r => r.id === created.id)?.status, 'open');
  const updated = await updateFeedback(created.id, 'qa-admin', { status: 'in_progress', reply: 'Checking your issue.', version: 1 });
  assert.equal(updated.version, 2);
  await assert.rejects(updateFeedback(created.id, 'qa-other-admin', { status: 'resolved', reply: 'stale', version: 1 }), { status: 409 });
  assert.equal((await listMyFeedback(userB)).find(r => r.id === created.id)?.reply, 'Checking your issue.');
  const cleared = await updateFeedback(created.id, 'qa-admin', { status: 'resolved', reply: '', version: 2 });
  assert.equal(cleared.reply, '');
  assert.equal(cleared.status, 'resolved');
  await assert.rejects(updateFeedback(`missing-${run}`, 'qa-admin', { status: 'resolved', reply: '', version: 1 }), { status: 404 });
});

test('feedback rate limits persist and overview counts reflect real service queries', async () => {
  for (let i = 0; i < 10; i++) await submitFeedback(limitedUser, input({ subject: `QA rate ${run} ${i}` }));
  await assert.rejects(submitFeedback(limitedUser, input()), { status: 429 });
  const overview = await adminOverview();
  for (const key of ['openFeedback', 'inProgressFeedback', 'resolvedFeedback', 'pendingPurchaseLinks', 'openProductReports'] as const)
    assert(Number.isInteger(overview[key]) && overview[key] >= 0);
  assert.equal(overview.api, 'ok');
  assert.equal(overview.database, 'ok');
});
