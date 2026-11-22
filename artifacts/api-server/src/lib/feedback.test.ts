import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, authUser, authAccess, feedbackTable as feedback, appRoleBootstrapTable as grants } from '@workspace/db';
import { SubmitFeedbackBody, UpdateAdminFeedbackBody } from '@workspace/api-zod';
import { appPermissions } from './app-permissions';
import { canBindLegacyOwner, grantConfiguredOwner, verifiedOwnerEmail } from './owner-bootstrap';
import { adminOverview, cleanFeedback, listAdminFeedback, listMyFeedback, submitFeedback, updateFeedback } from './feedback';

const run = randomUUID();
const userA = `qa-feedback-a-${run}`, userB = `qa-feedback-b-${run}`, limitedUser = `qa-feedback-limit-${run}`;
const ownerId = `qa-bootstrap-${run}`;
const input = (extra = {}) => ({ requestId: randomUUID(), kind: 'help' as const, subject: `QA support ${run}`, message: 'Please help with a shelf.', ...extra });
after(async () => {
  await db.delete(feedback).where(inArray(feedback.userId, [userA, userB, limitedUser]));
  await db.delete(grants).where(eq(grants.userId, ownerId));
  await db.delete(authUser).where(eq(authUser.id, ownerId));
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

test('legacy owner binding requires the configured verified email and never binds another Clerk account', () => {
  const account = { email: 'owner@example.com', emailVerified: true };
  assert(canBindLegacyOwner('legacy-id', account, account.email));
  assert(!canBindLegacyOwner('legacy-id', { ...account, emailVerified: false }, account.email));
  assert(!canBindLegacyOwner('legacy-id', account, 'other@example.com'));
  assert(!canBindLegacyOwner('legacy-id', account, ''));
  assert(!canBindLegacyOwner('user_another-clerk-account', account, account.email));
});

test('initial owner grant requires a verified configured email and never re-grants revoked permissions', async () => {
  const email = `owner-${run}@example.com`;
  type User = Parameters<typeof grantConfiguredOwner>[0];
  const user: User = { id: ownerId, email, emailVerified: true };
  await db.insert(authUser).values({ ...user, name: 'QA account' });
  await db.insert(authAccess).values({ userId: ownerId, roles: ['catalog_reviewer'] });
  assert(verifiedOwnerEmail(user, ` ${email.toUpperCase()} `));
  assert(!verifiedOwnerEmail({ ...user, emailVerified: false }, email));
  await grantConfiguredOwner(user, 'other@example.com');
  let [access] = await db.select().from(authAccess).where(eq(authAccess.userId, ownerId));
  assert(!appPermissions(access).canAdmin);
  await Promise.all([grantConfiguredOwner(user, email), grantConfiguredOwner(user, email)]);
  [access] = await db.select().from(authAccess).where(eq(authAccess.userId, ownerId));
  assert(appPermissions(access).canAdmin);
  assert.equal(appPermissions(access).canDevelop, process.env.SWATCH_ADMIN_ROLES !== 'admin');
  assert(appPermissions(access).roles.includes('catalog_reviewer'));
  await db.update(authAccess).set({ roles: [] }).where(eq(authAccess.userId, ownerId));
  await grantConfiguredOwner(user, email);
  [access] = await db.select().from(authAccess).where(eq(authAccess.userId, ownerId));
  assert(!appPermissions(access).canAdmin);
  await grantConfiguredOwner(user, email, 'explicit-moderation-admin-grant');
  [access] = await db.select().from(authAccess).where(eq(authAccess.userId, ownerId));
  assert(appPermissions(access).canAdmin);
  const ledger = await db.select().from(grants).where(eq(grants.userId, ownerId));
  assert.equal(ledger.length, 2, 'A new explicit grant must preserve the previous grant ledger');
  await db.update(authAccess).set({ roles: [] }).where(eq(authAccess.userId, ownerId));
  await grantConfiguredOwner(user, email, 'explicit-moderation-admin-grant');
  [access] = await db.select().from(authAccess).where(eq(authAccess.userId, ownerId));
  assert(!appPermissions(access).canAdmin, 'Revocation must persist even for the new explicit grant');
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
