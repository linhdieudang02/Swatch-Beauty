const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '../..');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const source = fs.readFileSync(file, 'utf8').replaceAll('import.meta.env.BASE_URL', JSON.stringify('/'));
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(`(function(require,module,exports){${js}\n})`, { console, URL, Set, Map })((id) => {
    if (id === '@workspace/product-identity') return load(path.join(root, 'lib/product-identity/src/index.ts'));
    return load(path.resolve(path.dirname(file), `${id}.ts`));
  }, module, module.exports);
  return module.exports;
}
const identity = load(path.join(root, 'lib/product-identity/src/index.ts'));
test('canonical retailer IDs ignore tracking, selected shade, and regional Sephora paths', () => {
  const groups = [
    ['https://www.sephora.com/product/P519637?skuId=123', 'https://www.sephora.com/ca/en/product/dior-oil-P519637?utm_campaign=test'],
    ['https://www.yesstyle.com/en/product/info.html/pid.1052684695?utm_source=test', 'https://www.yesstyle.com/en/another-name/info.html/pid.1052684695'],
    ['https://global.oliveyoung.com/product/detail?prdtNo=GA210002626&utm_source=x', 'https://global.oliveyoung.com/product/detail?other=1&prdtNo=GA210002626'],
    ['https://www.ulta.com/p/gloss-pimprod2020260?sku=22', 'https://www.ulta.com/foo?productId=pimprod2020260'],
    ['https://www.amazon.com/gp/aw/d/B012345678?tag=abc', 'https://www.amazon.com/something/dp/B012345678/ref=test'],
  ];
  for (const group of groups) assert.equal(identity.productLinkKey(group[0]), identity.productLinkKey(group[1]));
});
test('different variants and exact identities are handled conservatively', () => {
  assert.notEqual(identity.productLinkKey('https://shop.example/p/oil?variant=small'), identity.productLinkKey('https://shop.example/p/oil?variant=large'));
  const a = { brand: 'Lancôme', name: 'Daily Serum', domain: 'skincare' };
  assert(identity.sameProduct(a, { ...a, brand: 'lancome', name: ' DAILY  SERUM™ ' }));
  assert(!identity.sameProduct(a, { ...a, name: 'Night Serum' }));
  assert(!identity.sameProduct({ ...a, brand: 'Unknown brand' }, { ...a, brand: 'Unknown brand' }));
  assert(!identity.sameProduct({ ...a, sourceUrl: 'https://amazon.com/dp/B012345678' }, { ...a, sourceUrl: 'https://amazon.com/dp/B087654321' }));
  assert(!identity.sameProduct(a, { ...a, domain: 'haircare' }));
});
test('retailer searches are not product identities', () => {
  const p = { name: '', brand: '', retailers: [{ url: 'https://shop.example/search?q=cream', kind: 'search' }] };
  assert.equal(identity.productLinks(p).length, 0);
});
test('the server index matches all bundled catalog identities and purchase keys', () => {
  const { PRODUCTS } = load(path.join(root, 'artifacts/swatch/src/lib/data.ts'));
  const { builtinIdentities } = load(path.join(root, 'artifacts/api-server/src/lib/builtin-identities.ts'));
  assert.equal(builtinIdentities.length, PRODUCTS.length);
  for (const p of PRODUCTS) {
    const indexed = builtinIdentities.find(i => i.id === p.id);
    assert(indexed, p.id);
    assert.equal(indexed.identityKey, identity.productIdentityKey(p), p.id);
    assert.deepEqual(Array.from(indexed.keys).sort(), Array.from(identity.productLinks(p), identity.productLinkKey).sort(), p.id);
  }
});
