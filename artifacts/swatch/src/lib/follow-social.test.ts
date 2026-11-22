import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { getGetMemberSocialQueryKey } from '@workspace/api-client-react';
import { refreshMemberFollowSocial } from './follow-social.ts';

type SocialState = {
  isFollowing: boolean;
  followers: string[];
  following: string[];
};

test('follow and unfollow refresh viewer state and the selected member count', async () => {
  const viewerId = 'viewer-1';
  const memberId = 'member-1';
  let serverHasFollow = false;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  const socialFor = (id: string): SocialState => id === viewerId
    ? { isFollowing: false, followers: [], following: serverHasFollow ? [memberId] : [] }
    : { isFollowing: serverHasFollow, followers: serverHasFollow ? [viewerId] : [], following: [] };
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
    assert.equal(viewer.getCurrentResult().data?.following.length, 0);
    assert.equal(member.getCurrentResult().data?.followers.length, 0);

    serverHasFollow = true;
    await refreshMemberFollowSocial(queryClient, viewerId, memberId);

    assert.deepEqual(viewer.getCurrentResult().data?.following, [memberId]);
    assert.equal(member.getCurrentResult().data?.isFollowing, true);
    assert.deepEqual(member.getCurrentResult().data?.followers, [viewerId]);

    serverHasFollow = false;
    await refreshMemberFollowSocial(queryClient, viewerId, memberId);

    assert.deepEqual(viewer.getCurrentResult().data?.following, []);
    assert.equal(member.getCurrentResult().data?.isFollowing, false);
    assert.deepEqual(member.getCurrentResult().data?.followers, []);
  } finally {
    unsubscribeViewer();
    unsubscribeMember();
    queryClient.clear();
  }
});
