import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import {
  createMemberDirectoryHandler,
  createMemberDirectoryPage,
  isInvalidMemberDirectoryCursorError,
  nextMemberDirectoryCursor,
} from './member-directory';

function mockRequest(userId: string | null, query: Record<string, string> = {}) {
  return { userId, query } as unknown as Request;
}

function mockResponse() {
  let statusCode = 200;
  let body: unknown;
  const response = {
    status(code: number) {
      statusCode = code;
      return response;
    },
    json(value: unknown) {
      body = value;
      return response;
    },
  } as unknown as Response;
  return {
    response,
    get statusCode() { return statusCode; },
    get body() { return body; },
  };
}

test('member directory rejects anonymous requests without querying Clerk', async () => {
  let queried = false;
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
    getUserList: async () => {
      queried = true;
      return { data: [] };
    },
    onError: () => assert.fail('unexpected directory error'),
  });
  const response = mockResponse();

  await handler(mockRequest(null), response.response, () => {});

  assert.equal(response.statusCode, 401);
  assert.deepEqual(response.body, { error: 'Sign in to discover members.' });
  assert.equal(queried, false);
});

test('member directory identifies a deleted starting-after cursor and returns a restartable conflict', async () => {
  let logged = false;
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
    getUserList: async () => {
      throw {
        status: 404,
        errors: [{ code: 'resource_not_found' }],
      };
    },
    onError: () => { logged = true; },
  });
  const response = mockResponse();

  await handler(mockRequest('viewer', { cursor: 'deleted-member' }), response.response, () => {});

  assert.equal(response.statusCode, 409);
  assert.deepEqual(response.body, {
    code: 'INVALID_CURSOR',
    error: 'This member directory page is no longer available. Restart the directory.',
  });
  assert.equal(logged, false);
});

test('member directory leaves unrelated provider failures as retryable temporary errors', async () => {
  let logged = false;
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
    getUserList: async () => { throw { status: 500, errors: [{ code: 'api_error' }] }; },
    onError: () => { logged = true; },
  });
  const response = mockResponse();

  await handler(mockRequest('viewer', { cursor: 'existing-member' }), response.response, () => {});

  assert.equal(response.statusCode, 503);
  assert.deepEqual(response.body, { error: 'The member directory is temporarily unavailable.' });
  assert.equal(logged, true);
});

test('member directory only treats cursor-specific Clerk errors as invalid cursors', () => {
  assert.equal(isInvalidMemberDirectoryCursorError({
    status: 404,
    errors: [{ code: 'resource_not_found' }],
  }), true);
  assert.equal(isInvalidMemberDirectoryCursorError({
    status: 404,
    errors: [{ code: 'user_not_found', meta: { paramName: 'user_id' } }],
  }), false);
  assert.equal(isInvalidMemberDirectoryCursorError({
    status: 400,
    errors: [{ code: 'form_param_value_invalid', meta: { param_name: 'starting_after' } }],
  }), true);
  assert.equal(isInvalidMemberDirectoryCursorError(new Error('provider unavailable')), false);
});

test('member directory excludes the viewer and banned accounts and returns only public fields', async () => {
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
    getMutualFollowCounts: async (viewerId, memberIds) => {
      assert.equal(viewerId, 'viewer');
      assert.deepEqual(memberIds, ['public-1']);
      return { 'public-1': 2 };
    },
    getUserList: async () => ({
      data: [
        { id: 'viewer', firstName: 'Current', lastName: 'Member', banned: false },
        { id: 'banned', firstName: 'Banned', lastName: 'Member', banned: true },
        {
          id: 'public-1',
          firstName: 'Avery',
          lastName: 'Member',
          username: 'avery',
          imageUrl: 'https://example.com/avatar.png',
          banned: false,
          emailAddresses: [{ emailAddress: 'private@example.com' }],
          privateMetadata: { internalFlag: true },
        } as unknown as import('./member-directory').MemberDirectoryUser,
      ],
    }),
    onError: () => assert.fail('unexpected directory error'),
  });
  const response = mockResponse();

  await handler(mockRequest('viewer'), response.response, () => {});

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    members: [{
      id: 'public-1',
      name: 'Avery Member',
      handle: 'avery',
      avatar: 'https://example.com/avatar.png',
      mutualFollowCount: 2,
    }],
    nextCursor: null,
  });
  const body = response.body as { members: Array<Record<string, unknown>> };
  assert.deepEqual(Object.keys(body.members[0] ?? {}).sort(), ['avatar', 'handle', 'id', 'mutualFollowCount', 'name']);
});

