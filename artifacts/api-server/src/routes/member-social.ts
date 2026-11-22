import { Router, type IRouter } from 'express';
import { clerkClient } from '@clerk/express';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  FollowMemberParams, FollowMemberResponse, GetMemberSocialParams, GetMemberSocialResponse, ListMembersQueryParams,
  RemoveMemberFollowerParams, RemoveMemberFollowerResponse,
  UnfollowMemberParams, UnfollowMemberResponse,
} from '@workspace/api-zod';
import { db, memberFollowsTable, memberProfilesTable } from '@workspace/db';
import { getAuth } from '../middlewares/clerk-auth';
import { createMemberDirectoryPage, nextMemberDirectoryCursor } from '../lib/member-directory';

const router: IRouter = Router();

const demoMembers: Record<string, { name: string; handle: string; avatar: string }> = {
  sophie: { name: 'Sophie Laurent', handle: 'sophiesvanity', avatar: '/img/m-softpink.jpg' },
  mia: { name: 'Mia Lindqvist', handle: 'mia.bare', avatar: '/img/m-bronze.jpg' },
  emma: { name: 'Emma Achterberg', handle: 'emma.inks', avatar: '/img/m-graphic.jpg' },
  jade: { name: 'Jade Park', handle: 'jadeglass', avatar: '/img/m-glass.jpg' },
  lucia: { name: 'Lucia Ferrante', handle: 'lucia.redlip', avatar: '/img/m-vintage.jpg' },
  wen: { name: 'Wen Zhao', handle: 'wen.sparkle', avatar: '/img/m-douyin.jpg' },
};

class MemberNotFoundError extends Error {}

function memberNotFound(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const details = error as { status?: number; statusCode?: number };
  return details.status === 404 || details.statusCode === 404;
}

async function saveMemberProfile(memberId: string) {
  let details = demoMembers[memberId];
  if (!details) {
    let user;
    try {
      user = await clerkClient.users.getUser(memberId);
    } catch (error) {
      if (memberNotFound(error)) throw new MemberNotFoundError();
      throw error;
    }
    details = {
      name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username || 'Swatch member',
      handle: user.username?.trim() || `member${memberId.slice(-8).toLowerCase()}`,
      avatar: user.imageUrl || '',
    };
  }
  const [profile] = await db.insert(memberProfilesTable)
    .values({ id: memberId, ...details })
    .onConflictDoUpdate({
      target: memberProfilesTable.id,
      set: { ...details, updatedAt: new Date() },
    })
    .returning();
  return { id: profile.id, name: profile.name, handle: profile.handle, avatar: profile.avatar };
}

async function profilesFor(ids: string[]) {
  if (!ids.length) return [];
  return db.select({
    id: memberProfilesTable.id,
    name: memberProfilesTable.name,
    handle: memberProfilesTable.handle,
    avatar: memberProfilesTable.avatar,
  }).from(memberProfilesTable).where(inArray(memberProfilesTable.id, ids));
}

