import { eq, or } from 'drizzle-orm';
import { db, memberBlocksTable, memberFollowsTable } from '@workspace/db';

export type Visibility = 'public' | 'friends' | 'private';
export type Audience = { viewerId?: string; friends: Set<string>; blocked: Set<string> };

export async function entryAudience(viewerId?: string): Promise<Audience> {
  if (!viewerId) return { friends: new Set(), blocked: new Set() };
  const [outgoing, incoming, blocks] = await Promise.all([
    db.select({ id: memberFollowsTable.followedId }).from(memberFollowsTable).where(eq(memberFollowsTable.followerId, viewerId)),
    db.select({ id: memberFollowsTable.followerId }).from(memberFollowsTable).where(eq(memberFollowsTable.followedId, viewerId)),
    db.select().from(memberBlocksTable).where(or(eq(memberBlocksTable.blockerId, viewerId), eq(memberBlocksTable.blockedId, viewerId))),
  ]);
  const followed = new Set(outgoing.map(row => row.id));
  return {
    viewerId,
    friends: new Set(incoming.filter(row => followed.has(row.id)).map(row => row.id)),
    blocked: new Set(blocks.map(row => row.blockerId === viewerId ? row.blockedId : row.blockerId)),
  };
}

export function canReadEntry(ownerId: string, visibility: Visibility, audience: Audience) {
  if (ownerId === audience.viewerId) return true;
  if (audience.blocked.has(ownerId)) return false;
  return visibility === 'public' || (visibility === 'friends' && audience.friends.has(ownerId));
}
