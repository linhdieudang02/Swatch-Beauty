import { Router, type IRouter, type Request, type Response } from 'express';
import { clerkClient } from '@clerk/express';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import {
  BlockMemberParams, BlockMemberResponse, FollowMemberParams, FollowMemberResponse, GetMemberSocialParams, GetMemberSocialResponse,
  ListMemberProfileReportsQueryParams, ListMemberProfileReportsResponse, ListMyMemberProfileReportsResponse,
  ReportMemberProfileBody, ReportMemberProfileParams,
  ReportMemberProfileResponse, RemoveMemberFollowerParams, RemoveMemberFollowerResponse,
  ResolveMemberProfileReportBody, ResolveMemberProfileReportParams, ResolveMemberProfileReportResponse,
  UnblockMemberParams, UnblockMemberResponse, UnfollowMemberParams, UnfollowMemberResponse,
  WithdrawMyMemberProfileReportParams, WithdrawMyMemberProfileReportResponse,
} from '@workspace/api-zod';
import { db, memberBlocksTable, memberFollowsTable, memberProfilesTable } from '@workspace/db';
import { getAuth } from '../middlewares/clerk-auth';
import { createMemberDirectoryHandler } from '../lib/member-directory';
import { listMemberProfileReports, listMyMemberProfileReports, MemberProfileReportError, resolveMemberProfileReport, submitMemberProfileReport, withdrawMyMemberProfileReport } from '../lib/member-profile-reports';
import { notifyMemberProfileReportReviewers } from '../lib/member-profile-report-notifications';
import { requireCatalogReviewer } from './product-reports';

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

