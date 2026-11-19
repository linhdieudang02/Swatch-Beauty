import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Product, User } from './data.ts';
import { recommendPeople, recommendProducts } from './recommendations.ts';

function product(overrides: Partial<Product> & Pick<Product, 'id' | 'name'>): Product {
  return {
    brand: 'Test brand', category: 'Serums', type: 'Serum', price: 0, finish: 'unspecified',
    aesthetics: [], img: '', shades: [], desc: '', baseRating: 0, baseCount: 0, ...overrides,
  };
}

function user(overrides: Partial<User> & Pick<User, 'id' | 'name'>): User {
  return {
    handle: overrides.id, bio: '', tags: [], avatar: '', banner: [], theme: { bg: '', ink: '', accent: '', soft: '' },
    followers: 0, following: 0, topShelf: [], shelf: {}, profilePins: [], vibe: '', ...overrides,
  };
}

test('product ranking prioritizes explicit skin and hair type matches', () => {
  const products = [
    product({ id: 'unknown', name: 'Unclassified serum' }),
    product({ id: 'all-skin', name: 'All-skin serum', skincare: { skinTypes: ['All skin types'], concerns: [], keyIngredients: [], texture: 'Serum', size: '' } }),
    product({ id: 'dry-skin', name: 'Dry-skin serum', skincare: { skinTypes: ['Dry'], concerns: [], keyIngredients: [], texture: 'Serum', size: '' } }),
    product({ id: 'wavy-hair', name: 'Wavy hair mask', domain: 'haircare', haircare: { hairTypes: ['Wavy'], concerns: [], keyIngredients: [], texture: 'Mask', size: '' } }),
  ];
  const ranked = recommendProducts(products, { skinType: 'Dry', hairType: 'Wavy (Type 2)' });
  assert.deepEqual(ranked.slice(0, 3).map((item) => item.product.id), ['dry-skin', 'wavy-hair', 'all-skin']);
  assert.match(ranked[0]!.reasons[0]!, /dry skin/);
  assert.match(ranked[1]!.reasons[0]!, /wavy hair/);
  assert.equal(ranked[3]!.product.id, 'unknown');
});

test('fragrance recommendations compare structured notes without hiding unmatched products', () => {
  const ranked = recommendProducts([
    product({ id: 'citrus', name: 'Citrus perfume', domain: 'fragrance', fragranceNotes: ['Bergamot', 'Citron'] }),
    product({ id: 'rose', name: 'Rose perfume', domain: 'fragrance', fragranceNotes: ['Rose'] }),
  ], { fragranceNotes: 'bergamot; vanilla' });
  assert.equal(ranked[0]!.product.id, 'citrus');
  assert.deepEqual(ranked[0]!.reasons, ['Matches notes: Bergamot']);
  assert.equal(ranked[1]!.score, 0);
});

test('people discovery uses shared body type and notes as profile similarities', () => {
  const ranked = recommendPeople([
    user({ id: 'other', name: 'Other' }),
    user({ id: 'similar', name: 'Similar', beautyTraits: { kibbeBodyType: 'Soft Classic', fragranceNotes: 'Vanilla, rose' } }),
  ], { kibbeBodyType: 'Soft Classic', fragranceNotes: 'vanilla, musk' });
  assert.equal(ranked[0]!.user.id, 'similar');
  assert.deepEqual(ranked[0]!.reasons, ['Similar Kibbe type', 'Shared notes: vanilla']);
  assert.equal(ranked[1]!.score, 0);
});
