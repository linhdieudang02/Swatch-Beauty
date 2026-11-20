import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, pool, productListingDetailsTable } from '@workspace/db';
import { extractListingTags } from './product-listing-parser';
import { matchesListingIdentity, saveListingResult, listProductListings } from './product-listing';
import { robotsPermits, validateProductSource } from './product-source';
const source = 'https://brand.example.com/products/real-product';
const id = `qa-listing-${randomUUID()}`;
after(async () => { await db.delete(productListingDetailsTable).where(eq(productListingDetailsTable.productId, id)); await pool.end(); });

test('explicit skin and hair labels become tags; negative suitability is not promoted', () => {
  const { details, evidence } = extractListingTags('<main><p>Skin types: Dry, Combination; not suitable for oily skin</p><p>Hair types: Wavy, Curly, Coily</p></main>', source);
  assert.deepEqual(details.skinTypes, ['Dry', 'Combination']);
  assert.deepEqual(details.hairTypes, ['Wavy', 'Curly', 'Coily']);
  assert(evidence.every(e => e.sourceUrl === source && !!e.checkedAt));
});
test('ingredients, reviews, and recommended products cannot imply skin types or notes', () => {
  const html = '<main><p>Ingredients: Water, Hyaluronic Acid, Vanilla Extract</p><div class="reviews"><p>Skin types: Oily</p><p>Top: Mango</p></div><div class="recommendations"><p>Hair types: Curly</p></div></main>';
  assert.deepEqual(extractListingTags(html, source).details, {});
});
test('pyramid labels stay separate even when HTML concatenates them without spaces', () => {
  const { details } = extractListingTags('<main><p>Top: Honeysuckle, Bergamot, Orange BlossomMiddle: Madagascar Vanilla, Orchid, PeonyDry Down: Praline, White Cedarwood, Musk</p></main>', source);
  assert.deepEqual(details.topNotes, ['Honeysuckle', 'Bergamot', 'Orange Blossom']);
  assert.deepEqual(details.heartNotes, ['Madagascar Vanilla', 'Orchid', 'Peony']);
  assert.deepEqual(details.baseNotes, ['Praline', 'White Cedarwood', 'Musk']);
  assert(details.fragranceNotes?.every(n => !n.includes(':')));
});
test('inline note pyramids and explanatory prose do not become invented notes', () => {
  const { details } = extractListingTags('<main><p>Top: Pink Pepper / Heart: Iris / Base: Ambrette + Ambrox.</p><strong>Bottom Notes:</strong><p>These are usually the most sensual notes.</p></main>', source);
  assert.deepEqual(details.fragranceNotes, ['Pink Pepper', 'Iris', 'Ambrette', 'Ambrox']);
});
test('JSON-LD reads only the primary Product, not another suggested Product', () => {
  const html = `<script type="application/ld+json">${JSON.stringify([{ '@type': 'Product', name: 'Main product' }, {
    '@type': 'Product', name: 'Other product', additionalProperty: [{ name: 'Skin types', value: 'Oily' }],
  }])}</script>`;
  assert.deepEqual(extractListingTags(html, source).details, {});
});
test('fragrance family compounds remain intact and note casing is normalized', () => {
  const { details } = extractListingTags('<p>Fragrance family: Warm &amp; Spicy</p><p>Top notes: BERGAMOT, cassis</p>', source);
  assert.deepEqual(details.fragranceFamily, ['Warm & Spicy']);
  assert.deepEqual(details.topNotes, ['Bergamot', 'Cassis']);
  assert.deepEqual(extractListingTags('<b>Top</b><p>Top</p>', source).details, {});
  assert.deepEqual(extractListingTags('<p>Base: Sandalwood See All Ingredients</p>', source).details.baseNotes, ['Sandalwood']);
  assert.deepEqual(extractListingTags('<p>Key Ingredients: Infused with bamboo extract for long, full lashes with light as air feel</p>', source).details.keyIngredients, ['bamboo extract']);
});
test('identity checks require brand, distinctive names, and the correct concentration', () => {
  const product = { id: 'test', name: 'Vanilla Woods Eau de Parfum', brand: 'The 7 Virtues' };
  assert(matchesListingIdentity(product, 'Vanilla Woods - 50ml', 'The7Virtues'));
  assert(matchesListingIdentity(product, 'Vanilla Woods - 50ml', undefined, 'https://the7virtues.com/products/vanilla-woods'));
  assert(!matchesListingIdentity(product, 'Vanilla Woods', 'Unrelated Brand'));
  assert(!matchesListingIdentity(product, 'Vanilla Woods Eau de Toilette', 'The 7 Virtues'));
  assert(!matchesListingIdentity(product, 'Home', 'The 7 Virtues'));
});
test('robots rules prefer the named crawler and the longest matching allow rule', () => {
  assert(!robotsPermits('User-agent: *\nDisallow: /products', '/products/example'));
  assert(robotsPermits('User-agent: *\nDisallow: /products\nAllow: /products/public', '/products/public'));
  assert(robotsPermits('User-agent: *\nDisallow: /\nUser-agent: SwatchProductImporter\nAllow: /products', '/products/example'));
  assert(!robotsPermits('User-agent: *\nDisallow: /*?*', '/products/example?secret=1'));
});
test('source validation rejects private-looking hosts, credentials, unsafe ports, and non-HTTPS', () => {
  for (const url of ['http://brand.com/a', 'https://127.0.0.1/a', 'https://localhost/a', 'https://x.internal/a', 'https://user:pass@brand.com/a', 'https://brand.com:8080/a']) assert.throws(() => validateProductSource(url));
  assert.equal(validateProductSource('https://brand.com/products/a?utm_source=ad').url.href, 'https://brand.com/products/a');
});
test('blocked refreshes keep prior source-backed values and their original checked date', async () => {
  const oldDate = '2026-01-01T00:00:00.000Z';
  await saveListingResult({ id, details: { skinTypes: ['Dry'] }, evidence: [{
    field: 'skinTypes', values: ['Dry'], sourceUrl: source, checkedAt: oldDate, quote: 'Skin types: Dry',
  }], status: 'enriched', warnings: [], checkedAt: oldDate });
  await saveListingResult({ id, details: {}, evidence: [], status: 'blocked', warnings: ['Source blocked.'], checkedAt: new Date().toISOString() });
  const record = (await listProductListings()).find(r => r.id === id)!;
  assert.equal(record.status, 'blocked');
  assert.deepEqual(record.details.skinTypes, ['Dry']);
  assert.equal(record.evidence[0].checkedAt, oldDate);
  await saveListingResult({ id, details: { hairTypes: ['Curly'] }, evidence: [{
    field: 'hairTypes', values: ['Curly'], sourceUrl: source, checkedAt: oldDate, quote: 'Hair types: Curly',
  }], status: 'enriched', warnings: [], checkedAt: new Date().toISOString() });
  const refreshed = (await listProductListings()).find(r => r.id === id)!;
  assert.deepEqual(refreshed.details, { hairTypes: ['Curly'] }, 'a successful re-extraction replaces obsolete claims from that same source');
});
