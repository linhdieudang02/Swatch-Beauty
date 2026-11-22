import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemberDirectoryPage, nextMemberDirectoryCursor } from './member-directory';

test('member directory advances from the last provider result on a full page', () => {
  assert.equal(nextMemberDirectoryCursor(['member-1', 'member-2'], 2), 'member-2');
});

test('member directory stops when the provider returns fewer results than the page size', () => {
  assert.equal(nextMemberDirectoryCursor(['member-1'], 2), null);
  assert.equal(nextMemberDirectoryCursor([], 2), null);
});

test('API directory response includes the provider cursor for the next page', () => {
  const page = createMemberDirectoryPage(
    [{ id: 'member-1', name: 'Avery Member', handle: 'avery', avatar: '' }],
    'clerk-user-100',
  );
  assert.equal(page.nextCursor, 'clerk-user-100');
  assert.equal(page.members[0]?.id, 'member-1');
});

test('API directory response returns a null cursor on the final page', () => {
  const page = createMemberDirectoryPage(
    [{ id: 'member-245', name: 'Last Member', handle: 'last', avatar: '' }],
    null,
  );
  assert.equal(page.nextCursor, null);
});
