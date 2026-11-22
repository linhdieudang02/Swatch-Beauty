import { ListMembersResponse } from '@workspace/api-zod';

export function createMemberDirectoryPage(
  members: Array<{ id: string; name: string; handle: string; avatar: string }>,
  nextCursor: string | null,
) {
  return ListMembersResponse.parse({ members, nextCursor });
}

export function nextMemberDirectoryCursor(memberIds: string[], limit: number): string | null {
  return memberIds.length === limit ? memberIds.at(-1) ?? null : null;
}
