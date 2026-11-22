import { ListMembersResponse } from '@workspace/api-zod';

export function createMemberDirectoryPage(
  members: Array<{ id: string; name: string; handle: string; avatar: string }>,
  offset: number,
  returnedCount: number,
  totalCount: number,
) {
  const nextOffset = nextMemberDirectoryOffset(offset, returnedCount, totalCount);
  return ListMembersResponse.parse({ members, nextOffset });
}

export function nextMemberDirectoryOffset(offset: number, returnedCount: number, totalCount: number): number | null {
  const nextOffset = offset + returnedCount;
  return nextOffset < totalCount ? nextOffset : null;
}
