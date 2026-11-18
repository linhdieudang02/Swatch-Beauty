const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const apiRequire = createRequire(path.join(root, 'artifacts/api-server/package.json'));
const appRequire = createRequire(path.join(root, 'artifacts/swatch/package.json'));
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  const require = id => {
    if (id.startsWith('./')) return load(path.resolve(path.dirname(file), `${id}.ts`));
    if (id === '@/lib/pin-links') return load(path.join(root, 'artifacts/swatch/src/lib/pin-links.ts'));
    return file.includes('/api-server/') ? apiRequire(id) : appRequire(id);
  };
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`, { URL, Buffer, setTimeout, clearTimeout })(require, module, module.exports);
  return module.exports;
}
const { validatePinUrl, extractPinMetadata } = load(path.join(root, 'artifacts/api-server/src/lib/pin-link-preview.ts'));
const { validateRetailerUrl, isPublicAddress, fetchRetailerDocument } = load(path.join(root, 'artifacts/api-server/src/lib/product-link-fetch.ts'));
const { publicPinUrl, droppedPinUrl } = load(path.join(root, 'artifacts/swatch/src/lib/pin-links.ts'));
const doc = html => ({ html, url: 'https://www.pinterest.com/pin/123/', retailer: 'Pinterest', blocked: false });

test('pin imports allow requested social and retailer sites without broadening product imports', () => {
  const urls = ['https://www.instagram.com/instagram/', 'https://pin.it/abc', 'https://www.pinterest.com/pin/123/', 'https://www.sephora.com/product/P123', 'https://www.yesstyle.com/en/a/info.html/pid.123', 'https://global.oliveyoung.com/product/detail?prdtNo=GA123', 'https://www.amazon.com/dp/B000000001'];
  for (const url of urls) assert(validatePinUrl(url).retailer);
  assert.throws(() => validateRetailerUrl(urls[0]), /not supported/);
  assert(!validatePinUrl(urls[0] + '?igsh=tracking&utm_source=share').url.search);
  for (const url of ['https://community.sephora.com/t5/user/viewprofilepage/user-id/123', 'https://m.oliveyoung.co.kr/m/goods/getGoodsDetail.do?goodsNo=123', 'https://m.yesstyle.com/en/example']) assert(validatePinUrl(url).retailer);
});
test('untrusted hosts, internal URLs, schemes, credentials, and ports are rejected', () => {
  for (const url of ['http://instagram.com/a', 'https://instagram.com.evil.example/a', 'https://evilinstagram.com/a', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://169.254.169.254/', 'https://user:pass@instagram.com/a', 'https://instagram.com:444/a', 'file:///etc/passwd', 'https://example.com/']) {
    assert.throws(() => validatePinUrl(url));
  }
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1']) assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress('8.8.8.8'), true);
});
test('shared fetcher applies pin-specific validation before DNS or network access', async () => {
  let calls = 0;
  await assert.rejects(fetchRetailerDocument('https://instagram.com/first', raw => {
    calls++;
    // Fail before DNS or network. The shared fetcher invokes the supplied
    // validator rather than using an unrestricted redirect-following fetch.
    assert.equal(raw, 'https://instagram.com/first');
    throw new Error('stop-before-network');
  }), /stop-before-network/);
  assert.equal(calls, 1);
});
test('Open Graph and Twitter metadata become plain editable pin details', () => {
  const result = extractPinMetadata(doc('<title>Fallback</title><meta property="og:title" content="Pink &amp; peach"><meta name="twitter:description" content="A &lt;b&gt;soft&lt;/b&gt; look"><meta property="og:image" content="/images/look.jpg">'));
  assert.equal(result.status, 'complete');
  assert.equal(result.title, 'Pink & peach');
  assert.equal(result.description, 'A soft look');
  assert.equal(result.image, 'https://www.pinterest.com/images/look.jpg');
});
test('shopping product JSON-LD provides a preview when Open Graph is absent', () => {
  const html = '<script type="application/ld+json">' + JSON.stringify({ '@type': 'Product', name: 'Example serum', description: 'A product description', image: '/serum.jpg' }) + '</script>';
  const result = extractPinMetadata({ html, url: 'https://www.sephora.com/product/P123', retailer: 'Sephora', blocked: false });
  assert.equal(result.title, 'Example serum');
  assert.equal(result.description, 'A product description');
  assert.equal(result.image, 'https://www.sephora.com/serum.jpg');
  assert.equal(result.status, 'complete');
});
test('blocked, private, missing, or metadata-free pages are explicit and never invent previews', () => {
  for (const title of ['Log in to Instagram', 'Access Denied', 'Page Not Found', 'Just a moment…']) {
    const result = extractPinMetadata(doc(`<title>${title}</title><meta property="og:image" content="https://cdn.example.com/login.jpg">`));
    assert.equal(result.status, 'blocked');
    assert(!result.image);
    assert(!result.title);
    assert(result.warnings.length);
  }
  const empty = extractPinMetadata(doc('<title>Pinterest</title>'));
  assert.equal(empty.status, 'partial');
  assert(!empty.title);
  assert(!empty.image);
  assert(extractPinMetadata({ ...doc(''), blocked: true }).warnings.length);
});
test('unsafe preview images are omitted and metadata lengths are bounded', () => {
  for (const image of ['javascript:alert(1)', 'http://example.com/a.jpg', 'https://localhost/a', 'https://127.0.0.1/a', 'https://user:secret@example.com/a.jpg']) {
    assert(!extractPinMetadata(doc(`<meta property="og:image" content="${image}">`)).image);
  }
  const result = extractPinMetadata(doc(`<meta property="og:title" content="${'a'.repeat(500)}"><meta name="description" content="${'b'.repeat(4000)}">`));
  assert.equal(result.title.length, 300);
  assert.equal(result.description.length, 2000);
});
test('pasted and dropped links normalize and unsafe saved anchors cannot render', () => {
  assert.equal(publicPinUrl(' www.instagram.com/instagram/ '), 'https://www.instagram.com/instagram/');
  assert.equal(droppedPinUrl('# shared link\r\nhttps://pin.it/abc\r\n'), 'https://pin.it/abc');
  assert.equal(droppedPinUrl('Look at this: https://www.pinterest.com/pin/123/'), 'https://www.pinterest.com/pin/123/');
  for (const value of ['javascript:alert(1)', 'https://localhost/a', 'https://10.0.0.1/a', 'https://user:pass@example.com/a', 'http://example.com']) assert(!publicPinUrl(value));
});
test('saved link cards safely render metadata, source labels, and link-only pins', () => {
  const React = appRequire('react');
  const { renderToStaticMarkup } = appRequire('react-dom/server');
  const { LinkPinPreview } = load(path.join(root, 'artifacts/swatch/src/components/link-pin-preview.tsx'));
  const fixture = { title: '<script>not markup</script>', description: 'Example description', img: 'https://cdn.example.com/a.jpg', siteName: 'Pinterest', link: 'https://pin.it/abc' };
  const html = renderToStaticMarkup(React.createElement(LinkPinPreview, { pin: JSON.parse(JSON.stringify(fixture)) }));
  assert(html.includes('&lt;script&gt;'));
  assert(!html.includes('<script>'));
  assert(html.includes('Pinterest'));
  assert(html.includes('referrerPolicy="no-referrer"'));
  const linkOnly = renderToStaticMarkup(React.createElement(LinkPinPreview, { pin: { link: 'https://pin.it/abc' } }));
  assert(linkOnly.includes('Saved inspiration'));
  assert(!linkOnly.includes('<img'));
});