router.use('/members', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

router.get('/members', async (req, res): Promise<void> => {
  const viewerId = getAuth(req).userId;
  if (!viewerId) { res.status(401).json({ error: 'Sign in to discover members.' }); return; }
  const query = ListMembersQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Enter a shorter search.' }); return; }
  try {
    const search = query.data.q?.trim();
    const cursor = query.data.cursor;
    const limit = 100;
    const result = await clerkClient.users.getUserList({
      limit,
      orderBy: '-created_at',
      ...(cursor ? { startingAfter: cursor } : {}),
      ...(search ? { query: search } : {}),
    });
    const members = result.data
      .filter(user => user.id !== viewerId && !user.banned)
      .map(user => ({
        id: user.id,
        name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username || 'Swatch member',
        handle: user.username?.trim() || `member${user.id.slice(-8).toLowerCase()}`,
        avatar: user.imageUrl || '',
      }));
    const nextCursor = nextMemberDirectoryCursor(result.data.map(user => user.id), limit);
    res.json(createMemberDirectoryPage(members, nextCursor));
  } catch (error) {
    req.log.error({ err: error }, 'Member directory could not be loaded');
    res.status(503).json({ error: 'The member directory is temporarily unavailable.' });
  }
});

router.get('/members/:memberId/social', async (req, res): Promise<void> => {
  const params = GetMemberSocialParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid member.' }); return; }
  const viewerId = getAuth(req).userId;
  try {
    const [profile] = await Promise.all([
      saveMemberProfile(params.data.memberId),
      viewerId && viewerId !== params.data.memberId ? saveMemberProfile(viewerId) : Promise.resolve(null),
    ]);
    const [followers, following, viewerFollow] = await Promise.all([
      db.select({ id: memberFollowsTable.followerId }).from(memberFollowsTable)
        .where(eq(memberFollowsTable.followedId, params.data.memberId)).orderBy(desc(memberFollowsTable.createdAt)),
      db.select({ id: memberFollowsTable.followedId }).from(memberFollowsTable)
        .where(eq(memberFollowsTable.followerId, params.data.memberId)).orderBy(desc(memberFollowsTable.createdAt)),
      viewerId && viewerId !== params.data.memberId
        ? db.select({ id: memberFollowsTable.followerId }).from(memberFollowsTable)
          .where(and(eq(memberFollowsTable.followerId, viewerId), eq(memberFollowsTable.followedId, params.data.memberId))).limit(1)
        : Promise.resolve([]),
    ]);
    const [followerProfiles, followingProfiles] = await Promise.all([
      profilesFor(followers.map(row => row.id)),
      profilesFor(following.map(row => row.id)),
    ]);
    const byId = (values: typeof followerProfiles) => new Map(values.map(value => [value.id, value]));
    const followerMap = byId(followerProfiles);
    const followingMap = byId(followingProfiles);
    res.json(GetMemberSocialResponse.parse({
      profile,
      followers: followers.map(({ id }) => followerMap.get(id)).filter(Boolean),
      following: following.map(({ id }) => followingMap.get(id)).filter(Boolean),
      isFollowing: viewerFollow.length > 0,
    }));
  } catch (error) {
    if (error instanceof MemberNotFoundError) { res.status(404).json({ error: 'Member not found.' }); return; }
    req.log.error({ err: error }, 'Member social data could not be loaded');
    res.status(503).json({ error: 'Member social data is temporarily unavailable.' });
  }
});

router.put('/members/:memberId/follow', async (req, res): Promise<void> => {
  const followerId = getAuth(req).userId;
  if (!followerId) { res.status(401).json({ error: 'Sign in to follow members.' }); return; }
  const params = FollowMemberParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid member.' }); return; }
  if (followerId === params.data.memberId) { res.status(400).json({ error: 'You cannot follow yourself.' }); return; }
  try {
    await Promise.all([saveMemberProfile(followerId), saveMemberProfile(params.data.memberId)]);
    await db.insert(memberFollowsTable)
      .values({ followerId, followedId: params.data.memberId })
      .onConflictDoNothing();
    res.json(FollowMemberResponse.parse({ following: true }));
  } catch (error) {
    if (error instanceof MemberNotFoundError) { res.status(404).json({ error: 'Member not found.' }); return; }
    req.log.error({ err: error }, 'Member follow could not be saved');
    res.status(503).json({ error: 'The follow could not be saved. Please retry.' });
  }
});

router.delete('/members/:memberId/follow', async (req, res): Promise<void> => {
  const followerId = getAuth(req).userId;
  if (!followerId) { res.status(401).json({ error: 'Sign in to unfollow members.' }); return; }
  const params = UnfollowMemberParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid member.' }); return; }
  try {
    await db.delete(memberFollowsTable).where(and(
      eq(memberFollowsTable.followerId, followerId),
      eq(memberFollowsTable.followedId, params.data.memberId),
    ));
    res.json(UnfollowMemberResponse.parse({ following: false }));
  } catch (error) {
    req.log.error({ err: error }, 'Member follow could not be removed');
    res.status(503).json({ error: 'The follow could not be removed. Please retry.' });
  }
});

router.delete('/members/:memberId/followers/:followerId', async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to remove followers.' }); return; }
  const params = RemoveMemberFollowerParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose valid member accounts.' }); return; }
  if (params.data.memberId !== ownerId) {
    res.status(403).json({ error: 'You can only remove followers from your own profile.' });
    return;
  }
  try {
    await db.delete(memberFollowsTable).where(and(
      eq(memberFollowsTable.followerId, params.data.followerId),
      eq(memberFollowsTable.followedId, ownerId),
    ));
    res.json(RemoveMemberFollowerResponse.parse({ removed: true }));
  } catch (error) {
    req.log.error({ err: error }, 'Member follower could not be removed');
    res.status(503).json({ error: 'The follower could not be removed. Please retry.' });
  }
});

export default router;