async function getMutualFollowCounts(viewerId: string, memberIds: string[]): Promise<Record<string, number>> {
  if (!memberIds.length) return {};
  const viewerFollows = alias(memberFollowsTable, 'viewer_follows');
  const candidateFollows = alias(memberFollowsTable, 'candidate_follows');
  const sharedFollowRows = await db.select({
    memberId: candidateFollows.followerId,
    count: sql<number>`count(*)::int`,
  }).from(candidateFollows)
    .innerJoin(viewerFollows, and(
      eq(viewerFollows.followerId, viewerId),
      eq(viewerFollows.followedId, candidateFollows.followedId),
    ))
    .where(inArray(candidateFollows.followerId, memberIds))
    .groupBy(candidateFollows.followerId);

  return Object.fromEntries(sharedFollowRows.map(row => [row.memberId, row.count]));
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
router.use('/member-reports', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function sendProfileReportError(req: Request, res: Response, error: unknown) {
  if (error instanceof MemberProfileReportError) {
    if (error.status === 429) res.setHeader('Retry-After', '3600');
    res.status(error.status).json({ error: error.message });
    return;
  }
  req.log.error({ err: error }, 'Member profile report request failed');
  res.status(503).json({ error: 'The report service is temporarily unavailable. Please retry.' });
}

router.get('/members', createMemberDirectoryHandler({
  getViewerId: req => getAuth(req).userId,
  getUserList: options => clerkClient.users.getUserList(options),
  getMutualFollowCounts,
  onMutualFollowError: (req, error) => req.log.warn({ err: error }, 'Member mutual follow counts could not be loaded'),
  onError: (req, error) => req.log.error({ err: error }, 'Member directory could not be loaded'),
}));

router.get('/members/:memberId/social', async (req, res): Promise<void> => {
  const params = GetMemberSocialParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid member.' }); return; }
  const viewerId = getAuth(req).userId;
  try {
    const [profile] = await Promise.all([
      saveMemberProfile(params.data.memberId),
      viewerId && viewerId !== params.data.memberId ? saveMemberProfile(viewerId) : Promise.resolve(null),
    ]);
    const [followers, following, viewerFollow, blocked] = await Promise.all([
      db.select({ id: memberFollowsTable.followerId }).from(memberFollowsTable)
        .where(eq(memberFollowsTable.followedId, params.data.memberId)).orderBy(desc(memberFollowsTable.createdAt)),
      db.select({ id: memberFollowsTable.followedId }).from(memberFollowsTable)
        .where(eq(memberFollowsTable.followerId, params.data.memberId)).orderBy(desc(memberFollowsTable.createdAt)),
      viewerId && viewerId !== params.data.memberId
        ? db.select({ id: memberFollowsTable.followerId }).from(memberFollowsTable)
          .where(and(eq(memberFollowsTable.followerId, viewerId), eq(memberFollowsTable.followedId, params.data.memberId))).limit(1)
        : Promise.resolve([]),
      viewerId === params.data.memberId
        ? db.select({ id: memberBlocksTable.blockedId }).from(memberBlocksTable)
          .where(eq(memberBlocksTable.blockerId, params.data.memberId)).orderBy(desc(memberBlocksTable.createdAt))
        : Promise.resolve([]),
    ]);
    const [followerProfiles, followingProfiles, blockedProfiles] = await Promise.all([
      profilesFor(followers.map(row => row.id)),
      profilesFor(following.map(row => row.id)),
      profilesFor(blocked.map(row => row.id)),
    ]);
    const byId = (values: typeof followerProfiles) => new Map(values.map(value => [value.id, value]));
    const followerMap = byId(followerProfiles);
    const followingMap = byId(followingProfiles);
    const blockedMap = byId(blockedProfiles);
    res.json(GetMemberSocialResponse.parse({
      profile,
      followers: followers.map(({ id }) => followerMap.get(id)).filter(Boolean),
      following: following.map(({ id }) => followingMap.get(id)).filter(Boolean),
      blocked: blocked.map(({ id }) => blockedMap.get(id)).filter(Boolean),
      isFollowing: viewerFollow.length > 0,
    }));
  } catch (error) {
    if (error instanceof MemberNotFoundError) { res.status(404).json({ error: 'Member not found.' }); return; }
    req.log.error({ err: error }, 'Member social data could not be loaded');
    res.status(503).json({ error: 'Member social data is temporarily unavailable.' });
  }
});

router.post('/members/:memberId/reports', async (req, res): Promise<void> => {
  const reporterId = getAuth(req).userId;
  if (!reporterId) { res.status(401).json({ error: 'Sign in to report a profile.' }); return; }
  const params = ReportMemberProfileParams.safeParse(req.params);
  const body = ReportMemberProfileBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Choose a reason and check the report details.' }); return; }
  try {
    await saveMemberProfile(params.data.memberId);
    const receipt = await submitMemberProfileReport(params.data.memberId, reporterId, body.data);
    await notifyMemberProfileReportReviewers(undefined, receipt.id);
    res.status(201).json(ReportMemberProfileResponse.parse(receipt));
  } catch (error) {
    if (error instanceof MemberNotFoundError) { res.status(404).json({ error: 'Member not found.' }); return; }
    sendProfileReportError(req, res, error);
  }
});

router.get('/members/me/reports', async (req, res): Promise<void> => {
  const reporterId = getAuth(req).userId;
  if (!reporterId) { res.status(401).json({ error: 'Sign in to view your reports.' }); return; }
  try {
    res.json(ListMyMemberProfileReportsResponse.parse(await listMyMemberProfileReports(reporterId)));
  } catch (error) {
    req.log.error({ err: error }, 'Member profile report submissions could not be loaded');
    res.status(503).json({ error: 'Your reports are temporarily unavailable.' });
  }
});

router.delete('/members/me/reports/:id', async (req, res): Promise<void> => {
  const reporterId = getAuth(req).userId;
  if (!reporterId) { res.status(401).json({ error: 'Sign in to withdraw your reports.' }); return; }
  const params = WithdrawMyMemberProfileReportParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid report.' }); return; }
  try {
    res.json(WithdrawMyMemberProfileReportResponse.parse(
      await withdrawMyMemberProfileReport(params.data.id, reporterId),
    ));
  } catch (error) {
    sendProfileReportError(req, res, error);
  }
});

router.use('/member-reports', requireCatalogReviewer);
router.get('/member-reports', async (req, res): Promise<void> => {
  const query = ListMemberProfileReportsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid report status.' }); return; }
  try {
    res.json(ListMemberProfileReportsResponse.parse(await listMemberProfileReports(query.data.status)));
  } catch (error) {
    req.log.error({ err: error }, 'Member profile report queue could not be loaded');
    res.status(503).json({ error: 'The report queue is temporarily unavailable.' });
  }
});

router.post('/member-reports/:id/resolve', async (req, res): Promise<void> => {
  const params = ResolveMemberProfileReportParams.safeParse(req.params);
  const body = ResolveMemberProfileReportBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Choose a decision and add a resolution note.' }); return; }
  try {
    res.json(ResolveMemberProfileReportResponse.parse(
      await resolveMemberProfileReport(params.data.id, getAuth(req).userId!, body.data),
    ));
  } catch (error) {
    sendProfileReportError(req, res, error);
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
    const allowed = await db.transaction(async (tx) => {
      await tx.select({ id: memberProfilesTable.id }).from(memberProfilesTable)
        .where(inArray(memberProfilesTable.id, [followerId, params.data.memberId]))
        .orderBy(memberProfilesTable.id).for('update');
      const [block] = await tx.select({ blockerId: memberBlocksTable.blockerId }).from(memberBlocksTable)
        .where(or(
          and(eq(memberBlocksTable.blockerId, params.data.memberId), eq(memberBlocksTable.blockedId, followerId)),
          and(eq(memberBlocksTable.blockerId, followerId), eq(memberBlocksTable.blockedId, params.data.memberId)),
        )).limit(1);
      if (block) return false;
      await tx.insert(memberFollowsTable)
        .values({ followerId, followedId: params.data.memberId })
        .onConflictDoNothing();
      return true;
    });
    if (!allowed) {
      res.status(403).json({ error: 'You cannot follow a member when either account has blocked the other.' });
      return;
    }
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

router.put('/members/:memberId/blocks/:blockedId', async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to block members.' }); return; }
  const params = BlockMemberParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose valid member accounts.' }); return; }
  if (params.data.memberId !== ownerId) {
    res.status(403).json({ error: 'You can only block members from your own profile.' });
    return;
  }
  if (params.data.blockedId === ownerId) { res.status(400).json({ error: 'You cannot block yourself.' }); return; }
  try {
    await Promise.all([saveMemberProfile(ownerId), saveMemberProfile(params.data.blockedId)]);
    await db.transaction(async (tx) => {
      await tx.select({ id: memberProfilesTable.id }).from(memberProfilesTable)
        .where(inArray(memberProfilesTable.id, [ownerId, params.data.blockedId]))
        .orderBy(memberProfilesTable.id).for('update');
      await tx.insert(memberBlocksTable)
        .values({ blockerId: ownerId, blockedId: params.data.blockedId })
        .onConflictDoNothing();
      await tx.delete(memberFollowsTable).where(or(
        and(eq(memberFollowsTable.followerId, ownerId), eq(memberFollowsTable.followedId, params.data.blockedId)),
        and(eq(memberFollowsTable.followerId, params.data.blockedId), eq(memberFollowsTable.followedId, ownerId)),
      ));
    });
    res.json(BlockMemberResponse.parse({ blocked: true }));
  } catch (error) {
    if (error instanceof MemberNotFoundError) { res.status(404).json({ error: 'Member not found.' }); return; }
    req.log.error({ err: error }, 'Member block could not be saved');
    res.status(503).json({ error: 'The member could not be blocked. Please retry.' });
  }
});

router.delete('/members/:memberId/blocks/:blockedId', async (req, res): Promise<void> => {
  const ownerId = getAuth(req).userId;
  if (!ownerId) { res.status(401).json({ error: 'Sign in to unblock members.' }); return; }
  const params = UnblockMemberParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose valid member accounts.' }); return; }
  if (params.data.memberId !== ownerId) {
    res.status(403).json({ error: 'You can only unblock members from your own profile.' });
    return;
  }
  try {
    await db.delete(memberBlocksTable).where(and(
      eq(memberBlocksTable.blockerId, ownerId),
      eq(memberBlocksTable.blockedId, params.data.blockedId),
    ));
    res.json(UnblockMemberResponse.parse({ blocked: false }));
  } catch (error) {
    req.log.error({ err: error }, 'Member block could not be removed');
    res.status(503).json({ error: 'The member could not be unblocked. Please retry.' });
  }
});

export default router;
