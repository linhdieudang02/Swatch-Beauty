import type { Category, Product } from './data';

// Public retailer pages collected on this date. This is a source-backed snapshot,
// not a live inventory feed. Retailer ratings are intentionally not imported.
export const CATALOG_CHECKED_AT = '2026-11-17';
const ys = 'https://www.yesstyle.com/en/';
const oy = 'https://global.oliveyoung.com/product/detail?prdtNo=';
const sp = 'https://www.sephora.com/product/';
const ysImg = 'https://d1flfk77wl2xk4.cloudfront.net/Assets/';
const oyImg = 'https://cdn-image.oliveyoung.com/prdtImg/';
const spImg = 'https://www.sephora.com/productimages/sku/';

type Entry = [
  id: string, brand: string, name: string, category: Category,
  price: number, priceLabel: string, image: string, path: string,
  size: string, texture: string, concerns: string[], ingredients: string[],
];

const yesStyle: Entry[] = [
  ['cosrx-snail-96', 'COSRX', 'Advanced Snail 96 Mucin Power Essence', 'Essences', 20, 'US$20.00 · 100 ml', `${ysImg}96/819/XXL_p0056481996.jpg`, 'cosrx-advanced-snail-96-mucin-power-essence-100ml/info.html/pid.1052684695', '100 ml', 'Essence', ['Dryness', 'Uneven texture'], ['Snail secretion filtrate', 'Sodium hyaluronate', 'Panthenol']],
  ['cosrx-low-ph-cleanser', 'COSRX', 'Low pH Good Morning Gel Cleanser', 'Cleansers', 11.2, 'US$11.20 · 150 ml', `${ysImg}80/821/M_p0056482180.jpg`, 'cosrx-low-ph-good-morning-gel-cleanser-150ml/info.html/pid.1052684732', '150 ml', 'Gel cleanser', [], []],
  ['cosrx-pimple-patch', 'COSRX', 'Acne Pimple Master Patch', 'Treatments', 4.8, 'US$4.80 · 24 patches', `${ysImg}07/812/M_p0056481207.jpg`, 'cosrx-acne-pimple-master-patch-24-patches/info.html/pid.1052684647', '24 patches', 'Patch', ['Blemishes'], []],
  ['cosrx-snail-92-cream', 'COSRX', 'Advanced Snail 92 All In One Cream', 'Moisturizers', 20.8, 'US$20.80', `${ysImg}11/813/M_p0056481311.jpg`, 'cosrx-advanced-snail-92-all-in-one-cream/info.html/pid.1052684665', '', 'Cream', ['Dryness'], []],
  ['cosrx-clarifying-toner', 'COSRX', 'AHA/BHA Clarifying Treatment Toner', 'Toners', 16, 'US$16.00 · 150 ml', `${ysImg}32/821/M_p0056482132.jpg`, 'cosrx-aha-bha-clarifying-treatment-toner-150ml/info.html/pid.1052684721', '150 ml', 'Toner', ['Uneven texture'], ['AHA', 'BHA']],
  ['cosrx-snail-eye-cream', 'COSRX', 'Advanced Snail Peptide Eye Cream', 'Eye Care', 22.4, 'US$22.40 · 25 ml', `${ysImg}84/416/M_p0117641684.jpg`, 'cosrx-advanced-snail-peptide-eye-cream-25ml/info.html/pid.1078949384', '25 ml', 'Eye cream', ['Dryness'], ['Peptides']],
];

const oliveYoung: Entry[] = [
  ['roundlab-birch-sunscreen-triple', 'ROUND LAB', 'Birch Juice Moisturizing Sunscreen · Triple Set', 'Sunscreen', 51.2, 'US$51.20 · 3 × 50 ml', `${oyImg}1710/b9c7a6e5-90ea-4658-a3fb-a80e56e55c64.png`, 'GA250430113', '3 × 50 ml', 'Essence-type sunscreen', ['Sun protection', 'Dryness'], ['Birch juice', 'Allantoin']],
  ['roundlab-dokdo-toner', 'ROUND LAB', '1025 Dokdo Toner · Jumbo + Gift', 'Toners', 32.4, 'US$32.40 · 500 ml + 100 ml gift', `${oyImg}1446/22ca30e5-be29-41e1-ad26-914648f94b5c.jpg`, 'GA210002626', '500 ml + 100 ml gift', 'Toner', [], []],
  ['roundlab-dokdo-cleanser', 'ROUND LAB', '1025 Dokdo Cleanser', 'Cleansers', 15, 'US$15.00 · 150 ml', `${oyImg}1463/eb6b7841-6f92-41ab-ab4d-39caaa871fb0.jpg`, 'GA211213057', '150 ml', 'Cleanser', [], []],
  ['roundlab-birch-cream', 'ROUND LAB', 'Birch Juice Moisturizing Cream · Jumbo Set', 'Moisturizers', 32.5, 'US$32.50 · 120 ml + 4 pads', `${oyImg}1834/1ea3b29e-b263-4ba1-9144-311db10a47f1.png`, 'GA220514793', '120 ml + 4 pads', 'Cream', ['Dryness'], []],
  ['roundlab-dokdo-mask', 'ROUND LAB', '1025 Dokdo Hydrating Water Gel Mask', 'Masks', 3, 'US$3.00 · 1 sheet', `${oyImg}1938/deed0b72-4616-4d0e-80e7-4eb415408dfb.jpg`, 'GA210711292', '1 sheet', 'Gel sheet mask', ['Dryness'], []],
  ['roundlab-birch-eye-balm', 'ROUND LAB', 'Birch Juice Moisturizing Eye Balm', 'Eye Care', 14, 'US$14.00 · 10 g', `${oyImg}1299/9cc1af9c-5f53-420b-a285-f8816c26cb1b.jpg`, 'GA250832828', '10 g', 'Balm', ['Dryness'], []],
];

