import type { Request, RequestHandler } from 'express';
import { ListMembersResponse } from '@workspace/api-zod';
import { ListMembersQueryParams } from '@workspace/api-zod';

export interface MemberDirectoryUser {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  imageUrl?: string | null;
  banned?: boolean;
}

interface MemberDirectoryListOptions {
  limit: number;
  orderBy: '-created_at';
  startingAfter?: string;
  query?: string;
}

interface MemberDirectoryHandlerDependencies {
  getViewerId: (req: Request) => string | null;
  getUserList: (options: MemberDirectoryListOptions) => Promise<{ data: MemberDirectoryUser[] }>;
  onError: (req: Request, error: unknown) => void;
}

export function createMemberDirectoryHandler({
  getViewerId,
  getUserList,
  onError,
}: MemberDirectoryHandlerDependencies): RequestHandler {
  return async (req, res): Promise<void> => {
    const viewerId = getViewerId(req);
    if (!viewerId) {
      res.status(401).json({ error: 'Sign in to discover members.' });
      return;
    }

    const query = ListMembersQueryParams.safeParse(req.query);
    if (!query.success) {
      res.status(400).json({ error: 'Enter a shorter search.' });
      return;
    }

    try {
      const search = query.data.q?.trim();
      const cursor = query.data.cursor;
      const limit = 100;
      const result = await getUserList({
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
      onError(req, error);
      res.status(503).json({ error: 'The member directory is temporarily unavailable.' });
    }
  };
}

export function createMemberDirectoryPage(
  members: Array<{ id: string; name: string; handle: string; avatar: string }>,
  nextCursor: string | null,
) {
  return ListMembersResponse.parse({ members, nextCursor });
}

export function nextMemberDirectoryCursor(memberIds: string[], limit: number): string | null {
  return memberIds.length === limit ? memberIds.at(-1) ?? null : null;
}
