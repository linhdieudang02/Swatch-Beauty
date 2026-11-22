import { Link } from 'wouter';
import type { MemberProfile } from '@workspace/api-client-react';
import { Avatar } from '@/components/kit';

export function DirectoryMemberCard({ member }: { member: MemberProfile }) {
  return (
    <Link href={`/u/${member.id}`} data-testid={`card-directory-member-${member.id}`} className="flex min-h-[88px] items-center gap-3 rounded-[16px] border border-espresso/10 bg-card p-4 transition hover:border-rose/60">
      <Avatar user={member} size={48} />
      <span className="min-w-0">
        <span className="block truncate serif text-[18px] leading-tight" data-testid={`text-directory-member-name-${member.id}`}>{member.name}</span>
        <span className="mt-1 block truncate text-[12px] text-cocoa" data-testid={`text-directory-member-handle-${member.id}`}>@{member.handle}</span>
      </span>
    </Link>
  );
}
