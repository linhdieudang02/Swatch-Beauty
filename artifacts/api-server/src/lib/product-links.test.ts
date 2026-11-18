import assert from 'node:assert/strict';
import test from 'node:test';
import { extractProductMetadata, parsePrice } from './product-link-parser';
import { isPublicAddress, validateRetailerUrl } from './product-link-fetch';

const page = (html: string) => ({ html, url: 'https://www.sephora.com/product/example-P12345', retailer: 'Sephora', blocked: false });

test('extracts JSON-LD Product inside a graph, including offer, brand and image', () => {
  const result = extractProductMetadata(page(`<script type="application/ld+json">${JSON.stringify({
    '@graph': [{ '@type': 'Product', name: 'Barrier <b>Cream</b>', brand: { name: 'Test Beauty' },
      image: ['https://cdn.example.com/cream.jpg'], description: '<p>Moisturizing &amp; gentle.</p>',
      offers: { '@type': 'Offer', price: '24.50', priceCurrency: 'USD' } }],
  })}</script>`));
  assert.equal(result.name, 'Barrier Cream');
  assert.equal(result.brand, 'Test Beauty');
  assert.equal(result.price, 24.5);
  assert.equal(result.currency, 'USD');
  assert.equal(result.description, 'Moisturizing & gentle.');
  assert.equal(result.status, 'complete');
});

test('extracts public Open Graph and product-price metadata in either attribute order', () => {
  const result = extractProductMetadata(page(`<meta content="Glow Serum" property="og:title">
    <meta property="og:image" content="/serum.jpg"><meta property="product:price:amount" content="15.90">
    <meta content="GBP" property="product:price:currency"><meta name="description" content="Hydration &amp; glow">`));
  assert.equal(result.name, 'Glow Serum');
  assert.equal(result.image, 'https://www.sephora.com/serum.jpg');
  assert.equal(result.currency, 'GBP');
  assert.equal(result.price, 15.9);
});

test('extracts Amazon public selectors without inventing currency', () => {
  const result = extractProductMetadata({ ...page(`<span id="productTitle">Daily SPF 50</span><a id="bylineInfo">Visit the Test Beauty Store</a><div class="a-price"><span class="a-offscreen">$19.99</span></div><img id="landingImage" src="https://m.media-amazon.com/images/one.jpg">`), url: 'https://www.amazon.com/dp/B00TEST123' });
  assert.equal(result.name, 'Daily SPF 50');
  assert.equal(result.brand, 'Test Beauty');
  assert.equal(result.price, 19.99);
  assert.equal(result.currency, undefined);
  assert.equal(result.status, 'partial');
});

test('blocked pages keep purchase links but do not fabricate product metadata', () => {
  for (const document of [{ ...page(''), blocked: true }, page('<title>Robot Check</title><meta property="og:title" content="Fake product">')]) {
    const result = extractProductMetadata(document);
    assert.equal(result.status, 'blocked');
    assert.equal(result.name, undefined);
    assert.ok(result.warnings.length > 0);
    assert.equal(result.url, document.url);
  }
});

test('partial pages leave unknown fields absent and reject unsafe images', () => {
  const result = extractProductMetadata(page('<meta property="og:title" content="My Cream"><meta property="og:image" content="javascript:alert(1)">'));
  assert.equal(result.name, 'My Cream');
  assert.equal(result.price, undefined);
  assert.equal(result.image, undefined);
  assert.equal(result.status, 'partial');
  assert.ok(result.warnings.length >= 2);
});

test('malformed JSON-LD falls back to page metadata', () => {
  const result = extractProductMetadata(page('<script type="application/ld+json">{ bad json }</script><meta property="og:title" content="Rescue Cream">'));
  assert.equal(result.name, 'Rescue Cream');
});

test('homepage metadata is not treated as a product', () => {
  const result = extractProductMetadata({ ...page('<title>Sephora - Beauty and Makeup</title><meta property="og:title" content="Sephora">'), url: 'https://www.sephora.com/' });
  assert.equal(result.name, undefined);
});

test('multiple variants prompt user review and no retailer ratings are imported', () => {
  const result = extractProductMetadata(page(`<script type="application/ld+json">[{"@type":"Product","name":"Cream 30ml","aggregateRating":{"ratingValue":5,"reviewCount":500}},{"@type":"Product","name":"Cream 60ml"}]</script>`));
  assert.equal(result.name, 'Cream 30ml');
  assert.ok(result.warnings.some(warning => /variants/.test(warning)));
  assert.ok(!('baseCount' in result));
});

test('parses common price formats without treating missing prices as free', () => {
  for (const [input, expected] of [['1,234.50', 1234.5], ['1.234,50', 1234.5], ['19,95', 19.95], ['12.00', 12], [0, 0], ['', undefined], [undefined, undefined], [-2, undefined], ['-$2', undefined], ['10–20', undefined]] as const) {
    assert.equal(parsePrice(input), expected);
  }
});

test('generic retailer titles and soft CAPTCHA pages are not imported as product names', () => {
  const generic = extractProductMetadata({ ...page('<title>Amazon.com</title>'), url: 'https://www.amazon.com/dp/B00TEST123' });
  assert.equal(generic.name, undefined);
  const captcha = extractProductMetadata(page('<title>Amazon.com</title><form action="/errors/validateCaptcha"><input id="captchacharacters"></form>'));
  assert.equal(captcha.status, 'blocked');
});

test('allows known retail hosts, preserves product IDs, and strips tracking', () => {
  const r = validateRetailerUrl('https://global.oliveyoung.com/product/detail?prdtNo=GA123&utm_source=email#buy');
  assert.equal(r.retailer, 'Olive Young');
  assert.equal(r.url.search, '?prdtNo=GA123');
  assert.equal(validateRetailerUrl('https://amzn.to/test').retailer, 'Amazon');
  assert.equal(validateRetailerUrl('https://www.amazon.co.uk/dp/B00TEST123').retailer, 'Amazon');
});

test('rejects private hosts, disguised hosts, credentials, protocols and nonstandard ports', () => {
  for (const url of [
    'https://127.0.0.1/', 'https://169.254.169.254/latest/meta-data', 'https://[::1]/',
    'https://sephora.com.attacker.com/product/1', 'https://attacker.com/sephora.com',
    'http://www.sephora.com/product/1', 'file:///etc/passwd',
    'https://name:password@sephora.com/product/1', 'https://sephora.com:8443/product/1',
  ]) assert.throws(() => validateRetailerUrl(url));
});

test('blocks all private, link-local, loopback, mapped and reserved network addresses', () => {
  for (const address of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.0.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '224.0.0.1', '::1', '::ffff:127.0.0.1', 'fc00::1', 'fe80::1', '2001:db8::1']) {
    assert.equal(isPublicAddress(address), false, address);
  }
  assert.equal(isPublicAddress('8.8.8.8'), true);
  assert.equal(isPublicAddress('2606:4700:4700::1111'), true);
});
