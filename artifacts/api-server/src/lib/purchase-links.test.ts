import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, purchaseLinkSuggestionsTable as suggestions, catalogLinksTable as links, catalogProductsTable as products } from '@workspace/db';
import { SuggestPurchaseLinkBody, ResolvePurchaseLinkReviewBody } from '@workspace/api-zod';
import { productLinkKey } from '@workspace/product-identity';
import { registerProduct, catalogMatches } from './product-catalog';
import { approvedPurchaseLinks, cleanPurchaseLink, purchaseLinkReviews, resolvePurchaseLink, suggestPurchaseLink } from './purchase-links';

const run = randomUUID();
const ids: string[] = [];
const url = (suffix: string) => `https://retailer.example.com/products/${run}/${suffix}`;
async function fixture(label: string) {
  const registered = await registerProduct({
    product: { name: `QA buy link ${run} ${label}`, brand: `QA buy link ${run}`, domain: 'haircare',
      category: 'Shampoos', type: 'Shampoo', img: '/img/product-placeholder.svg', price: 7,
      desc: 'Temporary integration fixture', finish: 'unspecified', aesthetics: [], shades: [],
      sourceUrl: url(`original-${label}`) },
    confirmDistinct: true,
  });
  ids.push(registered.id);
  return registered.id;
}
after(async () => {
  if (ids.length) {
    await db.delete(suggestions).where(inArray(suggestions.productId, ids));
    await db.delete(links).where(inArray(links.productId, ids));
    await db.delete(products).where(inArray(products.id, ids));
  }
  await pool.end();
});

test('purchase URLs remove trackers and reject credentials, scripts, local/IP hosts and custom ports', () => {
  const clean = cleanPurchaseLink({ name: ' Retailer ', url: 'https://shop.example.com/item?sku=10&utm_source=x&tag=affiliate#reviews', regionNote: ' US ' });
  assert.deepEqual(clean, { name: 'Retailer', url: 'https://shop.example.com/item?sku=10', regionNote: 'US' });
  for (const bad of ['javascript:alert(1)', 'http://shop.example.com/item', 'https://user:pass@shop.example.com/item',
    'https://localhost/item', 'https://127.0.0.1/item', 'https://[::1]/item', 'https://2130706433/item',
    'https://shop.local/item', 'https://shop.example.com:9443/item'])
    assert.throws(() => cleanPurchaseLink({ name: 'Retailer', url: bad }), { status: 400 });
  assert.throws(() => cleanPurchaseLink({ name: ' ', url: url('blank') }), { status: 400 });
  assert.equal(SuggestPurchaseLinkBody.strict().safeParse({ name: 'Shop', url: url('x'), status: 'approved' }).success, false);
  assert.equal(ResolvePurchaseLinkReviewBody.strict().safeParse({ action: 'approve', note: 'ok', reviewerId: 'spoof' }).success, false);
});

test('simultaneous canonical duplicates create one pending suggestion and no public link or matching alias', async () => {
  const id = await fixture('duplicate');
  const outcomes = await Promise.allSettled([
    suggestPurchaseLink(id, `submitter-a-${run}`, { name: 'Shop', url: `${url('duplicate')}?utm_source=a` }),
    suggestPurchaseLink(id, `submitter-b-${run}`, { name: 'Shop', url: `${url('duplicate')}?utm_source=b#foo` }),
  ]);
  assert.equal(outcomes.filter(o => o.status === 'fulfilled').length, 1);
  assert.equal((outcomes.find(o => o.status === 'rejected') as PromiseRejectedResult).reason.status, 409);
  assert.deepEqual(await approvedPurchaseLinks(id), []);
  assert.equal((await catalogMatches({ name: '', brand: '', sourceUrl: url('duplicate') })).exact, undefined);
  const queue = (await purchaseLinkReviews('pending')).find(r => r.productId === id)!;
  assert(queue);
  assert(!('submitterId' in queue));
  assert(!('reviewerId' in queue));
  await assert.rejects(suggestPurchaseLink(id, `submitter-${run}`, { name: 'Original', url: url('original-duplicate') }), { status: 409 });
});

