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
const { renderToStaticMarkup } = appRequire('react-dom/server');
const cache = new Map();

function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const source = fs.readFileSync(file, 'utf8');
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`, {})(
    (id) => {
      if (id === '@/components/kit') return { compact: (count) => count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k` : `${count}` };
      return appRequire(id);
    },
    module,
    module.exports,
  );
  return module.exports;
}

function findElementByTestId(node, testId) {
  if (!React.isValidElement(node)) return undefined;
  if (node.props['data-testid'] === testId) return node;
  const children = Array.isArray(node.props.children) ? node.props.children : [node.props.children];
  for (const child of children) {
    const match = findElementByTestId(child, testId);
    if (match) return match;
  }
  return undefined;
}

const {
  filterProfilePeople,
  filterRatedReviews,
  ProfileCounts,
  ProfileListEmpty,
  ProfileMemberListContent,
  profileListEmptyMessage,
  profileReviewsForViewer,
  ratedReviewVisibilityLabel,
  visibleRatedCount,
} = load(path.join(root, 'artifacts/swatch/src/pages/profile-lists.tsx'));

test('each profile count opens its matching list', () => {
  const opened = [];
  const tree = ProfileCounts({
    followerCount: 12,
    followingCount: 34,
    ratedCount: 5,
    onOpenList: (list) => opened.push(list),
  });
  const buttons = tree.props.children;
  const expected = [
    ['button-profile-followers', 'followers'],
    ['button-profile-following', 'following'],
    ['button-profile-rated', 'rated'],
  ];

  assert.equal(buttons.length, expected.length);
  expected.forEach(([testId, list], index) => {
    assert.equal(buttons[index].props['data-testid'], testId);
    buttons[index].props.onClick();
    assert.equal(opened[index], list);
  });
});

test('people search matches names and handles without case sensitivity', () => {
  const people = [
    { id: '1', name: 'Sofia Chen', handle: 'softglam', avatar: '' },
    { id: '2', name: 'Mina Park', handle: 'rosewater', avatar: '' },
  ];

  assert.deepEqual(filterProfilePeople(people, '  SOFIA  ').map((person) => person.id), ['1']);
  assert.deepEqual(filterProfilePeople(people, 'ROSE').map((person) => person.id), ['2']);
  assert.deepEqual(filterProfilePeople(people, 'rosewater').map((person) => person.id), ['2']);
  assert.deepEqual(filterProfilePeople(people, '@ROSEWATER').map((person) => person.id), ['2']);
});

test('rated search matches product brand, product name, review text, and shade', () => {
  const reviews = [
    { id: '1', userId: 'me', productId: 'balm', text: 'soft, lasting color', shade: 'Rosewood', createdAt: 2 },
    { id: '2', userId: 'me', productId: 'serum', text: 'calming after cleansing', createdAt: 1 },
  ];
  const products = {
    balm: { brand: 'Merit', name: 'Flush Balm' },
    serum: { brand: 'Aster', name: 'Cloud Serum' },
  };

  for (const query of ['merit', 'flush balm', 'lasting color', 'rosewood', 'cloud serum', 'calming']) {
    assert.equal(filterRatedReviews(reviews, products, query).length, 1, query);
  }
  assert.deepEqual(filterRatedReviews(reviews, products, 'no matching item'), []);
});

test('empty and filtered lists show the appropriate message', () => {
  assert.equal(profileListEmptyMessage('followers', '', { followers: 0, following: 2 }), 'No followers yet.');
  assert.equal(profileListEmptyMessage('following', '', { followers: 2, following: 0 }), 'Not following anyone yet.');
  assert.equal(profileListEmptyMessage('rated', '', { followers: 0, following: 0 }), 'No rated products yet.');
  assert.equal(profileListEmptyMessage('followers', 'nobody', { followers: 4, following: 0 }), 'No people match your search.');
  assert.equal(profileListEmptyMessage('rated', 'unknown', { followers: 0, following: 0 }), 'No rated products match your search.');

  const html = renderToStaticMarkup(React.createElement(ProfileListEmpty, {
    list: 'rated', search: 'unknown', followers: 0, following: 0,
  }));
  assert(html.includes('data-testid="empty-profile-rated"'));
  assert(html.includes('No rated products match your search.'));
});

