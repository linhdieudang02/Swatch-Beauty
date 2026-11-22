import { afterEach, expect, test, vi } from 'vitest';
import { focusManager, QueryClient, QueryObserver } from '@tanstack/react-query';
import { getGetMemberSocialQueryKey } from '@workspace/api-client-react';
import { memberSocialRefreshOptions, refreshMemberFollowSocial } from './follow-social';

type SocialState = {
  isFollowing: boolean;
  followers: string[];
  following: string[];
  blocked: string[];
};

afterEach(() => {
  vi.useRealTimers();
  focusManager.setFocused(undefined);
});

test('follow and unfollow refresh viewer state and the selected member count', async () => {
  const viewerId = 'viewer-1';
  const memberId = 'member-1';
  let serverHasFollow = false;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const socialFor = (id: string): SocialState => id === viewerId
    ? { isFollowing: false, followers: [], following: serverHasFollow ? [memberId] : [], blocked: [] }
    : { isFollowing: serverHasFollow, followers: serverHasFollow ? [viewerId] : [], following: [], blocked: [] };
  const observe = (id: string) => new QueryObserver<SocialState>(queryClient, {
    queryKey: getGetMemberSocialQueryKey(id),
    queryFn: async () => socialFor(id),
    staleTime: Infinity,
  });
  const viewer = observe(viewerId);
  const member = observe(memberId);
  const unsubscribeViewer = viewer.subscribe(() => {});
  const unsubscribeMember = member.subscribe(() => {});

  try {
    await Promise.all([viewer.refetch(), member.refetch()]);
    expect(viewer.getCurrentResult().data?.following).toEqual([]);
    expect(member.getCurrentResult().data?.followers).toEqual([]);

    serverHasFollow = true;
    await refreshMemberFollowSocial(queryClient, viewerId, memberId);

    expect(viewer.getCurrentResult().data?.following).toEqual([memberId]);
    expect(member.getCurrentResult().data?.isFollowing).toBe(true);
    expect(member.getCurrentResult().data?.followers).toEqual([viewerId]);

    serverHasFollow = false;
    await refreshMemberFollowSocial(queryClient, viewerId, memberId);

    expect(viewer.getCurrentResult().data?.following).toEqual([]);
    expect(member.getCurrentResult().data?.isFollowing).toBe(false);
    expect(member.getCurrentResult().data?.followers).toEqual([]);
  } finally {
    unsubscribeViewer();
    unsubscribeMember();
    queryClient.clear();
  }
});

test('signed-in member block status refreshes on focus and polling', async () => {
  vi.useFakeTimers();
  const viewerId = 'viewer-1';
  const memberId = 'member-1';
  let serverHasBlocked = false;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  queryClient.mount();
  const queryKey = getGetMemberSocialQueryKey(viewerId);
  const refreshOptions = memberSocialRefreshOptions();
  expect(refreshOptions).toEqual({
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const observer = new QueryObserver<SocialState>(queryClient, {
    queryKey,
    queryFn: async () => ({
      isFollowing: false,
      followers: [],
      following: [],
      blocked: serverHasBlocked ? [memberId] : [],
    }),
    ...refreshOptions,
    refetchInterval: 10,
  });
  const unsubscribe = observer.subscribe(() => {});
  const isBlockedByViewer = () =>
    (observer.getCurrentResult().data?.blocked ?? []).includes(memberId);

  try {
    await observer.refetch();
    expect(isBlockedByViewer()).toBe(false);

    // Another session blocks the profile. Focusing the app must update the shared query.
    serverHasBlocked = true;
    queryClient.setQueryData<SocialState>(queryKey, {
      isFollowing: false,
      followers: [],
      following: [],
      blocked: [],
    }, { updatedAt: Date.now() - 16_000 });
    focusManager.setFocused(false);
    focusManager.setFocused(true);
    await vi.waitFor(() => {
      expect(isBlockedByViewer()).toBe(true);
    });

    // Another session unblocks the profile. Periodic refresh must restore the Block state.
    serverHasBlocked = false;
    await vi.advanceTimersByTimeAsync(10);
    await vi.waitFor(() => {
      expect(isBlockedByViewer()).toBe(false);
    });
  } finally {
    unsubscribe();
    queryClient.unmount();
    queryClient.clear();
  }
});