test('approval publishes only safe fields, adds identity alias, and leaves original product payload untouched', async () => {
  const id = await fixture('approval');
  const [before] = await db.select().from(products).where(eq(products.id, id));
  const receipt = await suggestPurchaseLink(id, `submitter-${run}`, { name: 'Another Shop', url: url('approved'), regionNote: 'US shipping' });
  assert.deepEqual(await approvedPurchaseLinks(id), []);
  await assert.rejects(resolvePurchaseLink(receipt.id, 'reviewer', { action: 'approve', note: '  ' }), { status: 400 });
  await resolvePurchaseLink(receipt.id, `reviewer-${run}`, { action: 'approve', note: 'Verified exact product, formula and variant.' });
  const published = await approvedPurchaseLinks(id);
  assert.equal(published.length, 1);
  assert.equal(published[0].url, url('approved'));
  assert(published[0].reviewedAt);
  for (const privateField of ['submitterId', 'reviewerId', 'resolutionNote', 'createdAt', 'linkKey', 'status'])
    assert(!(privateField in published[0]));
  assert.equal((await catalogMatches({ name: '', brand: '', sourceUrl: url('approved') })).exact?.id, id);
  const [after] = await db.select().from(products).where(eq(products.id, id));
  assert.deepEqual(after.payload, before.payload);
  const [audit] = await db.select().from(suggestions).where(eq(suggestions.id, receipt.id));
  assert.equal(audit.reviewerId, `reviewer-${run}`);
  assert.equal(audit.status, 'approved');
  await assert.rejects(resolvePurchaseLink(receipt.id, 'another-reviewer', { action: 'reject', note: 'stale decision' }), { status: 409 });
  // Existing metadata moderation can withdraw an incorrectly matched alias.
  await db.delete(links).where(eq(links.key, productLinkKey(url('approved'))));
  assert.deepEqual(await approvedPurchaseLinks(id), []);
});

test('rejection never publishes; a newly submitted correction may be reviewed again', async () => {
  const id = await fixture('reject');
  const receipt = await suggestPurchaseLink(id, `submitter-${run}`, { name: 'Wrong variant', url: url('rejected') });
  await resolvePurchaseLink(receipt.id, `reviewer-${run}`, { action: 'reject', note: 'This is a different formula.' });
  assert.deepEqual(await approvedPurchaseLinks(id), []);
  assert.equal((await catalogMatches({ name: '', brand: '', sourceUrl: url('rejected') })).exact, undefined);
  const again = await suggestPurchaseLink(id, `submitter-${run}`, { name: 'Corrected context', url: url('rejected') });
  assert.notEqual(again.id, receipt.id);
  assert.equal(again.status, 'pending');
});

test('two products cannot gain the same purchase identity, even with competing pending suggestions', async () => {
  const a = await fixture('conflict-a'), b = await fixture('conflict-b');
  const first = await suggestPurchaseLink(a, `submitter-${run}`, { name: 'Shop', url: url('competing') });
  const second = await suggestPurchaseLink(b, `submitter-${run}`, { name: 'Shop', url: url('competing') });
  await resolvePurchaseLink(first.id, 'reviewer', { action: 'approve', note: 'Exact match confirmed.' });
  await assert.rejects(resolvePurchaseLink(second.id, 'reviewer', { action: 'approve', note: 'Try conflict' }), { status: 409 });
  assert.deepEqual(await approvedPurchaseLinks(b), []);
  const [pending] = await db.select().from(suggestions).where(eq(suggestions.id, second.id));
  assert.equal(pending.status, 'pending');
  assert.equal((await catalogMatches({ name: '', brand: '', sourceUrl: url('competing') })).exact?.id, a);
});

test('persistent submission limit and missing-product handling fail explicitly', async () => {
  const id = await fixture('rate-limit'), submitter = `rate-limited-${run}`;
  for (let i = 0; i < 10; i++)
    await suggestPurchaseLink(id, submitter, { name: 'QA Shop', url: url(`limited-${i}`) });
  await assert.rejects(suggestPurchaseLink(id, submitter, { name: 'QA Shop', url: url('limited-11') }), { status: 429 });
  await assert.rejects(suggestPurchaseLink(`missing-${run}`, 'missing-product-submitter', { name: 'QA Shop', url: url('missing') }), { status: 404 });
});