test('follower and following lists show their loading state while data is pending', () => {
  for (const list of ['followers', 'following']) {
    const html = renderToStaticMarkup(React.createElement(ProfileMemberListContent, {
      list,
      isPending: true,
      isError: false,
      onRetry: () => {},
      children: React.createElement('p', null, 'A member row'),
    }));

    assert(html.includes(`data-testid="status-profile-${list}-loading"`));
    assert(html.includes('Loading member list…'));
    assert(!html.includes('A member row'));
  }
});

test('failed follower and following lists show an error and retry the refresh', () => {
  for (const list of ['followers', 'following']) {
    let refreshCount = 0;
    const errorView = ProfileMemberListContent({
      list,
      isPending: false,
      isError: true,
      hasData: false,
      onRetry: () => { refreshCount += 1; },
      children: React.createElement('p', null, 'A member row'),
    });
    const html = renderToStaticMarkup(errorView);
    const retryButton = findElementByTestId(errorView, `button-retry-profile-${list}`);

    assert(html.includes(`data-testid="status-profile-${list}-error"`));
    assert(html.includes('Member lists could not load.'));
    assert(html.includes(`data-testid="button-retry-profile-${list}"`));
    assert(retryButton);
    assert.equal(retryButton.props.children, 'Retry');
    retryButton.props.onClick();
    assert.equal(refreshCount, 1);
    assert(!html.includes('A member row'));
  }
});

test('cached member rows stay visible when a background refresh fails', () => {
  const html = renderToStaticMarkup(React.createElement(ProfileMemberListContent, {
    list: 'following',
    isPending: false,
    isError: true,
    hasData: true,
    onRetry: () => {},
    children: React.createElement('a', { 'data-testid': 'link-profile-person-cached' }, 'Sofia Chen'),
  }));

  assert(html.includes('Member lists could not load.'));
  assert(html.includes('data-testid="link-profile-person-cached"'));
  assert(html.includes('Sofia Chen'));
});

test('member rows render after a failed list recovers', () => {
  const html = renderToStaticMarkup(React.createElement(ProfileMemberListContent, {
    list: 'followers',
    isPending: false,
    isError: false,
    onRetry: () => {},
    children: React.createElement('a', { 'data-testid': 'link-profile-person-recovered' }, 'Mina Park'),
  }));

  assert(html.includes('data-testid="link-profile-person-recovered"'));
  assert(html.includes('Mina Park'));
  assert(!html.includes('Member lists could not load.'));
});

test('hidden reviews stay private but remain visible to their owner', () => {
  const reviews = [
    { id: 'visible', userId: 'me', productId: 'one', text: 'visible review', createdAt: 1 },
    { id: 'hidden', userId: 'me', productId: 'two', text: 'private review phrase', moderationStatus: 'hidden', createdAt: 2 },
    { id: 'other', userId: 'someone-else', productId: 'three', text: 'other review', createdAt: 3 },
  ];
  const publicReviews = profileReviewsForViewer(reviews, 'me', false);
  const ownerReviews = profileReviewsForViewer(reviews, 'me', true);

  assert.deepEqual(publicReviews.map((review) => review.id), ['visible']);
  assert.deepEqual(ownerReviews.map((review) => review.id), ['hidden', 'visible']);
  assert.equal(visibleRatedCount(ownerReviews), 1);
  assert.deepEqual(filterRatedReviews(ownerReviews, {}, 'private review phrase').map((review) => review.id), ['hidden']);
  assert.equal(ratedReviewVisibilityLabel(ownerReviews[0]), 'Hidden from community');
  assert.equal(ratedReviewVisibilityLabel(ownerReviews[1]), 'Your rating');
});
