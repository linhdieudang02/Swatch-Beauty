import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import express from 'express';
import { clerkClient } from '@clerk/express';
import { and, eq, inArray, or } from 'drizzle-orm';
import {
  db,
  memberBlocksTable,
  memberFollowsTable,
  memberProfilesTable,
  pool,
} from '@workspace/db';
import memberSocialRouter from './member-social';

const run = randomUUID();
const blockerId = `blocker-${run}`;
const blockedId = `blocked-${run}`;
const viewerId = `viewer-${run}`;
const mutualCandidateId = `mutual-candidate-${run}`;
const mutualCommonId = `mutual-common-${run}`;
const anonymousBlockerId = `anonymous-blocker-${run}`;
const anonymousBlockedId = `anonymous-blocked-${run}`;
const anonymousUnblockerId = `anonymous-unblocker-${run}`;
const anonymousUnblockedId = `anonymous-unblocked-${run}`;
const anonymousFollowerId = `anonymous-follower-${run}`;
const anonymousFollowTargetId = `anonymous-follow-target-${run}`;
const anonymousUnfollowerId = `anonymous-unfollower-${run}`;
const anonymousUnfollowTargetId = `anonymous-unfollow-target-${run}`;
const selfBlockerId = `self-blocker-${run}`;
const memberIds = [
  blockerId, blockedId, viewerId, mutualCandidateId, mutualCommonId,
  anonymousBlockerId, anonymousBlockedId, anonymousUnblockerId, anonymousUnblockedId,
  anonymousFollowerId, anonymousFollowTargetId, anonymousUnfollowerId, anonymousUnfollowTargetId,
  selfBlockerId,
];
let server: Server;
let baseUrl: string;
let originalGetUser: PropertyDescriptor | undefined;
let originalGetUserList: PropertyDescriptor | undefined;

const app = express();
app.use(express.json());
app.use(memberSocialRouter);

before(async () => {
  originalGetUser = Object.getOwnPropertyDescriptor(clerkClient.users, 'getUser');
  originalGetUserList = Object.getOwnPropertyDescriptor(clerkClient.users, 'getUserList');
  Object.defineProperty(clerkClient.users, 'getUser', {
    configurable: true,
    value: async (id: string) => ({
      id,
      firstName: 'Test',
      lastName: 'Member',
      username: `member-${id.slice(-8)}`,
      imageUrl: '',
    }),
  });
  server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server?.listening) {
    await new Promise<void>((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve());
    });
  }
  await db.delete(memberFollowsTable).where(or(
    inArray(memberFollowsTable.followerId, memberIds),
    inArray(memberFollowsTable.followedId, memberIds),
  ));
  await db.delete(memberBlocksTable).where(or(
    inArray(memberBlocksTable.blockerId, memberIds),
    inArray(memberBlocksTable.blockedId, memberIds),
  ));
  await db.delete(memberProfilesTable).where(inArray(memberProfilesTable.id, memberIds));
  if (originalGetUser) Object.defineProperty(clerkClient.users, 'getUser', originalGetUser);
  else delete (clerkClient.users as unknown as Record<string, unknown>).getUser;
  if (originalGetUserList) Object.defineProperty(clerkClient.users, 'getUserList', originalGetUserList);
  else delete (clerkClient.users as unknown as Record<string, unknown>).getUserList;
  await pool.end();
});

async function request(path: string, userId: string | null, method = 'GET') {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(userId ? { 'x-test-user': userId } : {}),
      ...(method !== 'GET' ? { 'content-type': 'application/json' } : {}),
    },
  });
}

test('blocking removes both follow directions, prevents either side following, and unblocking does not restore them', async () => {
  await db.insert(memberProfilesTable).values(memberIds.map(id => ({
    id,
    name: 'Test member',
    handle: `test-${id.slice(-8)}`,
    avatar: '',
  })));
  await db.insert(memberFollowsTable).values([
    { followerId: blockerId, followedId: blockedId },
    { followerId: blockedId, followedId: blockerId },
  ]);

  const blockResponse = await request(`/members/${blockerId}/blocks/${blockedId}`, blockerId, 'PUT');
  assert.equal(blockResponse.status, 200);
  assert.deepEqual(await blockResponse.json(), { blocked: true });
  assert.deepEqual(await db.select().from(memberFollowsTable).where(or(
    and(eq(memberFollowsTable.followerId, blockerId), eq(memberFollowsTable.followedId, blockedId)),
    and(eq(memberFollowsTable.followerId, blockedId), eq(memberFollowsTable.followedId, blockerId)),
  )), []);

  const blockedFollowingBlocker = await request(`/members/${blockerId}/follow`, blockedId, 'PUT');
  assert.equal(blockedFollowingBlocker.status, 403);
  const blockerFollowingBlocked = await request(`/members/${blockedId}/follow`, blockerId, 'PUT');
  assert.equal(blockerFollowingBlocked.status, 403);

  const unblockResponse = await request(`/members/${blockerId}/blocks/${blockedId}`, blockerId, 'DELETE');
  assert.equal(unblockResponse.status, 200);
  assert.deepEqual(await unblockResponse.json(), { blocked: false });
  assert.deepEqual(await db.select().from(memberFollowsTable).where(or(
    and(eq(memberFollowsTable.followerId, blockerId), eq(memberFollowsTable.followedId, blockedId)),
    and(eq(memberFollowsTable.followerId, blockedId), eq(memberFollowsTable.followedId, blockerId)),
  )), []);
});

