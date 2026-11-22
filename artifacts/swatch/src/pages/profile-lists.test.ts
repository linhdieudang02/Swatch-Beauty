import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MouseEvent } from 'react';
import { ProfileMemberFollowButton, type ProfilePerson } from './profile-lists.tsx';

const person: ProfilePerson = {
  id: 'member-1',
  name: 'Avery Member',
  handle: 'avery',
  avatar: '',
};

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
