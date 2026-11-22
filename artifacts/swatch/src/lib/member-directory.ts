import type { DirectoryMember, MemberDirectoryPage } from '@workspace/api-client-react';

export function isInvalidMemberDirectoryCursorError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const details = error as { status?: unknown; data?: unknown };
  if (details.status !== 409 || !details.data || typeof details.data !== 'object') return false;
  return (details.data as { code?: unknown }).code === 'INVALID_CURSOR';
}

export function memberDirectoryParams(search: string, cursor: string | undefined): { q?: string; cursor?: string } {
  const q = search.trim();
  return { ...(q ? { q } : {}), ...(cursor ? { cursor } : {}) };
}

export function flattenMemberDirectoryPages(pages: MemberDirectoryPage[] | undefined): DirectoryMember[] {
  const seen = new Set<string>();
  return pages?.flatMap((page) => page.members).filter((member) => {
    if (seen.has(member.id)) return false;
    seen.add(member.id);
    return true;
  }) ?? [];
}
