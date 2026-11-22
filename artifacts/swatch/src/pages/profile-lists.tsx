import React, { type MouseEvent, type ReactNode } from 'react';
import { Ban, UserMinus } from 'lucide-react';
import type { Product, Review, User } from '@/lib/data';

export type ProfileList = 'followers' | 'following' | 'blocked' | 'rated';

export type ProfilePerson = Pick<User, 'id' | 'name' | 'handle' | 'avatar'>;

export function canShowProfileMemberBlockButton({
  viewerMemberId,
  targetMemberId,
  confirmedMemberId,
}: {
  viewerMemberId?: string;
  targetMemberId: string;
  confirmedMemberId?: string;
}): boolean {
  return !!viewerMemberId && viewerMemberId !== targetMemberId && confirmedMemberId === targetMemberId;
}

function compact(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`;
}

export function ProfileMemberFollowButton({
  list,
  person,
  isFollowing,
  isPending,
  onToggle,
}: {
  list: Exclude<ProfileList, 'rated'>;
  person: ProfilePerson;
  isFollowing: boolean;
  isPending: boolean;
  onToggle: () => void | Promise<void>;
}) {
  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    await onToggle();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-busy={isPending}
      aria-label={`${isFollowing ? 'Unfollow' : 'Follow'} ${person.name}`}
      aria-pressed={isFollowing}
      className="min-h-10 shrink-0 rounded-full border border-current/25 px-4 text-[12px] font-semibold transition hover:bg-current/5 disabled:opacity-50"
      data-testid={`button-profile-list-follow-${person.id}`}
      data-profile-list={list}
    >
      {isFollowing ? 'Following' : 'Follow'}
    </button>
  );
}

export function ProfileMemberRemoveFollowerButton({
  person,
  isPending,
  onRemove,
}: {
  person: ProfilePerson;
  isPending: boolean;
  onRemove: () => void | Promise<void>;
}) {
  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    await onRemove();
  };

  return (
    <button
      type="button"
      onClick={(event) => void handleClick(event)}
      disabled={isPending}
      aria-label={`Remove ${person.name} as a follower`}
      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-current/25 px-3 text-[12px] font-semibold transition hover:bg-current/5 disabled:opacity-50"
      data-testid={`button-profile-list-remove-follower-${person.id}`}
    >
      <UserMinus aria-hidden="true" className="h-3.5 w-3.5" />
      Remove
    </button>
  );
}

export function ProfileMemberBlockButton({
  person,
  isBlocked,
  isPending,
  onToggle,
  testId,
}: {
  person: ProfilePerson;
  isBlocked: boolean;
  isPending: boolean;
  onToggle: () => void | Promise<void>;
  testId?: string;
}) {
  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    await onToggle();
  };

  return (
    <button
      type="button"
      onClick={(event) => void handleClick(event)}
      disabled={isPending}
      aria-busy={isPending}
      aria-label={`${isBlocked ? 'Unblock' : 'Block'} ${person.name}`}
      className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-current/25 px-3 text-[12px] font-semibold transition hover:bg-current/5 disabled:opacity-50"
      data-testid={testId ?? `button-profile-list-${isBlocked ? 'unblock' : 'block'}-${person.id}`}
    >
      {isBlocked ? null : <Ban aria-hidden="true" className="h-3.5 w-3.5" />}
      {isBlocked ? 'Unblock' : 'Block'}
    </button>
  );
}

export function filterProfilePeople<T extends ProfilePerson>(people: T[], search: string): T[] {
  const query = search.trim().toLocaleLowerCase();
  return people.filter((person) => `${person.name} ${person.handle} @${person.handle}`.toLocaleLowerCase().includes(query));
}

export function profileReviewsForViewer(reviews: Review[], userId: string, isMe: boolean): Review[] {
  return reviews
    .filter((review) => review.userId === userId && (isMe || review.moderationStatus !== 'hidden'))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function visibleRatedCount(reviews: Review[]): number {
  return reviews.filter((review) => review.moderationStatus !== 'hidden').length;
}

export function ratedReviewVisibilityLabel(review: Pick<Review, 'moderationStatus'>): string {
  return review.moderationStatus === 'hidden' ? 'Hidden from community' : 'Your rating';
}

export function filterRatedReviews(
  reviews: Review[],
  productMap: Record<string, Pick<Product, 'brand' | 'name'> | undefined>,
  search: string,
): Review[] {
  const query = search.trim().toLocaleLowerCase();
  return reviews.filter((review) => {
    const product = productMap[review.productId];
    return `${product?.brand ?? ''} ${product?.name ?? ''} ${review.text} ${review.shade ?? ''}`
      .toLocaleLowerCase()
      .includes(query);
  });
}

export function profileListEmptyMessage(
  list: ProfileList,
  search: string,
  counts: { followers: number; following: number },
): string {
  if (search.trim()) return list === 'rated' ? 'No rated products match your search.' : 'No people match your search.';
  if (list === 'rated') return 'No rated products yet.';
  if (list === 'followers' && counts.followers === 0) return 'No followers yet.';
  if (list === 'following' && counts.following === 0) return 'Not following anyone yet.';
  if (list === 'blocked') return 'You have not blocked anyone.';
  return 'No searchable names are available yet.';
}

export function ProfileCounts({
  followerCount,
  followingCount,
  ratedCount,
  onOpenList,
  blockedCount,
  onOpenBlocked,
}: {
  followerCount: number;
  followingCount: number;
  ratedCount: number;
  onOpenList: (list: ProfileList) => void;
  blockedCount?: number;
  onOpenBlocked?: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
      <button type="button" onClick={() => onOpenList('followers')} aria-haspopup="dialog" aria-label={`${followerCount} followers`} className="rounded-sm text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose" data-testid="button-profile-followers">
        <b className="serif text-[19px] font-normal">{compact(followerCount)}</b> <span className="opacity-70">followers</span>
      </button>
      <button type="button" onClick={() => onOpenList('following')} aria-haspopup="dialog" aria-label={`${followingCount} following`} className="rounded-sm text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose" data-testid="button-profile-following">
        <b className="serif text-[19px] font-normal">{compact(followingCount)}</b> <span className="opacity-70">following</span>
      </button>
      <button type="button" onClick={() => onOpenList('rated')} aria-haspopup="dialog" aria-label={`${ratedCount} rated products`} className="rounded-sm text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose" data-testid="button-profile-rated">
        <b className="serif text-[19px] font-normal">{ratedCount}</b> <span className="opacity-70">rated</span>
      </button>
      {onOpenBlocked && (
        <button type="button" onClick={onOpenBlocked} aria-haspopup="dialog" aria-label={`${blockedCount ?? 0} blocked accounts`} className="rounded-sm text-left hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose" data-testid="button-profile-blocked">
          <b className="serif text-[19px] font-normal">{compact(blockedCount ?? 0)}</b> <span className="opacity-70">blocked</span>
        </button>
      )}
    </div>
  );
}

export function ProfileListEmpty({
  list,
  search,
  followers,
  following,
}: {
  list: ProfileList;
  search: string;
  followers: number;
  following: number;
}) {
  const message = profileListEmptyMessage(list, search, { followers, following });
  return (
    <p className="py-8 text-center text-[13px] text-cocoa" data-testid={`empty-profile-${list}`}>
      {message}
    </p>
  );
}

export function ProfileMemberListContent({
  list,
  isPending,
  isError,
  hasData,
  onRetry,
  children,
}: {
  list: Exclude<ProfileList, 'rated'>;
  isPending: boolean;
  isError: boolean;
  hasData?: boolean;
  onRetry: () => void;
  children: ReactNode;
}) {
  if (isPending) {
    return <p className="py-8 text-center text-[13px] text-cocoa" data-testid={`status-profile-${list}-loading`}>Loading member list…</p>;
  }

  if (isError) {
    return (
      <>
        <p role="alert" className="mb-2 flex items-center justify-between gap-3 rounded-xl bg-blush/70 p-3 text-[12px] text-cocoa" data-testid={`status-profile-${list}-error`}>
          <span>Member lists could not load.</span>
          <button onClick={onRetry} className="min-h-10 font-semibold underline underline-offset-4" data-testid={`button-retry-profile-${list}`}>Retry</button>
        </p>
        {hasData ? children : null}
      </>
    );
  }

  return <>{children}</>;
}
