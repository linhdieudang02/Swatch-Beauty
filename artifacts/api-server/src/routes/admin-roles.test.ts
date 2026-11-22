import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import express from 'express';
import { clerkClient } from '@clerk/express';
import { ListAdminRoleMembersResponse, UpdateAdminMemberRoleResponse } from '@workspace/api-zod';
import { eq } from 'drizzle-orm';
import { appRoleAudit, appRoleBootstrapTable, authAccess, authUser, db, pool } from '@workspace/db';
import adminRouter from './admin';
import { changeMemberRole, listRoleHistory, listRoleMembers } from '../lib/role-management';
import { logger } from '../lib/logger';

// All data, including last-admin tests, lives in a disposable schema. Never
// remove or edit the developer's real administrators to test this invariant.
const schema = `test_roles_${randomUUID().replaceAll('-', '')}`;
pool.options.options = `-c search_path=${schema}`;
const ids = { a: 'user_role_admin_a', b: 'user_role_admin_b', m: 'user_role_member', r: 'user_role_reviewer', u: 'user_role_unverified', d: 'user_role_developer' };
let server: Server;
let baseUrl: string;
let originalGetUser: PropertyDescriptor | undefined;
const originalOwner = process.env.SWATCH_ADMIN_EMAIL;
const originalGrant = process.env.SWATCH_ADMIN_GRANT_ID;
const email = (id: string) => `${id}@role-tests.example`;
const edit = (role: 'admin' | 'catalog_reviewer', grant: boolean, expectedRoles: string[]) =>
  ({ role, grant, expectedRoles, reason: 'Verified team assignment', confirmed: true as const });

before(async () => {
  process.env.SWATCH_ADMIN_EMAIL = 'unused-owner@role-tests.example';
  await pool.query(`CREATE SCHEMA "${schema}"`);
  for (const table of ['auth_user', 'auth_access', 'app_role_audit', 'app_role_bootstrap']) {
    await pool.query(`CREATE TABLE "${schema}"."${table}" (LIKE public."${table}" INCLUDING ALL)`);
  }
  await db.insert(authUser).values(Object.values(ids).map(id => ({
    id, name: `Role test ${id}`, email: email(id), emailVerified: id !== ids.u,
  })));
  await db.insert(authAccess).values([
    { userId: ids.a, roles: ['admin'] }, { userId: ids.b, roles: ['admin'] },
    { userId: ids.m, roles: [] }, { userId: ids.r, roles: ['catalog_reviewer'] },
    { userId: ids.u, roles: [] }, { userId: ids.d, roles: ['developer'] },
  ]);
  originalGetUser = Object.getOwnPropertyDescriptor(clerkClient.users, 'getUser');
  Object.defineProperty(clerkClient.users, 'getUser', {
    configurable: true,
    value: async (id: string) => ({
      id, firstName: 'Role test', lastName: id, imageUrl: '', username: null,
      // Deliberately claims admin in metadata: existing DB rows still win.
      publicMetadata: { roles: ['admin'] },
      primaryEmailAddress: { emailAddress: email(id), verification: { status: id === ids.u ? 'unverified' : 'verified' } },
    }),
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.log = logger; next(); });
  app.use(adminRouter);
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) await new Promise<void>(resolve => server.close(() => resolve()));
  if (originalGetUser) Object.defineProperty(clerkClient.users, 'getUser', originalGetUser);
  else delete (clerkClient.users as unknown as Record<string, unknown>).getUser;
  if (originalOwner === undefined) delete process.env.SWATCH_ADMIN_EMAIL;
  else process.env.SWATCH_ADMIN_EMAIL = originalOwner;
  if (originalGrant === undefined) delete process.env.SWATCH_ADMIN_GRANT_ID;
  else process.env.SWATCH_ADMIN_GRANT_ID = originalGrant;
  await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
  await pool.end();
});

