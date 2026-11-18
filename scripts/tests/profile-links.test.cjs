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
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`, { URL })((id) => id === '@/lib/profile-links'
    ? load(path.join(root, 'artifacts/swatch/src/lib/profile-links.ts'))
    : appRequire(id), module, module.exports);
  return module.exports;
}
const { validateProfileLinks, parseProfileLink, PROFILE_LINK_PLATFORMS } = load(path.join(root, 'artifacts/swatch/src/lib/profile-links.ts'));
const { ProfileLinks } = load(path.join(root, 'artifacts/swatch/src/components/profile-links.tsx'));
const links = {
  instagram: 'https://www.instagram.com/swatch-demo/',
  pinterest: 'https://www.pinterest.com/swatch-demo/',
  sephora: 'https://community.sephora.com/t5/user/viewprofilepage/user-id/123',
  yesstyle: 'https://www.yesstyle.com/en/example',
  oliveyoung: 'https://global.oliveyoung.com/example',
};
test('all five platform links normalize, save, and survive serialization', () => {
  assert.equal(PROFILE_LINK_PLATFORMS.length, 5);
  const checked = validateProfileLinks(links);
  assert.equal(Object.keys(checked.errors).length, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(checked.links)), links);
  assert.equal(parseProfileLink('instagram', ' instagram.com/swatch-demo ').url, 'https://instagram.com/swatch-demo');
  assert.equal(parseProfileLink('pinterest', 'http://www.pinterest.com/swatch-demo/').url, links.pinterest);
  assert(parseProfileLink('oliveyoung', 'https://m.oliveyoung.co.kr/example').url);
  assert(parseProfileLink('pinterest', 'https://pin.it/example').url);
});
test('blank and removed fields stay absent without losing the remaining links', () => {
  assert.equal(Object.keys(validateProfileLinks().links).length, 0);
  const checked = validateProfileLinks({ ...links, instagram: '   ', yesstyle: '' });
  assert.equal(Object.keys(checked.links).length, 3);
  assert(!checked.links.instagram);
  assert(!checked.links.yesstyle);
  assert.equal(checked.links.sephora, links.sephora);
});
test('unsafe URLs, lookalike domains, credentials, wrong platforms, and oversized links are rejected', () => {
  for (const url of ['javascript:alert(1)', 'data:text/html,hello', 'https://instagram.com.evil.example/user', 'https://evilinstagram.com/user', 'https://name:password@instagram.com/user', 'https://instagram.com:999/user', 'https://youtube.com/user', 'not a link', 'https://instagram.com/' + 'a'.repeat(2048)]) {
    assert(parseProfileLink('instagram', url).error, url);
  }
  assert(parseProfileLink('pinterest', links.instagram).error);
  assert(parseProfileLink('instagram', 123).error);
});
test('profile links render safely and old profiles without links render nothing', () => {
  const html = renderToStaticMarkup(React.createElement(ProfileLinks, { links }));
  assert.equal((html.match(/<a /g) || []).length, 5);
  assert.equal((html.match(/target="_blank"/g) || []).length, 5);
  assert.equal((html.match(/rel="noopener noreferrer"/g) || []).length, 5);
  for (const { label } of PROFILE_LINK_PLATFORMS) assert(html.includes(label));
  assert.equal(renderToStaticMarkup(React.createElement(ProfileLinks)), '');
  const invalid = renderToStaticMarkup(React.createElement(ProfileLinks, { links: { instagram: 'javascript:alert(1)', pinterest: links.pinterest } }));
  assert(!invalid.includes('javascript:'));
  assert(!invalid.includes('link-profile-instagram'));
  assert(invalid.includes('link-profile-pinterest'));
});