test('member directory keeps browsing available and marks mutual counts unavailable when follow data fails', async () => {
  let logged = false;
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
    getUserList: async () => ({
      data: [{ id: 'public-1', firstName: 'Avery', username: 'avery', banned: false }],
    }),
    getMutualFollowCounts: async () => { throw new Error('follow store unavailable'); },
    onMutualFollowError: () => { logged = true; },
    onError: () => assert.fail('directory browsing should remain available'),
  });
  const response = mockResponse();

  await handler(mockRequest('viewer'), response.response, () => {});

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    members: [{
      id: 'public-1',
      name: 'Avery',
      handle: 'avery',
      avatar: '',
      mutualFollowCount: null,
    }],
    nextCursor: null,
  });
  assert.equal(logged, true);
});

test('member directory advances from the last provider result on a full page', () => {
  assert.equal(nextMemberDirectoryCursor(['member-1', 'member-2'], 2), 'member-2');
});

test('member directory continues after the last Clerk result when a new signup arrives', async () => {
  const account = (index: number) => ({
    id: `account-${String(index).padStart(3, '0')}`,
    firstName: `Member ${index}`,
    username: `member${index}`,
    banned: index === 99,
  });
  const providerUsers = Array.from({ length: 201 }, (_, index) => account(index));
  const requests: Array<{
    limit: number;
    orderBy: string;
    startingAfter?: string;
    query?: string;
  }> = [];
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
    getUserList: async options => {
      requests.push(options);
      if (!options.startingAfter) {
        const firstPage = providerUsers.slice(0, options.limit);
        providerUsers.unshift({
          id: 'new-signup',
          firstName: 'New Member',
          username: 'newmember',
          banned: false,
        });
        return { data: firstPage };
      }

      const cursorIndex = providerUsers.findIndex(user => user.id === options.startingAfter);
      assert.notEqual(cursorIndex, -1, 'the cursor must still identify the prior page boundary');
      return { data: providerUsers.slice(cursorIndex + 1, cursorIndex + 1 + options.limit) };
    },
    onError: () => assert.fail('unexpected directory error'),
  });
  const firstResponse = mockResponse();

  await handler(mockRequest('account-050', { q: 'Avery' }), firstResponse.response, () => {});

  assert.equal(firstResponse.statusCode, 200);
  const firstPage = firstResponse.body as {
    members: Array<{ id: string }>;
    nextCursor: string | null;
  };
  assert.equal(firstPage.nextCursor, 'account-099');
  assert.equal(firstPage.members.some(member => member.id === 'account-099'), false);
  assert.equal(firstPage.members.some(member => member.id === 'new-signup'), false);

  const secondResponse = mockResponse();
  await handler(mockRequest('account-050', {
    q: 'Avery',
    cursor: firstPage.nextCursor!,
  }), secondResponse.response, () => {});

  assert.equal(secondResponse.statusCode, 200);
  const secondPage = secondResponse.body as {
    members: Array<{ id: string }>;
    nextCursor: string | null;
  };
  assert.deepEqual(requests, [
    { limit: 100, orderBy: '-created_at', query: 'Avery' },
    { limit: 100, orderBy: '-created_at', startingAfter: 'account-099', query: 'Avery' },
  ]);
  assert.deepEqual(
    [...firstPage.members, ...secondPage.members].map(member => member.id),
    [
      ...Array.from({ length: 99 }, (_, index) => index)
        .filter(index => index !== 50)
        .map(index => `account-${String(index).padStart(3, '0')}`),
      ...Array.from({ length: 100 }, (_, index) => `account-${String(index + 100).padStart(3, '0')}`),
    ],
  );
  assert.equal(new Set([...firstPage.members, ...secondPage.members].map(member => member.id)).size, 198);
  assert.equal(secondPage.nextCursor, 'account-199');
});

test('member directory stops when the provider returns fewer results than the page size', () => {
  assert.equal(nextMemberDirectoryCursor(['member-1'], 2), null);
  assert.equal(nextMemberDirectoryCursor([], 2), null);
});

test('API directory response includes the provider cursor for the next page', () => {
  const page = createMemberDirectoryPage(
    [{ id: 'member-1', name: 'Avery Member', handle: 'avery', avatar: '', mutualFollowCount: 0 }],
    'clerk-user-100',
  );
  assert.equal(page.nextCursor, 'clerk-user-100');
  assert.equal(page.members[0]?.id, 'member-1');
});

test('API directory response returns a null cursor on the final page', () => {
  const page = createMemberDirectoryPage(
    [{ id: 'member-245', name: 'Last Member', handle: 'last', avatar: '', mutualFollowCount: null }],
    null,
  );
  assert.equal(page.nextCursor, null);
});
