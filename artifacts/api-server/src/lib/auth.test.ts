import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { db, pool, authUser, authAccess, authVerification } from '@workspace/db';
import { createSwatchAuth, authOrigins } from './auth';
import { getAuth, sessionMiddleware } from '../middlewares/auth';
import { verifiedAppAccess } from './better-auth-app-access';
import { emailDeliveryScope } from './auth-email';

const run = randomUUID();
const createdIds: string[] = [];
const messages: { to: string; url: string; kind: 'verify' | 'reset' }[] = [];
const service = createSwatchAuth(async (to, url, kind) => { messages.push({ to, url, kind }); });
const origin = authOrigins[0];
const password = `QA-only-${randomUUID()}`;
const nextPassword = `QA-next-${randomUUID()}`;
const email = `qa-auth-${run}@example.com`;
let requestNumber = 0;
after(async () => {
  if (createdIds.length) {
    await db.delete(authVerification).where(inArray(authVerification.value, createdIds));
    await db.delete(authUser).where(inArray(authUser.id, createdIds));
  }
  await pool.end();
});
async function request(path: string, body?: Record<string, unknown>, cookie?: string, ip?: string) {
  return emailDeliveryScope.run({ failed: false }, () => service.handler(new globalThis.Request(`${origin}/api/auth${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: origin, 'Content-Type': 'application/json', 'X-Forwarded-For': ip || `192.0.2.${++requestNumber}`,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })));
}
function cookieFrom(response: globalThis.Response) {
  const cookie = response.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('__Secure-swatch.session_token=')).join('; ');
  assert(cookie, 'Successful login sets a secure session cookie');
  return cookie;
}
function lastMessage(kind: 'verify' | 'reset', to = email) {
  const message = messages.filter(m => m.kind === kind && m.to === to).at(-1);
  assert(message, 'The expected email callback was called');
  return message;
}
function resetToken(to = email) {
  return new URL(lastMessage('reset', to).url).pathname.split('/').at(-1)!;
}
async function appRequest(cookie: string, method = 'GET', requestOrigin: string | null = origin) {
  const req = {
    method, headers: { cookie, ...(requestOrigin ? { origin: requestOrigin } : {}) },
    log: { error() {} },
  } as unknown as Request;
  let status = 200, proceeded = false;
  const res = { status(code: number) { status = code; return this; }, json() {} } as unknown as Response;
  await sessionMiddleware(req, res, () => { proceeded = true; });
  return { req, status, proceeded };
}

test('verified registration, stable identity recovery, revoked sessions, and server-only permissions', async t => {
  let id: string, cookie: string;
  await t.test('registration ignores role and verification claims and issues no unverified session', async () => {
    const response = await request('/sign-up/email', {
      name: 'QA account', email, password, emailVerified: true, role: 'admin', roles: ['admin', 'developer'],
      callbackURL: `${origin}/verify-email?verified=1`,
    });
    assert.equal(response.status, 200);
    const body = await response.json() as { user: { id: string }; token: string | null };
    id = body.user.id;
    createdIds.push(id);
    assert.equal(body.token, null);
    const [saved] = await db.select().from(authUser).where(eq(authUser.id, id));
    assert.equal(saved.emailVerified, false);
    assert.equal((await request('/sign-in/email', { email, password })).status, 403);
  });
  await t.test('verification, login, and private APIs agree on one identity', async () => {
    const verified = await service.handler(new globalThis.Request(lastMessage('verify').url));
    assert.equal(verified.status, 302);
    const signin = await request('/sign-in/email', { email, password });
    assert.equal(signin.status, 200);
    const setCookie = signin.headers.getSetCookie().join(';');
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    cookie = cookieFrom(signin);
    const session = await (await request('/get-session', undefined, cookie)).json() as { user: { id: string } };
    assert.equal(session.user.id, id);
    const app = await appRequest(cookie);
    assert(app.proceeded);
    assert.equal(getAuth(app.req).userId, id);
    const access = await verifiedAppAccess(app.req);
    assert.equal(access.access.canAdmin, false);
    assert.equal(access.access.canReview, false);
    await db.insert(authAccess).values({ userId: id, roles: ['catalog_reviewer'] });
    assert.equal((await verifiedAppAccess(app.req)).access.canReview, true);
    await db.update(authAccess).set({ roles: [] }).where(eq(authAccess.userId, id));
    assert.equal((await verifiedAppAccess(app.req)).access.canReview, false);
  });
  await t.test('forged sessions, hostile origins, and open redirects fail closed', async () => {
    const forged = await appRequest('__Secure-swatch.session_token=forged');
    assert.equal(getAuth(forged.req).userId, null);
    assert.equal((await appRequest(cookie, 'POST', 'https://evil.example.com')).status, 403);
    assert.equal((await appRequest(cookie, 'POST', null)).status, 403);
    assert.equal((await request('/request-password-reset', { email, redirectTo: 'https://evil.example.com/reset' })).status, 403);
    assert.equal((await request('/update-user', { roles: ['admin'], role: 'admin' }, cookie)).status, 400);
  });
  await t.test('password recovery revokes sessions and consumes single-use tokens', async () => {
    const reset = await request('/request-password-reset', { email, redirectTo: `${origin}/reset-password` });
    assert.equal(reset.status, 200);
    const token = resetToken();
    assert.equal((await request('/reset-password', { token, newPassword: nextPassword })).status, 200);
    assert.equal(await (await request('/get-session', undefined, cookie)).json(), null);
    assert.equal((await request('/reset-password', { token, newPassword: password })).status, 400);
    assert.equal((await request('/sign-in/email', { email, password })).status, 401);
    const signin = await request('/sign-in/email', { email, password: nextPassword });
    assert.equal(signin.status, 200);
    cookie = cookieFrom(signin);
    assert.equal((await request('/sign-out', {}, cookie)).status, 200);
    assert.equal(await (await request('/get-session', undefined, cookie)).json(), null);
    const unknown = await request('/request-password-reset', { email: `unknown-${run}@example.com`, redirectTo: `${origin}/reset-password` });
    assert.equal(unknown.status, 200);
    assert.equal(messages.some(m => m.to.startsWith('unknown-')), false);
  });
  await t.test('imported users set a password without changing ID, browser key, or private references', async () => {
    const legacyId = `qa-legacy-${run}`, legacyEmail = `qa-legacy-${run}@example.com`;
    createdIds.push(legacyId);
    await db.insert(authUser).values({ id: legacyId, name: 'Legacy QA', email: legacyEmail, emailVerified: true });
    await db.insert(authAccess).values({ userId: legacyId, roles: ['developer'] });
    const oldBrowserKey = `swatch:v1:account:${legacyId}`;
    const reset = await request('/request-password-reset', { email: legacyEmail, redirectTo: `${origin}/reset-password` });
    assert.equal(reset.status, 200);
    assert.equal((await request('/reset-password', { token: resetToken(legacyEmail), newPassword: password })).status, 200);
    const signin = await request('/sign-in/email', { email: legacyEmail, password });
    assert.equal(signin.status, 200);
    const session = await (await request('/get-session', undefined, cookieFrom(signin))).json() as { user: { id: string } };
    assert.equal(`swatch:v1:account:${session.user.id}`, oldBrowserKey);
    const app = await appRequest(cookieFrom(signin));
    assert.equal((await verifiedAppAccess(app.req)).access.canDevelop, true);
  });
  await t.test('expired reset tokens cannot set a password', async () => {
    assert.equal((await request('/request-password-reset', { email, redirectTo: `${origin}/reset-password` })).status, 200);
    const token = resetToken();
    await db.update(authVerification).set({ expiresAt: new Date(0) }).where(eq(authVerification.value, id));
    assert.equal((await request('/reset-password', { token, newPassword: password })).status, 400);
  });
  await t.test('email recovery is rate limited per requester', async () => {
    const body = { email: `unknown-${run}@example.com`, redirectTo: `${origin}/reset-password` };
    for (let i = 0; i < 3; i++) assert.equal((await request('/request-password-reset', body, undefined, '198.51.100.25')).status, 200);
    assert.equal((await request('/request-password-reset', body, undefined, '198.51.100.25')).status, 429);
  });
  await t.test('email-provider failures are explicit even after account creation commits', async () => {
    const failureEmail = `qa-mail-failure-${run}@example.com`;
    const failingService = createSwatchAuth(async () => { throw new Error('Simulated provider failure'); });
    const response = await emailDeliveryScope.run({ failed: false }, () => failingService.handler(new globalThis.Request(`${origin}/api/auth/sign-up/email`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Forwarded-For': '198.51.100.27' },
      body: JSON.stringify({ name: 'QA mail failure', email: failureEmail, password }),
    })));
    const [saved] = await db.select({ id: authUser.id }).from(authUser).where(eq(authUser.email, failureEmail));
    if (saved) createdIds.push(saved.id);
    assert.equal(response.status, 503);
    assert.equal((await response.json() as { code: string }).code, 'EMAIL_DELIVERY_UNAVAILABLE');
  });
});
