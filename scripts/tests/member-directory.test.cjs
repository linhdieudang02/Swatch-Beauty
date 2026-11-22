const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');

const root = path.resolve(__dirname, '../..');
const appRequire = createRequire(path.join(root, 'artifacts/swatch/package.json'));
const React = appRequire('react');
const cache = new Map();

function load(file, stubs = {}) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const source = fs.readFileSync(file, 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`, {})(
    (id) => Object.hasOwn(stubs, id) ? stubs[id] : appRequire(id),
    module,
    module.exports,
  );
  return module.exports;
}

const {
  flattenMemberDirectoryPages,
  isInvalidMemberDirectoryCursorError,
  memberDirectoryParams,
} = load(
  path.join(root, 'artifacts/swatch/src/lib/member-directory.ts'),
);
const { DirectoryMemberCard, DirectoryMemberFollowButton } = load(
  path.join(root, 'artifacts/swatch/src/components/directory-member-card.tsx'),
  {
    '@/components/kit': { Avatar: () => React.createElement('span', { 'data-testid': 'avatar' }) },
  },
);

test('loading another member page keeps the search and advances the cursor', () => {
  const firstPage = memberDirectoryParams('  rose  ', undefined);
  const secondPage = memberDirectoryParams('  rose  ', 'member-cursor');
  const emptySearch = memberDirectoryParams('   ', 'another-cursor');
  assert.equal(firstPage.q, 'rose');
  assert.equal(firstPage.cursor, undefined);
  assert.equal(secondPage.q, 'rose');
  assert.equal(secondPage.cursor, 'member-cursor');
  assert.equal(emptySearch.q, undefined);
  assert.equal(emptySearch.cursor, 'another-cursor');
});

test('invalid cursor responses are distinguished from retryable provider errors', () => {
  assert.equal(isInvalidMemberDirectoryCursorError({
    status: 409,
    data: { code: 'INVALID_CURSOR', error: 'Restart the directory.' },
  }), true);
  assert.equal(isInvalidMemberDirectoryCursorError({
    status: 503,
    data: { error: 'Temporarily unavailable.' },
  }), false);
});

test('member pages append their profiles in page order', () => {
  const pages = [
    { members: [{ id: 'one', name: 'First Member', handle: 'first', avatar: '' }], nextOffset: 1 },
    { members: [{ id: 'two', name: 'Second Member', handle: 'second', avatar: '' }], nextOffset: null },
  ];
  assert.equal(flattenMemberDirectoryPages(pages).map(({ id }) => id).join(','), 'one,two');
  assert.equal(flattenMemberDirectoryPages(undefined).length, 0);
});

test('directory card keeps profile navigation separate from follow controls', () => {
  const member = { id: 'member-42', name: 'Avery Member', handle: 'avery', avatar: '' };
  let toggles = 0;
  const card = DirectoryMemberCard({
    member,
    isFollowing: false,
    isPending: false,
    isLoadingFollowState: false,
    onToggleFollow: () => { toggles += 1; },
  });
  assert.equal(card.props['data-testid'], 'card-directory-member-member-42');
  const [profileLink, followButtonElement] = card.props.children;
  const followButton = DirectoryMemberFollowButton(followButtonElement.props);
  assert.equal(profileLink.props.href, '/u/member-42');
  assert.equal(profileLink.props['data-testid'], 'link-directory-member-member-42');
  assert.equal(profileLink.props.className.includes('flex-1'), true);
  assert.equal(followButton.props['aria-pressed'], false);
  assert.equal(followButton.props['aria-label'], 'Follow Avery Member');
  assert.equal(followButton.props.children, 'Follow');
  followButton.props.onClick();
  assert.equal(toggles, 1);

  const followedCard = DirectoryMemberCard({
    member,
    isFollowing: true,
    isPending: false,
    isLoadingFollowState: false,
    onToggleFollow: () => {},
  });
  const followed = DirectoryMemberFollowButton(followedCard.props.children[1].props);
  assert.equal(followed.props['aria-pressed'], true);
  assert.equal(followed.props['aria-label'], 'Unfollow Avery Member');
  assert.equal(followed.props.children, 'Following');

  const pendingCard = DirectoryMemberCard({
    member,
    isFollowing: false,
    isPending: true,
    isLoadingFollowState: false,
    onToggleFollow: () => {},
  });
  const pending = DirectoryMemberFollowButton(pendingCard.props.children[1].props);
  assert.equal(pending.props.disabled, true);
  assert.equal(pending.props.children, 'Saving…');

  const loadingCard = DirectoryMemberCard({
    member,
    isFollowing: false,
    isPending: false,
    isLoadingFollowState: true,
    onToggleFollow: () => {},
  });
  const loading = DirectoryMemberFollowButton(loadingCard.props.children[1].props);
  assert.equal(loading.props.disabled, true);
  assert.equal(loading.props.children, 'Checking…');

  const [avatar, text] = profileLink.props.children;
  assert.equal(avatar.props.user.id, member.id);
  assert.equal(text.props.children[0].props.children, member.name);
  assert.equal(text.props.children[1].props.children.join(''), `@${member.handle}`);
});
