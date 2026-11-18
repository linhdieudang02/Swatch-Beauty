import type { Product } from './data';

type Retailer = NonNullable<Product['retailers']>[number];
const checkedAt = '2026-11-17';
const link = (name: string, url: string, regionNote?: string, kind: Retailer['kind'] = 'product'): Retailer[] => [{
  name, url, checkedAt, kind, regionNote,
  priceLabel: kind === 'search' ? 'Search for the exact model and check availability' : 'Check current price, shade, and availability',
}];

// Matched to retailer/brand listings, not inferred from product-name slugs.
// Older products can have updated formulas or regional shade availability.
export const MAKEUP_RETAILERS: Record<string, Retailer[]> = {
  'rare-soft-pinch': link('Sephora', 'https://www.sephora.com/product/rare-beauty-by-selena-gomez-soft-pinch-liquid-blush-P97989778'),
  'dior-lip-glow-oil': link('Sephora', 'https://www.sephora.com/product/dior-lip-glow-oil-hydrating-high-shine-gloss-P519637', 'Current Lip Glow Oil listing; verify formula and shade'),
  'nars-radiant-concealer': link('Sephora', 'https://www.sephora.com/product/radiant-creamy-concealer-P377873'),
  'maybelline-sky-high': link('Ulta Beauty', 'https://www.ulta.com/p/lash-sensational-sky-high-mascara-pimprod2020260'),
  'mac-ruby-woo': link('MAC Cosmetics', 'https://www.maccosmetics.co.uk/products/retro-matte-lipstick-ruby-woo', 'UK listing · Ruby Woo shade'),
  'fenty-gloss-bomb': link('Sephora', 'https://www.sephora.com/product/gloss-bomb-universal-lip-luminizer-P67988453'),
  'natasha-biba': link('Natasha Denona', 'https://natashadenona.com/products/biba-eyeshadow-palette'),
  'ct-glow-glide': link('Sephora', 'https://www.sephora.com/ca/en/product/charlotte-tilbury-hollywood-glow-glide-highlighter-P503729', 'Canadian listing'),
  'armani-luminous-silk': link('Sephora', 'https://www.sephora.com/product/luminous-silk-natural-glow-blurring-liquid-foundation-with-24-hour-wear-P519887', 'Current Luminous Silk listing; verify formula and shade'),
  'laura-mercier-powder': link('Sephora', 'https://www.sephora.com/product/translucent-loose-setting-powder-P109908'),
  'benefit-hoola': link('Sephora', 'https://www.sephora.com/product/hoola-matte-bronzer-P290636'),
  'kvd-tattoo-liner': link('Sephora', 'https://www.sephora.com/product/kvd-vegan-beauty-tattoo-liner-vegan-waterproof-liquid-eyeliner-P512215'),
  'glossier-skin-tint': link('Sephora', 'https://www.sephora.com/product/P504782'),
  'glossier-boy-brow': link('Sephora', 'https://www.sephora.com/product/P504526'),
  // The exact older Fixer listing could not be confirmed. Do not substitute
  // the similarly named Skin Fixer cushion or pretend a search is a product.
  'clio-kill-cover': link('YesStyle', 'https://www.yesstyle.com/en/list.html?q=CLIO%20Kill%20Cover%20Fixer%20Cushion&bpt=48', 'Retailer search, not a verified exact product listing', 'search'),
  'romand-juicy-tint': link('rom&nd', 'https://romandbeauty.com/products/juicy-lasting-tint'),
  'merit-flush-balm': link('MERIT', 'https://www.meritbeauty.com/products/flush-balm'),
  'ct-setting-spray': link('Charlotte Tilbury', 'https://www.charlottetilbury.com/us/product/airbrush-flawless-setting-spray'),
  'ct-pillow-talk-liner': link('Sephora', 'https://www.sephora.com/product/lip-cheat-lip-liner-P433516'),
  'ct-flawless-filter': link('Charlotte Tilbury', 'https://www.charlottetilbury.com/us/products/makeup/face/hollywood-flawless-filter', 'Choose a shade on the brand site'),
  'rhode-peptide-tint': link('Sephora', 'https://www.sephora.com/product/peptide-lip-tint-P517552'),
  'laneige-glowy-balm': link('LANEIGE', 'https://us.laneige.com/products/lip-glowy-balm'),
  'huda-easy-bake': link('Sephora', 'https://www.sephora.com/product/P433402'),
  'tower28-beachplease': link('Sephora', 'https://www.sephora.com/product/P449342'),
  'patrick-ta-double-take': link('Sephora', 'https://www.sephora.com/product/patrick-ta-major-headlines-cream-powder-blush-duo-P458747'),
  'mufe-hd-skin': link('Sephora UK', 'https://www.sephora.co.uk/p/MAKE-UP-FOREVER-HD-SKIN-FOUNDATION-30ml', 'UK listing'),
  'lancome-lash-idole': link('Lancôme', 'https://www.lancome-usa.com/makeup/eye-makeup/mascaras/lash-idole-mascara/00271-LAC.html'),
  'huda-rose-quartz': link('Sephora UK', 'https://www.sephora.co.uk/p/huda-beauty-rose-quartz-eyeshadow-palette', 'UK listing'),
  'ct-matte-revolution': link('Sephora', 'https://www.sephora.com/product/matte-revolution-lipstick-P433530'),
  'dior-rosy-glow': link('Sephora', 'https://www.sephora.com/product/P454762'),
  'judydoll-contour': link('W cosmetics', 'https://wcosmetics.com.au/products/judydoll-high-light-facelift-plate', 'Australian listing · verify palette variant'),
  'stila-stay-all-day': link('Sephora', 'https://www.sephora.com/product/stay-all-day-waterproof-liquid-eye-liner-P253818'),
  'etude-fixing-tint': link('YesStyle', 'https://www.yesstyle.com/en/etude-fixing-tint-19-colors-12-salmon-brick/info.html/pid.1104982337', 'Choose your shade at the retailer'),
  'milk-hydro-grip': link('Sephora', 'https://www.sephora.com/product/hydro-grip-primer-P441813'),
};
