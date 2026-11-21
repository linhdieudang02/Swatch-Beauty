import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { db, pool, catalogLinksTable, catalogProductsTable } from '@workspace/db';
import { BulkRegisterCatalogProductsBody, RegisterCatalogProductBody, type CatalogRegistrationInput } from '@workspace/api-zod';
import { CatalogConflict, catalogMatches, listCatalog, registerProduct, registerProductsBulk } from './product-catalog';

const run = randomUUID();
const created = new Set<string>();
const input = (label: string, url: string): CatalogRegistrationInput => ({
  product: {
    brand: `QA Swatch ${run}`, name: `Temporary ${label}`, domain: 'skincare', category: 'Serums',
    type: 'Serum', price: 0, priceKnown: false, img: '/img/product-placeholder.svg',
    desc: 'Temporary regression test metadata; removed after the test.', finish: 'unspecified',
    aesthetics: [], shades: [], sourceUrl: url,
  },
});
async function register(p: CatalogRegistrationInput) {
  const result = await registerProduct(p);
  if (!result.duplicate) created.add(result.id);
  return result;
}
after(async () => {
  if (created.size) {
    const ids = [...created];
    await db.transaction(async tx => {
      await tx.delete(catalogLinksTable).where(inArray(catalogLinksTable.productId, ids));
      await tx.delete(catalogProductsTable).where(inArray(catalogProductsTable.id, ids));
    });
  }
  await pool.end();
});
test('simultaneous imports share one ID even when names differ', async () => {
  const url = `https://example.com/qa/${run}/concurrent`;
  const values = await Promise.all(Array.from({ length: 8 }, (_, i) => register(input(`concurrent-${i}`, `${url}?utm_source=user-${i}`))));
  assert.equal(new Set(values.map(v => v.id)).size, 1);
  assert.equal(values.filter(v => !v.duplicate).length, 1);
  const match = await catalogMatches({ name: '', brand: '', sourceUrl: url });
  assert.equal(match.exact?.id, values[0]!.id);
});
test('exact brand and name reuse one entry across retailer URLs and remember aliases', async () => {
  const first = await register(input('exact', `https://example.com/qa/${run}/first`));
  const second = await register(input('exact', `https://shop.example/qa/${run}/second`));
  assert.equal(second.id, first.id);
  assert(second.duplicate);
  const match = await catalogMatches({ name: '', brand: '', sourceUrl: `https://shop.example/qa/${run}/second` });
  assert.equal(match.exact?.id, first.id);
});
test('similar product names require confirmation and remain distinct when confirmed', async () => {
  const firstInput = input('Hydrating Daily Serum', `https://example.com/qa/${run}/daily`);
  const first = await register(firstInput);
  const secondInput = input('Hydrating Night Serum', `https://example.com/qa/${run}/night`);
  await assert.rejects(() => registerProduct(secondInput), CatalogConflict);
  const second = await register({ ...secondInput, confirmDistinct: true });
  assert.notEqual(first.id, second.id);
});
test('built-in short Sephora links reuse the original ID, not a new product', async () => {
  const p = input('not the title', 'https://www.sephora.com/product/P519637?skuId=999');
  const result = await registerProduct(p);
  assert.equal(result.id, 'dior-lip-glow-oil');
  assert(result.duplicate);
});
test('fragrance products and perfume categories are accepted by the shared catalog', async () => {
  const candidate = input('Eau de Parfum', `https://example.com/qa/${run}/fragrance`);
  candidate.product.domain = 'fragrance';
  candidate.product.category = 'Perfume';
  candidate.product.type = 'Eau de parfum';
  candidate.product.fragranceNotes = ['Vanilla', 'Musk'];
  const parsed = RegisterCatalogProductBody.parse(candidate);
  const result = await register(parsed);
  assert.equal(result.product?.domain, 'fragrance');
  assert.equal(result.product?.category, 'Perfume');
  assert.deepEqual(result.product?.fragranceNotes, ['Vanilla', 'Musk']);
});
test('catalog validation accepts explicit skin and hair suitability metadata', () => {
  const candidate = input('Profile metadata', `https://example.com/qa/${run}/profile-metadata`);
  const parsed = RegisterCatalogProductBody.parse({
    ...candidate,
    product: {
      ...candidate.product,
      skincare: { skinTypes: ['Dry'], concerns: [], keyIngredients: ['Glycerin'], texture: 'Serum', size: '30 ml' },
      haircare: { hairTypes: ['Wavy'], concerns: [], keyIngredients: ['Argan oil'], texture: 'Oil', size: '50 ml' },
    },
  });
  assert.deepEqual(parsed.product.skincare?.skinTypes, ['Dry']);
  assert.deepEqual(parsed.product.haircare?.hairTypes, ['Wavy']);
});
test('client-supplied IDs, counts, ownership, and timestamps cannot set server fields', async () => {
  const body = input('server-owned', `https://example.com/qa/${run}/owned`);
  const parsed = RegisterCatalogProductBody.parse({ product: { ...body.product, id: 'forged', ownerId: 'another-user', baseCount: 900, baseRating: 5, importedAt: '2000-01-01' } });
  const result = await register(parsed);
  assert.notEqual(result.id, 'forged');
  assert.equal(result.product?.baseCount, 0);
  assert.equal(result.product?.baseRating, 0);
  assert.notEqual(result.product?.importedAt, '2000-01-01');
  assert(!('ownerId' in result.product!));
  const products = await listCatalog();
  const saved = products.find(p => p.id === result.id)!;
  assert(!('identityKey' in saved));
  assert(!('reviews' in saved));
  assert(!('shelf' in saved));
});

