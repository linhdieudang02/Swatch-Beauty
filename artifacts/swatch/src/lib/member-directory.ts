import type { MemberDirectoryPage, MemberProfile } from '@workspace/api-client-react';

export function memberDirectoryParams(search: string, offset: number): { q?: string; offset: number } {
  const q = search.trim();
  return { ...(q ? { q } : {}), offset };
}

export function flattenMemberDirectoryPages(pages: MemberDirectoryPage[] | undefined): MemberProfile[] {
  return pages?.flatMap((page) => page.members) ?? [];
}
