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
  getMutualFollowCounts?: (viewerId: string, memberIds: string[]) => Promise<Record<string, number>>;
  onMutualFollowError?: (req: Request, error: unknown) => void;
  onError: (req: Request, error: unknown) => void;
}

export function isInvalidMemberDirectoryCursorError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;

  const details = error as {
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
    errors?: Array<{
      code?: unknown;
      meta?: { paramName?: unknown; param_name?: unknown } | null;
    }>;
  };
  if (details.code === 'invalid_cursor' || details.code === 'cursor_not_found') return true;
  if ((details.status === 404 || details.statusCode === 404)
    && details.errors?.some(issue => issue.code === 'resource_not_found')) return true;

  return details.errors?.some(issue => {
    const parameter = issue.meta?.paramName ?? issue.meta?.param_name;
    return parameter === 'starting_after' || parameter === 'startingAfter';
  }) ?? false;
}

export function createMemberDirectoryHandler({
  getViewerId,
  getUserList,
  getMutualFollowCounts,
  onMutualFollowError,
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

    const search = query.data.q?.trim();
    const cursor = query.data.cursor;
    try {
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
      let mutualFollowCounts: Record<string, number> | null = null;
      if (getMutualFollowCounts) {
        try {
          mutualFollowCounts = await getMutualFollowCounts(viewerId, members.map(member => member.id));
        } catch (error) {
          onMutualFollowError?.(req, error);
        }
      }
      const membersWithMutualFollowCounts = members.map(member => ({
        ...member,
        mutualFollowCount: mutualFollowCounts ? mutualFollowCounts[member.id] ?? 0 : null,
      }));
      const nextCursor = nextMemberDirectoryCursor(result.data.map(user => user.id), limit);
      res.json(createMemberDirectoryPage(membersWithMutualFollowCounts, nextCursor));
    } catch (error) {
      if (cursor && isInvalidMemberDirectoryCursorError(error)) {
        res.status(409).json({
          code: 'INVALID_CURSOR',
          error: 'This member directory page is no longer available. Restart the directory.',
        });
        return;
      }
      onError(req, error);
      res.status(503).json({ error: 'The member directory is temporarily unavailable.' });
    }
  };
}

export function createMemberDirectoryPage(
  members: Array<{ id: string; name: string; handle: string; avatar: string; mutualFollowCount: number | null }>,
  nextCursor: string | null,
) {
  return ListMembersResponse.parse({ members, nextCursor });
}

export function nextMemberDirectoryCursor(memberIds: string[], limit: number): string | null {
  return memberIds.length === limit ? memberIds.at(-1) ?? null : null;
}
