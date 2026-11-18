import type { Product } from './data';

// Public Sephora listing snapshots; no retailer ratings are imported.
const checkedAt = '2026-11-17';
const allTextures = ['Straight', 'Wavy', 'Curly', 'Coily'];
const image = (sku: string) => `https://www.sephora.com/productimages/sku/${sku}?imwidth=465`;

export const HAIRCARE_PRODUCTS: Product[] = [
  {
    id: 'olaplex-no4-shampoo', brand: 'Olaplex', name: 'No.4 Bond Maintenance Strengthening Hair Shampoo',
    category: 'Shampoos', type: 'Shampoo', domain: 'haircare', price: 0, priceKnown: false,
    finish: 'unspecified', aesthetics: [], shades: [], img: image('s2118867-main-zoom-1.jpg'),
    desc: 'A concentrated shampoo marketed for medium to coarse hair and everyday damage. Check the retailer for current size, formulation, price, and directions.',
    baseRating: 0, baseCount: 0,
    retailers: [{ name: 'Sephora', url: 'https://www.sephora.com/ca/en/product/P433172', checkedAt, priceLabel: 'Price not listed · Canadian listing · 250 mL' }],
    haircare: { hairTypes: allTextures, concerns: ['Damage', 'Frizz', 'Color care'], keyIngredients: ['Bis-Aminopropyl Diglycol Dimaleate'], texture: 'Shampoo', size: '250 mL' },
  },
  {
    id: 'amika-soulfood-mask', brand: 'amika', name: 'Soulfood Nourishing Hair Mask',
    category: 'Hair Masks', type: 'Rinse-out hair mask', domain: 'haircare', price: 36, currency: 'USD',
    finish: 'unspecified', aesthetics: [], shades: [], img: image('s2758142-main-zoom.jpg'),
    desc: 'A conditioning hair mask with jojoba seed oil and sea buckthorn, listed for dryness, damage, and frizz. Follow the directions on your current packaging.',
    baseRating: 0, baseCount: 0,
    retailers: [{ name: 'Sephora', url: 'https://www.sephora.com/product/soulfood-nourishing-hair-mask-P404916', checkedAt, priceLabel: 'US$36.00 · 250 mL · snapshot' }],
    haircare: { hairTypes: allTextures, concerns: ['Dryness', 'Damage', 'Frizz'], keyIngredients: ['Jojoba seed oil', 'Sea buckthorn'], texture: 'Rinse-out mask', size: '250 mL' },
  },
  {
    id: 'gisou-honey-hair-oil', brand: 'Gisou', name: 'Honey Infused Hair Oil',
    category: 'Hair Oils', type: 'Hair oil', domain: 'haircare', price: 46, currency: 'USD',
    finish: 'unspecified', aesthetics: [], shades: [], img: image('s2389203-main-zoom.jpg'),
    desc: 'A honey-infused hair oil marketed for hydration, shine, and frizz. Confirm the selected size and directions at the retailer.',
    baseRating: 0, baseCount: 0,
    retailers: [{ name: 'Sephora', url: 'https://www.sephora.com/product/gisou-honey-infused-hair-oil-P462352', checkedAt, priceLabel: 'US$46.00 · selected variant; confirm size' }],
    haircare: { hairTypes: allTextures, concerns: ['Dryness', 'Frizz', 'Shine'], keyIngredients: ['Honey', 'Coconut oil', 'Almond oil'], texture: 'Oil', size: '' },
  },
  {
    id: 'colorwow-dreamcoat-spray', brand: 'COLOR WOW', name: 'Dream Coat Supernatural Anti-Frizz Blow Dry Treatment Spray',
    category: 'Styling', type: 'Blow-dry treatment spray', domain: 'haircare', price: 14, currency: 'USD',
    finish: 'unspecified', aesthetics: [], shades: [], img: image('s2437267-main-zoom.jpg'),
    desc: 'An anti-frizz blow-dry styling treatment. Sizes and prices vary; check the retailer for the selected variant and heat-styling directions.',
    baseRating: 0, baseCount: 0,
    retailers: [{ name: 'Sephora', url: 'https://www.sephora.com/product/color-wow-dream-coat-supernatural-treatment-spray-for-frizzy-hair-P469065', checkedAt, priceLabel: 'US$14.00–63.00 · size varies' }],
    haircare: { hairTypes: [], concerns: ['Frizz'], keyIngredients: [], texture: 'Spray', size: '' },
  },
];