test('bulk import reports created, duplicate, and possible-match conflict items independently', async () => {
  const batch = [
    input('Hydrating Daily Serum', `https://example.com/qa/${run}/bulk-daily`),
    input('Hydrating Daily Serum', `https://shop.example/qa/${run}/bulk-duplicate`),
    input('Hydrating Night Serum', `https://example.com/qa/${run}/bulk-night`),
  ];
  batch.forEach(item => { item.product.brand = `QA Bulk ${run}`; });
  const parsed = BulkRegisterCatalogProductsBody.parse({ products: batch });
  const result = await registerProductsBulk(parsed.products);
  for (const item of result.items) if (item.status === 'created' && item.id) created.add(item.id);

  assert.deepEqual(
    result.items.map(item => item.status),
    ['created', 'duplicate', 'conflict'],
    JSON.stringify({ products: parsed.products.map(item => item.product), results: result.items }),
  );
  assert.deepEqual(
    { total: result.total, created: result.created, duplicates: result.duplicates, conflicts: result.conflicts, failed: result.failed },
    { total: 3, created: 1, duplicates: 1, conflicts: 1, failed: 0 },
  );
  assert.equal(result.items[0]?.id, result.items[1]?.id);
  assert(result.items[2]?.candidates?.some(candidate => candidate.id === result.items[0]?.id));
});

test('bulk import contract rejects empty or over-limit batches', () => {
  assert.equal(BulkRegisterCatalogProductsBody.safeParse({ products: [] }).success, false);
  assert.equal(BulkRegisterCatalogProductsBody.safeParse({ products: Array.from({ length: 101 }, (_, i) => input(`over-limit-${i}`, `https://example.com/qa/${run}/limit-${i}`)) }).success, false);
});

test('bulk imports support mixed beauty domains and continue after failed rows', async () => {
  const makeup = input('Velvet Color', `https://example.com/qa/${run}/bulk-makeup`);
  makeup.product.domain = 'makeup';
  makeup.product.category = 'Lips';
  const skincare = input('Gentle Cleanser', `https://example.com/qa/${run}/bulk-skincare`);
  skincare.product.category = 'Cleansers';
  const haircare = input('Daily Shampoo', `https://example.com/qa/${run}/bulk-haircare`);
  haircare.product.domain = 'haircare';
  haircare.product.category = 'Shampoos';
  const invalidCategory = input('Wrong Category', `https://example.com/qa/${run}/bulk-wrong-category`);
  invalidCategory.product.category = 'Lips';
  const invalidUrl = input('Invalid Source', 'javascript:alert(1)');
  const result = await registerProductsBulk(BulkRegisterCatalogProductsBody.parse({
    products: [makeup, invalidCategory, invalidUrl, skincare, haircare],
  }).products);
  for (const item of result.items) if (item.status === 'created' && item.id) created.add(item.id);
  assert.deepEqual(result.items.map(item => item.status), ['created', 'failed', 'failed', 'created', 'created']);
  assert.equal(result.created, 3);
  assert.equal(result.failed, 2);
});
