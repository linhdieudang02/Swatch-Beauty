import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { createMemberDirectoryHandler, createMemberDirectoryPage, nextMemberDirectoryCursor } from './member-directory';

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

test('member directory excludes the viewer and banned accounts and returns only public fields', async () => {
  const handler = createMemberDirectoryHandler({
    getViewerId: req => (req as Request & { userId: string | null }).userId,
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
    }],
    nextCursor: null,
  });
  const body = response.body as { members: Array<Record<string, unknown>> };
  assert.deepEqual(Object.keys(body.members[0] ?? {}).sort(), ['avatar', 'handle', 'id', 'name']);
});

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