async function request(path: string, userId: string | null, body?: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: body === undefined ? 'GET' : 'PATCH',
    headers: { ...(userId ? { 'x-test-user': userId } : {}), 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function roles(id: string) {
  const [row] = await db.select().from(authAccess).where(eq(authAccess.userId, id));
  return row?.roles ?? [];
}

test('all role endpoints reject anonymous, ordinary, reviewer and unverified callers', async () => {
  for (const [actor, status] of [[null, 401], [ids.m, 403], [ids.r, 403], [ids.u, 401]] as const) {
    for (const path of ['/admin/role-members', '/admin/role-history']) {
      const response = await request(path, actor);
      assert.equal(response.status, status);
      assert.equal(response.headers.get('cache-control'), 'no-store');
    }
    assert.equal((await request(`/admin/role-members/${ids.m}`, actor, edit('admin', true, []))).status, status);
  }
  assert.deepEqual(await roles(ids.m), []);
});

test('verified search supports names, email and ID, hides unverified accounts and escapes wildcard searches', async () => {
  for (const query of ['role_member', email(ids.m), ids.m.toUpperCase()]) {
    const response = await request(`/admin/role-members?query=${encodeURIComponent(query)}`, ids.a);
    assert.equal(response.status, 200);
    const page = ListAdminRoleMembersResponse.parse(await response.json());
    assert.equal(page.actorId, ids.a);
    assert(page.members.some((row: { id: string }) => row.id === ids.m));
    assert(!page.members.some((row: { id: string }) => row.id === ids.u));
  }
  assert.equal((await listRoleMembers(ids.a, '%')).members.length, 0);
  assert.equal((await request('/admin/role-members?offset=-1', ids.a)).status, 400);
  assert.equal((await request('/admin/role-members?query[x]=y', ids.a)).status, 400);
  assert.equal((await request('/admin/role-history?offset=1.5', ids.a)).status, 400);
});

test('grants and revocations preserve unrelated roles and record immutable before/after audit history', async () => {
  await db.update(authAccess).set({ roles: ['developer', 'future_role'] }).where(eq(authAccess.userId, ids.d));
  await db.insert(appRoleBootstrapTable).values({ key: 'existing-owner-grant', userId: ids.a });
  const ledgerBefore = await db.select().from(appRoleBootstrapTable);
  const grant = await request(`/admin/role-members/${ids.d}`, ids.a, edit('catalog_reviewer', true, ['developer', 'future_role']));
  assert.equal(grant.status, 200);
  assert.deepEqual(UpdateAdminMemberRoleResponse.parse(await grant.json()).roles, ['developer', 'future_role', 'catalog_reviewer']);
  const revoke = await request(`/admin/role-members/${ids.d}`, ids.a, edit('catalog_reviewer', false, ['developer', 'future_role', 'catalog_reviewer']));
  assert.equal(revoke.status, 200);
  assert.deepEqual(await roles(ids.d), ['developer', 'future_role']);
  const history = await listRoleHistory();
  assert.equal(history.length, 2);
  const entry = history.find(row => !row.grant)!;
  assert.equal(entry.actorId, ids.a);
  assert.equal(entry.targetId, ids.d);
  assert.equal(entry.reason, 'Verified team assignment');
  assert.deepEqual(entry.beforeRoles, ['developer', 'future_role', 'catalog_reviewer']);
  assert.deepEqual(entry.afterRoles, ['developer', 'future_role']);
  await db.update(authUser).set({ name: 'Renamed member' }).where(eq(authUser.id, ids.d));
  assert.equal((await listRoleHistory()).find(row => row.id === entry.id)?.targetName, entry.targetName);
  assert.deepEqual(await db.select().from(appRoleBootstrapTable), ledgerBefore);
});

test('rejects self grants, unknown roles, unconfirmed changes, blank reasons, extra claims, unverified targets and stale writes', async () => {
  const initial = (await listRoleHistory()).length;
  assert.equal((await request(`/admin/role-members/${ids.a}`, ids.a, edit('catalog_reviewer', true, ['admin']))).status, 403);
  for (const changes of [
    { role: 'developer' }, { confirmed: false }, { reason: '   ' }, { roles: ['admin'] }, { actorId: ids.a },
    { grant: 'true' }, { expectedRoles: 'admin' }, { reason: 'x'.repeat(1001) },
  ]) {
    assert.equal((await request(`/admin/role-members/${ids.m}`, ids.a, { ...edit('admin', true, []), ...changes })).status, 400);
  }
  assert.equal((await request(`/admin/role-members/${ids.u}`, ids.a, edit('admin', true, []))).status, 404);
  assert.equal((await request('/admin/role-members/missing', ids.a, edit('admin', true, []))).status, 404);
  assert.equal((await request(`/admin/role-members/${ids.m}`, ids.a, edit('admin', true, ['catalog_reviewer']))).status, 409);
  assert.equal((await listRoleHistory()).length, initial);
  assert.deepEqual(await roles(ids.m), []);
});

test('admin assignment works, stale concurrent role changes do not overwrite one another', async () => {
  const results = await Promise.all([
    request(`/admin/role-members/${ids.m}`, ids.a, edit('admin', true, [])),
    request(`/admin/role-members/${ids.m}`, ids.b, edit('catalog_reviewer', true, [])),
  ]);
  assert.deepEqual(results.map(row => row.status).sort(), [200, 409]);
  const current = await roles(ids.m);
  assert.equal(current.length, 1);
  assert.equal((await request(`/admin/role-members/${ids.m}`, ids.a, edit(current[0] as 'admin' | 'catalog_reviewer', false, current))).status, 200);
  assert.deepEqual(await roles(ids.m), []);
});

test('last-admin protection includes concurrent self revocations; developers do not replace the last explicit admin', async () => {
  const results = await Promise.all([
    request(`/admin/role-members/${ids.a}`, ids.a, edit('admin', false, ['admin'])),
    request(`/admin/role-members/${ids.b}`, ids.b, edit('admin', false, ['admin'])),
  ]);
  assert.deepEqual(results.map(row => row.status).sort(), [200, 409]);
  const remaining = (await roles(ids.a)).includes('admin') ? ids.a : ids.b;
  const removed = remaining === ids.a ? ids.b : ids.a;
  assert.equal((await request(`/admin/role-members/${remaining}`, ids.d, edit('admin', false, ['admin']))).status, 409);
  await assert.rejects(changeMemberRole(removed, ids.m, edit('admin', true, [])), { status: 403 });
  assert.deepEqual(await roles(remaining), ['admin']);
});

test('audit insertion failure rolls back the role change', async () => {
  const remaining = (await roles(ids.a)).includes('admin') ? ids.a : ids.b;
  // A transactional check constraint simulates the audit store rejecting a write.
  await pool.query(`ALTER TABLE "${schema}".app_role_audit ADD CONSTRAINT test_audit_failure CHECK (reason <> 'reject audit')`);
  try {
    await assert.rejects(changeMemberRole(remaining, ids.m, { ...edit('admin', true, []), reason: 'reject audit' }));
    assert.deepEqual(await roles(ids.m), []);
    assert(!(await db.select().from(appRoleAudit)).some(row => row.reason === 'reject audit'));
  } finally {
    await pool.query(`ALTER TABLE "${schema}".app_role_audit DROP CONSTRAINT test_audit_failure`);
  }
});

test('configured legacy owners use canonical app identity and explicit grants never reset their bootstrap ledger', async () => {
  const legacyId = 'legacy-role-owner';
  const clerkId = 'user_role_legacy_owner';
  process.env.SWATCH_ADMIN_EMAIL = email(clerkId);
  process.env.SWATCH_ADMIN_GRANT_ID = 'isolated-test-grant';
  await db.insert(authUser).values({ id: legacyId, name: 'Legacy owner', email: email(clerkId), emailVerified: true });
  const pageResponse = await request('/admin/role-members', clerkId);
  assert.equal(pageResponse.status, 200);
  assert.equal(ListAdminRoleMembersResponse.parse(await pageResponse.json()).actorId, legacyId);
  const ledgerBefore = await db.select().from(appRoleBootstrapTable);
  assert.equal((await request(`/admin/role-members/${legacyId}`, clerkId, edit('catalog_reviewer', true, await roles(legacyId)))).status, 403);
  assert.equal((await request(`/admin/role-members/${ids.m}`, clerkId, edit('catalog_reviewer', true, []))).status, 200);
  assert.equal((await listRoleHistory()).find(row => row.targetId === ids.m && row.grant && row.role === 'catalog_reviewer')?.actorId, legacyId);
  assert.deepEqual(await db.select().from(appRoleBootstrapTable), ledgerBefore);
});

test('member and audit pagination expose subsequent pages without dropping entries', async () => {
  await db.insert(authUser).values(Array.from({ length: 28 }, (_, i) => ({
    id: `pagination_${i}`, name: `Pagination fixture ${String(i).padStart(2, '0')}`,
    email: `pagination_${i}@role-tests.example`, emailVerified: true,
  })));
  const first = await listRoleMembers(ids.a, 'Pagination fixture');
  const second = await listRoleMembers(ids.a, 'Pagination fixture', 25);
  assert.equal(first.members.length, 25);
  assert.equal(first.hasMore, true);
  assert.equal(second.members.length, 3);
  assert.equal(second.hasMore, false);
  assert.equal(new Set([...first.members, ...second.members].map(row => row.id)).size, 28);
  await db.insert(appRoleAudit).values(Array.from({ length: 28 }, (_, i) => ({
    id: `pagination_audit_${i}`, actorId: ids.a, actorName: 'Admin fixture',
    targetId: ids.m, targetName: 'Member fixture', role: 'catalog_reviewer' as const,
    grant: i % 2 === 0, beforeRoles: [], afterRoles: [], reason: 'Audit pagination fixture',
    createdAt: new Date(Date.now() + i * 1000 + 60000),
  })));
  const historyFirst = await listRoleHistory();
  const historySecond = await listRoleHistory(25);
  assert.equal(historyFirst.length, 25);
  assert(historySecond.length >= 3);
  assert.equal(new Set([...historyFirst, ...historySecond].map(row => row.id)).size, historyFirst.length + historySecond.length);
});