test('anonymous block and unblock requests return 401 without changing block rows', async () => {
  await db.insert(memberBlocksTable).values({
    blockerId: anonymousUnblockerId,
    blockedId: anonymousUnblockedId,
  });

  const anonymousBlockResponse = await request(
    `/members/${anonymousBlockerId}/blocks/${anonymousBlockedId}`,
    null,
    'PUT',
  );
  assert.equal(anonymousBlockResponse.status, 401);
  assert.deepEqual(await db.select().from(memberBlocksTable).where(and(
    eq(memberBlocksTable.blockerId, anonymousBlockerId),
    eq(memberBlocksTable.blockedId, anonymousBlockedId),
  )), []);

  const anonymousUnblockResponse = await request(
    `/members/${anonymousUnblockerId}/blocks/${anonymousUnblockedId}`,
    null,
    'DELETE',
  );
  assert.equal(anonymousUnblockResponse.status, 401);
  assert.equal((await db.select().from(memberBlocksTable).where(and(
    eq(memberBlocksTable.blockerId, anonymousUnblockerId),
    eq(memberBlocksTable.blockedId, anonymousUnblockedId),
  ))).length, 1);
});

test('anonymous follow and unfollow requests return 401 without changing follow rows', async () => {
  await db.insert(memberFollowsTable).values({
    followerId: anonymousUnfollowerId,
    followedId: anonymousUnfollowTargetId,
  });

  const anonymousFollowResponse = await request(
    `/members/${anonymousFollowTargetId}/follow`,
    null,
    'PUT',
  );
  assert.equal(anonymousFollowResponse.status, 401);
  assert.deepEqual(await db.select().from(memberFollowsTable).where(and(
    eq(memberFollowsTable.followerId, anonymousFollowerId),
    eq(memberFollowsTable.followedId, anonymousFollowTargetId),
  )), []);

  const anonymousUnfollowResponse = await request(
    `/members/${anonymousUnfollowTargetId}/follow`,
    null,
    'DELETE',
  );
  assert.equal(anonymousUnfollowResponse.status, 401);
  assert.equal((await db.select().from(memberFollowsTable).where(and(
    eq(memberFollowsTable.followerId, anonymousUnfollowerId),
    eq(memberFollowsTable.followedId, anonymousUnfollowTargetId),
  ))).length, 1);
});

test('members cannot block their own profile', async () => {
  const response = await request(
    `/members/${selfBlockerId}/blocks/${selfBlockerId}`,
    selfBlockerId,
    'PUT',
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await db.select().from(memberBlocksTable).where(and(
    eq(memberBlocksTable.blockerId, selfBlockerId),
    eq(memberBlocksTable.blockedId, selfBlockerId),
  )), []);
});

test('only the profile owner can change their block list, and only they can read it', async () => {
  const otherViewerBlock = await request(`/members/${viewerId}/blocks/${blockedId}`, blockerId, 'PUT');
  assert.equal(otherViewerBlock.status, 403);
  const ownerBlock = await request(`/members/${blockerId}/blocks/${blockedId}`, blockerId, 'PUT');
  assert.equal(ownerBlock.status, 200);

  const otherViewerUnblock = await request(`/members/${blockerId}/blocks/${blockedId}`, viewerId, 'DELETE');
  assert.equal(otherViewerUnblock.status, 403);
  assert.equal((await db.select().from(memberBlocksTable).where(and(
    eq(memberBlocksTable.blockerId, blockerId),
    eq(memberBlocksTable.blockedId, blockedId),
  ))).length, 1);

  const ownerSocialResponse = await request(`/members/${blockerId}/social`, blockerId);
  assert.equal(ownerSocialResponse.status, 200);
  const ownerSocial = await ownerSocialResponse.json() as { blocked: Array<{ id: string }> };
  assert.deepEqual(ownerSocial.blocked.map(member => member.id), [blockedId]);

  const viewerSocialResponse = await request(`/members/${blockerId}/social`, viewerId);
  assert.equal(viewerSocialResponse.status, 200);
  const viewerSocial = await viewerSocialResponse.json() as { blocked: Array<{ id: string }> };
  assert.deepEqual(viewerSocial.blocked, []);
});

test('directory returns only each signed-in viewer’s mutual-follow count', async () => {
  await db.insert(memberFollowsTable).values([
    { followerId: blockerId, followedId: mutualCommonId },
    { followerId: mutualCandidateId, followedId: mutualCommonId },
  ]);
  Object.defineProperty(clerkClient.users, 'getUserList', {
    configurable: true,
    value: async () => ({
      data: memberIds.map(id => ({
        id,
        firstName: 'Test',
        lastName: 'Member',
        username: `member-${id.slice(-8)}`,
        imageUrl: '',
        banned: false,
      })),
    }),
  });

  const viewerResponse = await request('/members', blockerId);
  assert.equal(viewerResponse.status, 200);
  const viewerBody = await viewerResponse.json() as {
    members: Array<{ id: string; mutualFollowCount: number | null; [key: string]: unknown }>;
  };
  const viewerCandidate = viewerBody.members.find(member => member.id === mutualCandidateId);
  assert.equal(viewerCandidate?.mutualFollowCount, 1);
  assert.deepEqual(Object.keys(viewerCandidate ?? {}).sort(), [
    'avatar', 'handle', 'id', 'mutualFollowCount', 'name',
  ]);

  const otherViewerResponse = await request('/members', blockedId);
  assert.equal(otherViewerResponse.status, 200);
  const otherViewerBody = await otherViewerResponse.json() as {
    members: Array<{ id: string; mutualFollowCount: number | null }>;
  };
  assert.equal(otherViewerBody.members.find(member => member.id === mutualCandidateId)?.mutualFollowCount, 0);
});
