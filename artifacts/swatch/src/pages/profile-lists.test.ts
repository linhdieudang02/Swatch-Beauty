import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MouseEvent } from 'react';
import { canShowProfileMemberBlockButton, ProfileMemberBlockButton, ProfileMemberFollowButton, ProfileMemberRemoveFollowerButton, type ProfilePerson } from './profile-lists.tsx';

const person: ProfilePerson = {
  id: 'member-1',
  name: 'Avery Member',
  handle: 'avery',
  avatar: '',
};

test('profile block visibility requires a signed-in viewer and a confirmed different member', () => {
  const visible = (viewerMemberId?: string, targetMemberId = 'member-1', confirmedMemberId?: string) =>
    canShowProfileMemberBlockButton({ viewerMemberId, targetMemberId, confirmedMemberId });

  assert.equal(visible('viewer-1', 'member-1', 'member-1'), true, 'signed-in viewers can block another real member');
  assert.equal(visible(undefined, 'member-1', 'member-1'), false, 'signed-out visitors cannot block');
  assert.equal(visible('member-1', 'member-1', 'member-1'), false, 'members cannot block their own profile');
  assert.equal(visible('viewer-1', 'sample-1', undefined), false, 'sample profiles are not confirmed members');
  assert.equal(visible('viewer-1', 'member-1', 'different-member'), false, 'a different social profile cannot confirm the target');
});

for (const list of ['followers', 'following'] as const) {
  for (const initiallyFollowing of [false, true]) {
    test(`${list} row ${initiallyFollowing ? 'unfollows' : 'follows'} without navigating or closing the list`, async () => {
      let isFollowing = initiallyFollowing;
      let toggles = 0;
      let preventedDefault = false;
      let stoppedPropagation = false;

      const renderButton = () => ProfileMemberFollowButton({
        list,
        person,
        isFollowing,
        isPending: false,
        onToggle: async () => {
          toggles += 1;
          isFollowing = !isFollowing;
        },
      });
      const initialButton = renderButton();

      assert.equal(initialButton.props['data-profile-list'], list);
      assert.equal(initialButton.props['aria-pressed'], initiallyFollowing);
      assert.equal(initialButton.props.children, initiallyFollowing ? 'Following' : 'Follow');

      await initialButton.props.onClick({
        preventDefault: () => { preventedDefault = true; },
        stopPropagation: () => { stoppedPropagation = true; },
      } as unknown as MouseEvent<HTMLButtonElement>);

      assert.equal(toggles, 1);
      assert.equal(preventedDefault, true);
      assert.equal(stoppedPropagation, true);

      const updatedButton = renderButton();
      assert.equal(updatedButton.props['aria-pressed'], !initiallyFollowing);
      assert.equal(updatedButton.props.children, initiallyFollowing ? 'Follow' : 'Following');
    });
  }
}

test('a failed follow update keeps the relationship label and allows a successful retry', async () => {
  let isFollowing = false;
  let attempts = 0;
  const renderButton = (isPending = false) => ProfileMemberFollowButton({
    list: 'followers',
    person,
    isFollowing,
    isPending,
    onToggle: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('Temporary request failure');
      isFollowing = !isFollowing;
    },
  });
  const click = async (button: ReturnType<typeof renderButton>) => button.props.onClick({
    preventDefault: () => {},
    stopPropagation: () => {},
  } as unknown as MouseEvent<HTMLButtonElement>);

  await assert.rejects(click(renderButton()), /Temporary request failure/);
  const availableAfterFailure = renderButton();
  assert.equal(availableAfterFailure.props.disabled, false);
  assert.equal(availableAfterFailure.props['aria-pressed'], false);
  assert.equal(availableAfterFailure.props.children, 'Follow');

  await click(availableAfterFailure);
  const afterRetry = renderButton();
  assert.equal(attempts, 2);
  assert.equal(afterRetry.props['aria-pressed'], true);
  assert.equal(afterRetry.props.children, 'Following');
});

test('remove follower is a separate action that stays on the current list', async () => {
  let removals = 0;
  let preventedDefault = false;
  let stoppedPropagation = false;
  const button = ProfileMemberRemoveFollowerButton({
    person,
    isPending: false,
    onRemove: () => { removals += 1; },
  });

  assert.equal(button.props['aria-label'], 'Remove Avery Member as a follower');
  assert.equal(button.props['data-testid'], 'button-profile-list-remove-follower-member-1');
  assert.equal(button.props.children[1], 'Remove');

  await button.props.onClick({
    preventDefault: () => { preventedDefault = true; },
    stopPropagation: () => { stoppedPropagation = true; },
  } as unknown as MouseEvent<HTMLButtonElement>);

  assert.equal(removals, 1);
  assert.equal(preventedDefault, true);
  assert.equal(stoppedPropagation, true);
});

test('blocking is labeled separately from removing a follower and can be undone', async () => {
  const blockedStates: boolean[] = [];
  const renderButton = (isBlocked: boolean) => ProfileMemberBlockButton({
    person,
    isBlocked,
    isPending: false,
    onToggle: () => { blockedStates.push(!isBlocked); },
  });
  const block = renderButton(false);
  assert.equal(block.props['aria-label'], 'Block Avery Member');
  assert.equal(block.props['data-testid'], 'button-profile-list-block-member-1');
  assert.equal(block.props.children[1], 'Block');

  await block.props.onClick({
    preventDefault: () => {},
    stopPropagation: () => {},
  } as unknown as MouseEvent<HTMLButtonElement>);

  const unblock = renderButton(true);
  assert.equal(unblock.props['aria-label'], 'Unblock Avery Member');
  assert.equal(unblock.props['data-testid'], 'button-profile-list-unblock-member-1');
  assert.equal(unblock.props.children[1], 'Unblock');
  assert.deepEqual(blockedStates, [true]);
});

test('profile block control keeps the same block and unblock behavior', async () => {
  const states: boolean[] = [];
  const renderButton = (isBlocked: boolean) => ProfileMemberBlockButton({
    person,
    isBlocked,
    isPending: false,
    onToggle: () => { states.push(!isBlocked); },
    testId: `button-profile-${isBlocked ? 'unblock' : 'block'}-${person.id}`,
  });
  const block = renderButton(false);

  assert.equal(block.props['aria-label'], 'Block Avery Member');
  assert.equal(block.props['data-testid'], 'button-profile-block-member-1');
  await block.props.onClick({
    preventDefault: () => {},
    stopPropagation: () => {},
  } as unknown as MouseEvent<HTMLButtonElement>);

  const unblock = renderButton(true);
  assert.equal(unblock.props['aria-label'], 'Unblock Avery Member');
  assert.equal(unblock.props['data-testid'], 'button-profile-unblock-member-1');
  assert.equal(unblock.props.disabled, false);
  assert.deepEqual(states, [true]);
});
