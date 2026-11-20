import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLegacyAccount } from './migrate-auth.mjs';

const account = patch => ({
  id: 'legacy-stable-subject',
  primary_email_address_id: 'primary',
  email_addresses: [
    { id: 'primary', email_address: 'OWNER@EXAMPLE.COM', verification: { status: 'verified' } },
    { id: 'secondary', email_address: 'other@example.com', verification: { status: 'verified' } },
  ],
  first_name: 'Test', last_name: 'Account',
  public_metadata: { role: 'catalog_reviewer', roles: ['admin', 'developer', 'unknown'] },
  unsafe_metadata: { roles: ['admin'] },
  created_at: 1000,
  ...patch,
});
test('keeps original subject and only the primary email', () => {
  const user = normalizeLegacyAccount(account());
  assert.equal(user.id, 'legacy-stable-subject');
  assert.equal(user.email, 'owner@example.com');
  assert.equal(user.emailVerified, true);
  assert.deepEqual(user.roles, ['admin', 'developer', 'catalog_reviewer']);
});
test('ignores unsafe metadata and unsupported roles', () => {
  assert.deepEqual(normalizeLegacyAccount(account({ public_metadata: { role: 'owner', roles: ['root'] } })).roles, []);
});
test('does not promote an unverified primary from a verified secondary', () => {
  const input = account();
  input.email_addresses[0].verification.status = 'unverified';
  assert.equal(normalizeLegacyAccount(input).emailVerified, false);
});
test('missing primary refuses implicit matching or reassignment', () => {
  assert.throws(() => normalizeLegacyAccount(account({ primary_email_address_id: 'absent' })));
});