const sephora: Entry[] = [
  ['ordinary-niacinamide', 'The Ordinary', 'Niacinamide 10% + Zinc 1% Serum for Oily Skin', 'Serums', 6, 'US$6.00–10.80 · size varies', `${spImg}s2031391-main-zoom.jpg?imwidth=465`, 'the-ordinary-deciem-niacinamide-10-zinc-1-P427417', '30 ml / 60 ml', 'Water-based serum', ['Oiliness', 'Pores', 'Uneven texture'], ['Niacinamide', 'Zinc PCA']],
  ['ordinary-hyaluronic', 'The Ordinary', 'Hyaluronic Acid 2% + B5 Hydrating Serum with Ceramides', 'Serums', 9.9, 'US$9.90–17.50 · size varies', `${spImg}s2735132-main-zoom.jpg?imwidth=465`, 'the-ordinary-hyaluronic-acid-2-b5-hydrating-serum-P427419', '', 'Serum', ['Dryness'], ['Hyaluronic acid', 'Vitamin B5', 'Ceramides']],
  ['ordinary-natural-moisturizer', 'The Ordinary', 'Natural Moisturizing Factors + Hyaluronic Acid Daily Moisturizer', 'Moisturizers', 6.7, 'US$6.70–12.50 · size varies', `${spImg}s2210581-main-zoom.jpg?imwidth=465`, 'the-ordinary-deciem-natural-moisturizing-factors-ha-P427414', '', 'Moisturizer', ['Dryness'], ['Hyaluronic acid']],
  ['ordinary-squalane-cleanser', 'The Ordinary', 'Squalane Cleanser Hydrating Makeup Remover', 'Cleansers', 10.5, 'US$10.50–21.00 · size varies', `${spImg}s2278091-main-zoom.jpg?imwidth=465`, 'the-ordinary-squalane-cleanser-P444718', '', 'Cleanser', ['Dryness'], ['Squalane']],
  ['ordinary-glycolic-toner', 'The Ordinary', 'Glycolic Acid 7% Exfoliating and Brightening Daily Toner', 'Toners', 9, 'US$9.00–13.50 · size varies', `${spImg}s2031508-main-zoom.jpg?imwidth=465`, 'the-ordinary-deciem-glycolic-acid-7-toning-solution-P427406', '', 'Toner', ['Uneven texture', 'Dullness'], ['Glycolic acid']],
  ['ordinary-caffeine-eye', 'The Ordinary', 'Caffeine Solution 5% + EGCG Depuffing Eye Serum', 'Eye Care', 9.2, 'US$9.20', `${spImg}s2031409-main-zoom.jpg?imwidth=465`, 'the-ordinary-deciem-caffeine-solution-5-egcg-P427416', '', 'Eye serum', ['Puffiness', 'Dark circles'], ['Caffeine', 'EGCG']],
];

function products(entries: Entry[], retailer: 'YesStyle' | 'Olive Young' | 'Sephora', base: string): Product[] {
  return entries.map(([id, brand, name, category, price, priceLabel, image, path, size, texture, concerns, keyIngredients]) => ({
    id, brand, name, category, type: texture, domain: 'skincare', price,
    // Legacy makeup finish is not displayed or used for skincare filtering.
    finish: 'dewy', aesthetics: [], img: image, shades: [],
    desc: `${name} by ${brand}. ${size ? `Listed size: ${size}. ` : ''}Product details sourced from ${retailer}; check the retailer for the latest formulation, instructions, and availability.`,
    baseRating: 0, baseCount: 0,
    retailers: [{ name: retailer, url: `${base}${path}`, checkedAt: CATALOG_CHECKED_AT, priceLabel,
      ...(retailer === 'Olive Young' ? { regionNote: 'Olive Young Global does not ship to the U.S. (50 states and D.C.); availability depends on destination.' } : {}) }],
    skincare: { skinTypes: id === 'ordinary-niacinamide' ? ['Normal', 'Dry', 'Combination', 'Oily'] : id === 'cosrx-snail-96' ? ['All skin types'] : [], concerns, keyIngredients, texture, size },
  }));
}

export const SKINCARE_PRODUCTS: Product[] = [
  ...products(yesStyle, 'YesStyle', ys),
  ...products(oliveYoung, 'Olive Young', oy),
  ...products(sephora, 'Sephora', sp),
];
