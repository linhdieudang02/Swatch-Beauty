import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemberDirectoryPage, nextMemberDirectoryOffset } from './member-directory';

test('member directory returns the next offset while more results remain', () => {
  assert.equal(nextMemberDirectoryOffset(0, 100, 245), 100);
  assert.equal(nextMemberDirectoryOffset(100, 100, 245), 200);
});

test('member directory has no next offset when the page reaches the end', () => {
  assert.equal(nextMemberDirectoryOffset(200, 45, 245), null);
  assert.equal(nextMemberDirectoryOffset(0, 0, 0), null);
});

test('API directory response includes a next offset for a multi-page result', () => {
  const page = createMemberDirectoryPage(
    [{ id: 'member-1', name: 'Avery Member', handle: 'avery', avatar: '' }],
    0,
    100,
    245,
  );
  assert.equal(page.nextOffset, 100);
  assert.equal(page.members[0]?.id, 'member-1');
});

test('API directory response returns a null next offset on the final page', () => {
  const page = createMemberDirectoryPage(
    [{ id: 'member-245', name: 'Last Member', handle: 'last', avatar: '' }],
    200,
    45,
    245,
  );
  assert.equal(page.nextOffset, null);
});
