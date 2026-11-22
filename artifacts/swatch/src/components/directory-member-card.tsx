import { Link } from 'wouter';
import type { DirectoryMember } from '@workspace/api-client-react';
import { Avatar } from '@/components/kit';

export function DirectoryMemberFollowButton({
  member,
  isFollowing,
  isPending,
  isLoadingFollowState,
  onToggle,
}: {
  member: DirectoryMember;
  isFollowing: boolean;
  isPending: boolean;
  isLoadingFollowState: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={isPending || isLoadingFollowState}
      aria-label={`${isFollowing ? 'Unfollow' : 'Follow'} ${member.name}`}
      aria-pressed={isFollowing}
      data-testid={`button-directory-follow-${member.id}`}
      className={`min-h-10 shrink-0 rounded-full px-4 text-[12px] font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose disabled:cursor-wait disabled:opacity-60 ${
        isFollowing ? 'border border-espresso/20 bg-transparent text-espresso' : 'bg-espresso text-ivory'
      }`}
    >
      {isPending ? 'Saving…' : isLoadingFollowState ? 'Checking…' : isFollowing ? 'Following' : 'Follow'}
    </button>
  );
}

export function DirectoryMemberCard({
  member,
  isFollowing,
  isPending,
  isLoadingFollowState,
  onToggleFollow,
}: {
  member: DirectoryMember;
  isFollowing: boolean;
  isPending: boolean;
  isLoadingFollowState: boolean;
  onToggleFollow: () => void;
}) {
  const mutualFollowLabel = member.mutualFollowCount === null
    ? 'Shared follows unavailable'
    : member.mutualFollowCount === 0
      ? 'No people you both follow yet'
      : `${member.mutualFollowCount} ${member.mutualFollowCount === 1 ? 'person' : 'people'} you both follow`;

  return (
    <div data-testid={`card-directory-member-${member.id}`} className="flex min-h-[88px] items-center gap-3 rounded-[16px] border border-espresso/10 bg-card p-4 transition hover:border-rose/60">
      <Link href={`/u/${member.id}`} data-testid={`link-directory-member-${member.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        <Avatar user={member} size={48} />
        <span className="min-w-0">
          <span className="block truncate serif text-[18px] leading-tight" data-testid={`text-directory-member-name-${member.id}`}>{member.name}</span>
          <span className="mt-1 block truncate text-[12px] text-cocoa" data-testid={`text-directory-member-handle-${member.id}`}>@{member.handle}</span>
          <span className="mt-1 block truncate text-[11px] text-cocoa" data-testid={`text-directory-member-mutual-follows-${member.id}`}>{mutualFollowLabel}</span>
        </span>
      </Link>
      <DirectoryMemberFollowButton
        member={member}
        isFollowing={isFollowing}
        isPending={isPending}
        isLoadingFollowState={isLoadingFollowState}
        onToggle={onToggleFollow}
      />
    </div>
  );
}
