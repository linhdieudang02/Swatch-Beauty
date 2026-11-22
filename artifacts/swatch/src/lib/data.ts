import { SKINCARE_PRODUCTS } from './skincare-catalog';
import { HAIRCARE_PRODUCTS } from './haircare-catalog';
import { MAKEUP_RETAILERS } from './makeup-retailers';
import type { ProductListingTags, ProductListingRecord } from '@workspace/api-client-react';

export const img = (name: string) => `${import.meta.env.BASE_URL}img/${name}.jpg`;

export type Category = 'Lips' | 'Cheeks' | 'Eyes' | 'Face' | 'Brows' | 'Setting' | 'Cleansers' | 'Toners' | 'Essences' | 'Serums' | 'Moisturizers' | 'Sunscreen' | 'Masks' | 'Eye Care' | 'Treatments' | 'Shampoos' | 'Conditioners' | 'Hair Masks' | 'Leave-In Care' | 'Hair Oils' | 'Scalp Care' | 'Styling' | 'Heat Protection' | 'Dry Shampoo' | 'Perfume' | 'Body Mist' | 'Fragrance Oil';
export type BeautyDomain = 'makeup' | 'skincare' | 'haircare' | 'fragrance';
export type Finish = 'matte' | 'satin' | 'dewy' | 'shimmer' | 'unspecified';
export type ShelfStatus = 'owned' | 'wishlist' | 'holygrail' | 'empty';
export type Visibility = 'public' | 'friends' | 'private';

export interface Product {
  id: string;
  brand: string;
  name: string;
  category: Category;
  type: string;
  price: number;
  finish: Finish;
  aesthetics: string[];
  img: string;
  shades: { name: string; hex: string }[];
  desc: string;
  baseRating: number;
  baseCount: number;
  sourceUrl?: string;
  importedAt?: string;
  priceKnown?: boolean;
  currency?: string;
  domain?: BeautyDomain;
  retailers?: { name: string; url: string; checkedAt: string; priceLabel: string; regionNote?: string; kind?: 'product' | 'search' }[];
  skincare?: { skinTypes: string[]; concerns: string[]; keyIngredients: string[]; texture: string; size: string };
  haircare?: { hairTypes: string[]; concerns: string[]; keyIngredients: string[]; texture: string; size: string };
  fragranceNotes?: string[];
  listingDetails?: ProductListingTags;
  listingRecord?: ProductListingRecord;
}

export const getProductDomain = (product: Product) => product.domain ?? 'makeup';

export interface Pin {
  id: string;
  kind: 'image' | 'product' | 'note' | 'look' | 'link';
  title?: string;
  description?: string;
  siteName?: string;
  img?: string;
  productId?: string;
  lookId?: string;
  text?: string;
  caption?: string;
  link?: string;
  tone?: 'blush' | 'butter' | 'sage' | 'espresso' | 'ivory';
  tall?: number; // aspect ratio h/w
  visibility?: Visibility;
  serverVersion?: number;
}

export interface Board {
  id: string;
  ownerId: string;
  title: string;
  desc: string;
  cover: string;
  tags: string[];
  pins: Pin[];
  createdAt: number;
  visibility?: Visibility;
  serverVersion?: number;
}

export interface Look {
  id: string;
  ownerId: string;
  title: string;
  img: string;
  desc: string;
  occasion: string;
  tags: string[];
  productIds: string[];
  createdAt: number;
  tutorialPath?: string;
  visibility?: Visibility;
  serverVersion?: number;
}

export interface Review {
  id: string;
  userId: string;
  authorId?: string;
  authorName?: string;
  authorAvatar?: string;
  productId: string;
  rating: number;
  shade?: string;
  tags: string[];
  text: string;
  createdAt: number;
  sample?: boolean;
  moderationStatus?: 'visible' | 'hidden';
  moderationNote?: string;
  visibility?: Visibility;
}

export interface Theme {
  bg: string;
  ink: string;
  accent: string;
  soft: string;
  dark?: boolean;
}

export interface User {
  id: string;
  handle: string;
  name: string;
  bio: string;
  tags: string[];
  beautyTraits?: import('./profile-traits').ProfileTraits;
  profileLinks?: import('./profile-links').ProfileLinks;
  avatar: string;
  banner: string[];
  theme: Theme;
  followers: number;
  following: number;
  topShelf: string[];
  shelf: Record<string, ShelfStatus>;
  shelfVisibility?: Record<string, Visibility>;
  profilePins: Pin[];
  featuredBoard?: string;
  vibe: string;
}

export interface Activity {
  id: string;
  userId: string;
  kind: 'rated' | 'wishlist' | 'board' | 'look' | 'shelf' | 'holygrail' | 'pinned';
  productId?: string;
  boardId?: string;
  lookId?: string;
  rating?: number;
  text?: string;
  createdAt: number;
}

export const THEMES: Record<string, Theme> = {
  ivory: { bg: '#FAF7F2', ink: '#332B2B', accent: '#C98F98', soft: '#F2DDE0' },
  blush: { bg: '#F7E6E8', ink: '#4A3236', accent: '#C98F98', soft: '#FBF1F2' },
  cream: { bg: '#F3EDE3', ink: '#3A332D', accent: '#A89580', soft: '#FAF7F2' },
  butter: { bg: '#F8EFCB', ink: '#3D3326', accent: '#C9A24A', soft: '#FBF6E2' },
  sage: { bg: '#E7ECE2', ink: '#2F3A2E', accent: '#7F9277', soft: '#F3F6F0' },
  lilac: { bg: '#ECE6F2', ink: '#36304A', accent: '#A190C2', soft: '#F6F2FA' },
  espresso: { bg: '#2B2424', ink: '#F5EEE6', accent: '#D9A3AC', soft: '#3A3131', dark: true },
  cherry: { bg: '#F4E0DA', ink: '#4A1E22', accent: '#9E2F3A', soft: '#FAEDEA' },
};

export const ACCENTS = ['#C98F98', '#A8697A', '#9E2F3A', '#C9A24A', '#7F9277', '#A190C2', '#8A6E5A', '#332B2B'];

export const CATEGORIES: Category[] = ['Lips', 'Cheeks', 'Eyes', 'Face', 'Brows', 'Setting', 'Cleansers', 'Toners', 'Essences', 'Serums', 'Moisturizers', 'Sunscreen', 'Masks', 'Eye Care', 'Treatments', 'Shampoos', 'Conditioners', 'Hair Masks', 'Leave-In Care', 'Hair Oils', 'Scalp Care', 'Styling', 'Heat Protection', 'Dry Shampoo', 'Perfume', 'Body Mist', 'Fragrance Oil'];
export const FINISHES: Finish[] = ['matte', 'satin', 'dewy', 'shimmer'];

export const AESTHETICS = [
  { slug: 'clean-girl', name: 'Clean Girl', img: img('m-bronze'), line: 'Brushed brows, balm, and skin that looks like skin.' },
  { slug: 'soft-glam', name: 'Soft Glam', img: img('m-flatlay'), line: 'Diffused, warm, a little bit expensive.' },
  { slug: 'douyin', name: 'Douyin', img: img('m-douyin'), line: 'Under-eye flush, sparkle, doll-like gloss.' },
  { slug: 'k-beauty', name: 'K-Beauty', img: img('m-glass'), line: 'Glass skin and gradient lips.' },
  { slug: 'romantic', name: 'Romantic', img: img('m-peony'), line: 'Peonies, pinks, and a slow morning.' },
  { slug: 'editorial', name: 'Editorial', img: img('m-graphic'), line: 'Graphic lines and intentional drama.' },
  { slug: 'vintage', name: 'Vintage', img: img('m-vintage'), line: 'Red lips, winged liner, old Hollywood.' },
  { slug: 'minimalist', name: 'Minimalist', img: img('m-vanity'), line: 'Five products, zero fuss.' },
];
export const AESTHETIC_NAMES = AESTHETICS.map((a) => a.name);

export const REACTIONS = [
  'Holy Grail', 'Would Repurchase', 'Worth the Hype', 'Overrated', 'Long Lasting', 'Patchy', 'Good Value', 'Beautiful Finish',
];

export const OCCASIONS = ['Everyday', 'Work', 'Date Night', 'Wedding Guest', 'Weekend', 'Night Out', 'Editorial'];

const S = (pairs: string) =>
  pairs.split('|').map((p) => {
    const [name, hex] = p.split(':');
    return { name, hex };
  });

type PD = [string, string, string, Category, string, number, Finish, string[], string, string, string, number, number];
const P: PD[] = [
  ['rare-soft-pinch', 'Rare Beauty', 'Soft Pinch Liquid Blush', 'Cheeks', 'Liquid blush', 23, 'dewy', ['Soft Glam', 'Romantic', 'Clean Girl'], 'p-blush', 'Hope:#D88C8A|Joy:#E07A86|Grace:#C9677A|Bliss:#F08E80', 'A weightless liquid blush that blends into a soft, healthy flush. One dot is genuinely enough.', 4.6, 2841],
  ['dior-lip-glow-oil', 'Dior', 'Addict Lip Glow Oil', 'Lips', 'Lip oil', 40, 'shimmer', ['Romantic', 'Soft Glam', 'Clean Girl'], 'p-lipoil', '001 Pink:#F2A7B8|007 Raspberry:#C94D6E|012 Rosewood:#B5676F|015 Cherry:#B3243A', 'A nourishing cherry-oil gloss that adapts to your lips for a glassy, tinted shine.', 4.4, 1932],
  ['nars-radiant-concealer', 'NARS', 'Radiant Creamy Concealer', 'Face', 'Concealer', 32, 'satin', ['Soft Glam', 'Minimalist'], 'p-concealer', 'Vanilla:#EBD2B6|Custard:#E2C19A|Ginger:#C99A6E|Amande:#8F6447', 'Medium-to-buildable coverage with a creamy, radiant finish that does not crease by noon.', 4.5, 3104],
  ['maybelline-sky-high', 'Maybelline', 'Lash Sensational Sky High Mascara', 'Eyes', 'Mascara', 13, 'matte', ['Clean Girl', 'Minimalist', 'Douyin'], 'p-mascara', 'Very Black:#1C1A1A|Blackest Black:#0F0D0D|Brown Black:#3A2A22', 'A flexible bamboo-fiber formula that lengthens to the sky without clumping.', 4.3, 4210],
  ['mac-ruby-woo', 'MAC', 'Retro Matte Lipstick', 'Lips', 'Lipstick', 23, 'matte', ['Vintage', 'Editorial'], 'p-lipstick', 'Ruby Woo:#A31C2A|Russian Red:#8E1C25|Lady Danger:#D2402F', 'The vivid blue-red that every vintage era keeps coming back to.', 4.2, 2780],
  ['fenty-gloss-bomb', 'Fenty Beauty', 'Gloss Bomb Universal Lip Luminizer', 'Lips', 'Lip gloss', 21, 'shimmer', ['Soft Glam', 'Douyin'], 'p-gloss', 'Fenty Glow:#D9917F|Fu$$y:#E08FA0|Hot Chocolit:#7A4434', 'A universal rose-nude shimmer gloss that flatters literally everyone at the table.', 4.5, 3560],
  ['natasha-biba', 'Natasha Denona', 'Biba Palette', 'Eyes', 'Eyeshadow palette', 129, 'shimmer', ['Soft Glam', 'Editorial'], 'p-palette', 'Biba:#8C5A4A|Calypso:#B8806A|Wisp:#E5C6B4', 'Fifteen warm neutrals with butter-soft mattes and metallic toppers.', 4.7, 812],
  ['ct-glow-glide', 'Charlotte Tilbury', 'Hollywood Glow Glide Highlighter', 'Cheeks', 'Highlighter', 40, 'shimmer', ['Soft Glam', 'Vintage'], 'p-highlighter', 'Pillow Talk Glow:#E9C7B5|Gilded Glow:#E8CB94', 'A champagne pearl that catches the light like candlelight.', 4.4, 1120],
  ['armani-luminous-silk', 'Giorgio Armani', 'Luminous Silk Foundation', 'Face', 'Foundation', 69, 'satin', ['Soft Glam', 'Editorial'], 'p-foundation', '3:#ECCFB1|5.5:#D9B08C|7:#B98A65|10:#7C5440', 'Lightweight medium coverage with the kind of glow that photographs well.', 4.5, 2390],
  ['laura-mercier-powder', 'Laura Mercier', 'Translucent Loose Setting Powder', 'Setting', 'Setting powder', 43, 'matte', ['Soft Glam', 'Minimalist'], 'p-powder', 'Translucent:#F2E6D8|Honey:#E5C48F', 'The quiet classic. Blurs, sets, and disappears.', 4.6, 3870],
  ['benefit-hoola', 'Benefit', 'Hoola Matte Bronzer', 'Face', 'Bronzer', 36, 'matte', ['Clean Girl', 'Minimalist'], 'p-bronzer', 'Hoola Lite:#B98563|Hoola:#9E6B4C|Toasted:#7E5238', 'A box-o-powder matte bronzer for a natural-looking warmth.', 4.1, 2210],
  ['kvd-tattoo-liner', 'KVD Beauty', 'Tattoo Liner', 'Eyes', 'Liquid liner', 24, 'matte', ['Editorial', 'Vintage'], 'p-liner', 'Trooper Black:#121010|Mad Max Brown:#3E2A21', 'A felt-tip brush pen for a crisp, graphic wing that stays put.', 4.6, 2680],
  ['glossier-skin-tint', 'Glossier', 'Perfecting Skin Tint', 'Face', 'Skin tint', 28, 'dewy', ['Clean Girl', 'Minimalist'], 'p-skintint', 'G3:#EED3BA|G6:#D9B38E|G9:#A87650|G12:#6E4733', 'Sheer, buildable tint that evens skin while letting freckles through.', 4.0, 1540],
  ['glossier-boy-brow', 'Glossier', 'Boy Brow', 'Brows', 'Brow gel', 20, 'satin', ['Clean Girl', 'Minimalist'], 'p-browgel', 'Clear:#EFE9E1|Blond:#B08A5E|Brown:#5C3F2B', 'Brushed-up, fluffy, and flexible. The original laminated look in a tube.', 4.2, 4820],
  ['clio-kill-cover', 'CLIO', 'Kill Cover Fixer Cushion', 'Face', 'Cushion foundation', 28, 'dewy', ['K-Beauty', 'Douyin'], 'p-cushion', 'Lingerie:#F0D7C2|Ginger:#E2BFA0|Linen:#D7B191', 'High-coverage cushion with a skin-like, long-wearing finish.', 4.5, 1640],
  ['romand-juicy-tint', 'rom&nd', 'Juicy Lasting Tint', 'Lips', 'Lip tint', 11, 'shimmer', ['K-Beauty', 'Douyin'], 'p-liptint', 'Fig Fig:#9E3D4A|Jujube:#B23440|Bare Grape:#B4677A|Pink Pumpkin:#E07760', 'A juicy, glossy tint perfect for gradient lips.', 4.6, 2970],
  ['merit-flush-balm', 'Merit', 'Flush Balm Cheek Color', 'Cheeks', 'Cream blush', 30, 'satin', ['Clean Girl', 'Minimalist'], 'p-blushstick', 'Cheeky:#D9848A|Stamina:#B5626D|Beverly:#C98C78', 'A sheer cream blush you can tap on with your fingers in the car.', 4.3, 980],
  ['ct-setting-spray', 'Charlotte Tilbury', 'Airbrush Flawless Setting Spray', 'Setting', 'Setting spray', 38, 'dewy', ['Soft Glam', 'Editorial'], 'p-spray', 'Original:#EAF0EA', 'A fine mist that locks makeup in for sixteen hours.', 4.4, 1760],
  ['ct-pillow-talk-liner', 'Charlotte Tilbury', 'Lip Cheat Liner', 'Lips', 'Lip liner', 25, 'matte', ['Soft Glam', 'Vintage', 'Romantic'], 'p-lipliner', 'Pillow Talk:#BC7F78|Iconic Nude:#B08277|Hot Gossip:#9C4A50', 'The most famous nude-pink liner in the world, and it earns it.', 4.7, 3320],
  ['ct-flawless-filter', 'Charlotte Tilbury', 'Hollywood Flawless Filter', 'Face', 'Glow primer', 49, 'dewy', ['Soft Glam', 'Romantic'], 'p-primer', '2 Light:#EED2BC|4 Medium:#D9AE8A|6 Deep:#9B6A4A', 'A complexion booster that blurs and glows at the same time.', 4.4, 2110],
  ['rhode-peptide-tint', 'Rhode', 'Peptide Lip Tint', 'Lips', 'Lip tint', 16, 'dewy', ['Clean Girl', 'Minimalist'], 'p-lipoil', 'Raspberry Jelly:#B7485F|Ribbon:#E1A1A8|Espresso:#6E4038', 'A cushiony peptide lip treatment with a sheer wash of color.', 4.3, 1880],
  ['laneige-glowy-balm', 'Laneige', 'Lip Glowy Balm', 'Lips', 'Lip balm', 18, 'dewy', ['K-Beauty', 'Clean Girl'], 'p-gloss', 'Berry:#C76A7E|Gummy Bear:#E6A3A6|Peach:#EBAA8C', 'A plumping, cushiony balm with a sheer glassy tint.', 4.2, 1450],
  ['huda-easy-bake', 'Huda Beauty', 'Easy Bake Loose Powder', 'Setting', 'Setting powder', 38, 'matte', ['Soft Glam', 'Editorial'], 'p-powder', 'Pound Cake:#F0DCC2|Cherry Blossom:#F2D4D1|Banana Bread:#E6C78C', 'A finely milled powder for baking and blurring.', 4.3, 2050],
  ['tower28-beachplease', 'Tower 28', 'BeachPlease Lip + Cheek', 'Cheeks', 'Tinted balm', 22, 'dewy', ['Clean Girl', 'Romantic'], 'p-blushstick', 'Happy Hour:#E57E73|Golden Hour:#D4876A|After Hours:#B65A68', 'A cream tint for lips and cheeks made for sensitive skin.', 4.1, 860],
  ['patrick-ta-double-take', 'Patrick Ta', 'Major Headlines Double-Take Blush', 'Cheeks', 'Cream and powder blush', 40, 'satin', ['Soft Glam', 'Editorial'], 'p-highlighter', 'She is Rich:#C87981|She is Unbothered:#D7907B', 'A cream and powder duo for blush that lasts all night.', 4.6, 640],
  ['mufe-hd-skin', 'Make Up For Ever', 'HD Skin Foundation', 'Face', 'Foundation', 45, 'satin', ['Editorial', 'Minimalist'], 'p-foundation', '1Y08:#EDD4B9|2R24:#D7AE91|3Y40:#B1825C', 'Undetectable, natural-matte finish that holds up under camera lights.', 4.3, 1310],
  ['lancome-lash-idole', 'Lancome', 'Lash Idole Mascara', 'Eyes', 'Mascara', 29, 'matte', ['Soft Glam', 'Romantic'], 'p-mascara', 'Glossy Black:#151212', 'Lifts and fans out each lash with a curved brush.', 4.4, 1190],
  ['huda-rose-quartz', 'Huda Beauty', 'Rose Quartz Eyeshadow Palette', 'Eyes', 'Eyeshadow palette', 67, 'shimmer', ['Romantic', 'Douyin', 'Soft Glam'], 'p-palette', 'Rose Quartz:#C9919A|Crystal:#E8C9CC', 'Eighteen rosy mattes, metallics, and glitter toppers.', 4.2, 970],
  ['ct-matte-revolution', 'Charlotte Tilbury', 'Matte Revolution Lipstick', 'Lips', 'Lipstick', 35, 'matte', ['Soft Glam', 'Romantic', 'Vintage'], 'p-lipstick', 'Pillow Talk:#B97A73|Walk of No Shame:#A44753|Red Carpet Red:#A6252D', 'Creamy, comfortable matte with blurring pigment.', 4.5, 2440],
  ['dior-rosy-glow', 'Dior', 'Backstage Rosy Glow Blush', 'Cheeks', 'Powder blush', 40, 'satin', ['Romantic', 'Clean Girl'], 'p-highlighter', '001 Pink:#E89AAE|012 Rosewood:#B97278', 'A color-reactive powder blush that becomes your own pink.', 4.4, 1580],
  ['judydoll-contour', 'Judydoll', '3D Highlight and Contour Palette', 'Face', 'Contour', 12, 'matte', ['Douyin', 'K-Beauty'], 'p-bronzer', 'Cool Grey:#A08A80|Warm:#B0866A', 'The Douyin cult contour with a soft, cool shadow.', 4.3, 690],
  ['stila-stay-all-day', 'Stila', 'Stay All Day Liquid Liner', 'Eyes', 'Liquid liner', 24, 'matte', ['Vintage', 'Editorial'], 'p-liner', 'Intense Black:#0E0C0C|Dark Brown:#3B2821', 'A fine brush-tip liner that will not budge.', 4.4, 2280],
  ['etude-fixing-tint', 'Etude', 'Fixing Tint', 'Lips', 'Lip tint', 14, 'matte', ['K-Beauty', 'Minimalist'], 'p-liptint', 'Analog Rose:#B66B70|Smoky Cherry:#8E3843|Mellow Peach:#D98E74', 'A velvety matte tint that hardly transfers.', 4.1, 740],
  ['milk-hydro-grip', 'Milk Makeup', 'Hydro Grip Primer', 'Face', 'Primer', 38, 'dewy', ['Clean Girl', 'K-Beauty'], 'p-primer', 'Clear:#EEF1EE', 'A gripping, hydrating gel primer that makes makeup last.', 4.2, 2560],
];

export const PRODUCTS: Product[] = [...P.map(([id, brand, name, category, type, price, finish, aesthetics, im, shades, desc, baseRating, baseCount]) => ({
  id, brand, name, category, type, price, finish, aesthetics, img: img(im), shades: S(shades), desc, baseRating, baseCount,
  retailers: MAKEUP_RETAILERS[id],
})), ...SKINCARE_PRODUCTS, ...HAIRCARE_PRODUCTS];

const DAY = 86400000;
export const NOW = Date.now();
const ago = (h: number) => NOW - h * 3600000;

const note = (id: string, text: string, tone: Pin['tone'] = 'blush'): Pin => ({ id, kind: 'note', text, tone });
const pi = (id: string, im: string, caption?: string, tall = 1.3): Pin => ({ id, kind: 'image', img: img(im), caption, tall });
const pp = (id: string, productId: string, caption?: string): Pin => ({ id, kind: 'product', productId, caption });
const pl = (id: string, lookId: string, caption?: string): Pin => ({ id, kind: 'look', lookId, caption });

export const ME_ID = 'me';

export const SEED_USERS: User[] = [
  {
    id: ME_ID, handle: 'claravanity', name: 'Clara Okafor', vibe: 'Soft glam with a berry streak',
    bio: 'berry lips in october, peach blush in june. keeping a diary of everything i swatch.',
    tags: ['Soft Glam', 'Berry Lips', 'Satin Skin', 'Romantic'],
    avatar: img('m-berry'), banner: [img('m-flatlay'), img('m-swatches'), img('m-peony')],
    theme: THEMES.ivory, followers: 312, following: 3,
    topShelf: ['ct-pillow-talk-liner', 'rare-soft-pinch', 'nars-radiant-concealer', 'dior-lip-glow-oil', 'laura-mercier-powder'],
    shelf: {
      'ct-pillow-talk-liner': 'holygrail', 'rare-soft-pinch': 'holygrail', 'nars-radiant-concealer': 'owned', 'dior-lip-glow-oil': 'owned',
      'laura-mercier-powder': 'owned', 'mac-ruby-woo': 'owned', 'maybelline-sky-high': 'empty', 'benefit-hoola': 'empty',
      'natasha-biba': 'wishlist', 'patrick-ta-double-take': 'wishlist', 'armani-luminous-silk': 'wishlist', 'romand-juicy-tint': 'owned',
    },
    profilePins: [
      pi('mp1', 'm-berry', 'october lips, every year', 1.35),
      pp('mp2', 'ct-pillow-talk-liner', 'the liner under every lip'),
      note('mp3', 'blot, then blot again.', 'butter'),
      pi('mp4', 'm-swatches', 'sunday swatch session', 1.1),
      pl('mp5', 'l-berry-stain'),
      pp('mp6', 'rare-soft-pinch'),
      pi('mp7', 'm-flatlay', 'vanity, current state', 1.0),
      note('mp8', 'a little flush makes everything look intentional', 'blush'),
    ],
    featuredBoard: 'b-fall-lips',
  },
  {
    id: 'sophie', handle: 'sophiesvanity', name: 'Sophie Laurent', vibe: 'Romantic',
    bio: 'collecting pretty things and perfect pink blushes',
    tags: ['Soft Glam', 'Dewy', 'Pink Blush', 'K-Beauty'],
    avatar: img('m-softpink'), banner: [img('m-peony'), img('m-pinkflat'), img('m-softpink')],
    theme: THEMES.blush, followers: 18420, following: 341,
    topShelf: ['rare-soft-pinch', 'dior-lip-glow-oil', 'dior-rosy-glow', 'huda-rose-quartz', 'lancome-lash-idole'],
    shelf: { 'rare-soft-pinch': 'holygrail', 'dior-lip-glow-oil': 'holygrail', 'dior-rosy-glow': 'owned', 'huda-rose-quartz': 'owned', 'lancome-lash-idole': 'owned', 'tower28-beachplease': 'owned', 'ct-flawless-filter': 'wishlist', 'laneige-glowy-balm': 'empty' },
    profilePins: [pi('sp1', 'm-peony', 'peony season', 1.4), pp('sp2', 'rare-soft-pinch', 'Hope, always'), note('sp3', 'blush first, ask questions later', 'blush'), pi('sp4', 'm-pinkflat', undefined, 1.0), pl('sp5', 'l-soft-pink'), pp('sp6', 'dior-lip-glow-oil'), pi('sp7', 'm-softpink', 'tuesday face', 1.3)],
    featuredBoard: 'b-pink-blush',
  },
  {
    id: 'mia', handle: 'mia.bare', name: 'Mia Lindqvist', vibe: 'Minimalist',
    bio: 'five products, ten minutes, out the door. skin first.',
    tags: ['Minimalist', 'Clean Girl', 'Neutrals', 'Skin First'],
    avatar: img('m-bronze'), banner: [img('m-vanity'), img('m-bronze'), img('m-flatlay')],
    theme: THEMES.cream, followers: 9230, following: 188,
    topShelf: ['glossier-skin-tint', 'glossier-boy-brow', 'merit-flush-balm', 'rhode-peptide-tint', 'benefit-hoola'],
    shelf: { 'glossier-skin-tint': 'holygrail', 'glossier-boy-brow': 'holygrail', 'merit-flush-balm': 'owned', 'rhode-peptide-tint': 'owned', 'benefit-hoola': 'owned', 'milk-hydro-grip': 'empty', 'maybelline-sky-high': 'owned', 'rare-soft-pinch': 'wishlist' },
    profilePins: [pi('mip1', 'm-vanity', 'everything i own, almost', 1.25), note('mip2', 'less, but better.', 'ivory'), pp('mip3', 'glossier-boy-brow'), pi('mip4', 'm-bronze', 'sun, spf, bronzer', 1.4), pl('mip5', 'l-ten-minute'), pp('mip6', 'merit-flush-balm', 'the car blush')],
    featuredBoard: 'b-five-minute',
  },
  {
    id: 'emma', handle: 'emma.inks', name: 'Emma Achterberg', vibe: 'Editorial',
    bio: 'graphic liner, wrong colors on purpose. makeup as drawing.',
    tags: ['Editorial', 'Graphic Liner', 'Bold Eyes', 'Artistic'],
    avatar: img('m-graphic'), banner: [img('m-graphic'), img('m-vintage'), img('p-liner')],
    theme: THEMES.espresso, followers: 26100, following: 97,
    topShelf: ['kvd-tattoo-liner', 'natasha-biba', 'mufe-hd-skin', 'mac-ruby-woo', 'ct-setting-spray'],
    shelf: { 'kvd-tattoo-liner': 'holygrail', 'natasha-biba': 'owned', 'mufe-hd-skin': 'owned', 'mac-ruby-woo': 'owned', 'ct-setting-spray': 'holygrail', 'stila-stay-all-day': 'empty', 'huda-easy-bake': 'owned' },
    profilePins: [pi('ep1', 'm-graphic', 'negative space wing', 1.4), note('ep2', 'a line is a decision.', 'espresso'), pp('ep3', 'kvd-tattoo-liner'), pl('ep4', 'l-graphic-wing'), pi('ep5', 'p-palette', 'biba, mid-chaos', 1.0), pp('ep6', 'mac-ruby-woo')],
    featuredBoard: 'b-graphic',
  },
  {
    id: 'jade', handle: 'jadeglass', name: 'Jade Park', vibe: 'K-Beauty',
    bio: 'glass skin diaries from seoul. gradient lips are a lifestyle.',
    tags: ['K-Beauty', 'Glass Skin', 'Gradient Lips', 'Cool Pastels'],
    avatar: img('m-glass'), banner: [img('m-glass'), img('p-cushion'), img('p-liptint')],
    theme: THEMES.lilac, followers: 41200, following: 412,
    topShelf: ['clio-kill-cover', 'romand-juicy-tint', 'laneige-glowy-balm', 'etude-fixing-tint', 'milk-hydro-grip'],
    shelf: { 'clio-kill-cover': 'holygrail', 'romand-juicy-tint': 'holygrail', 'laneige-glowy-balm': 'owned', 'etude-fixing-tint': 'owned', 'milk-hydro-grip': 'owned', 'judydoll-contour': 'wishlist', 'rare-soft-pinch': 'owned' },
    profilePins: [pi('jp1', 'm-glass', 'glass, not grease', 1.35), pp('jp2', 'romand-juicy-tint', 'Fig Fig in the center, blot out'), note('jp3', 'hydrate. then hydrate the hydration.', 'sage'), pp('jp4', 'clio-kill-cover'), pl('jp5', 'l-gradient'), pi('jp6', 'p-cushion', undefined, 1.0)],
    featuredBoard: 'b-glass-skin',
  },
  {
    id: 'lucia', handle: 'lucia.redlip', name: 'Lucia Ferrante', vibe: 'Vintage',
    bio: 'one red lip, one perfect wing, one cigarette-free film noir.',
    tags: ['Vintage', 'Red Lips', 'Winged Liner', 'Old Hollywood'],
    avatar: img('m-vintage'), banner: [img('m-vintage'), img('p-lipstick'), img('m-peony')],
    theme: THEMES.cherry, followers: 12780, following: 220,
    topShelf: ['mac-ruby-woo', 'stila-stay-all-day', 'ct-matte-revolution', 'ct-glow-glide', 'laura-mercier-powder'],
    shelf: { 'mac-ruby-woo': 'holygrail', 'stila-stay-all-day': 'holygrail', 'ct-matte-revolution': 'owned', 'ct-glow-glide': 'owned', 'laura-mercier-powder': 'owned', 'ct-pillow-talk-liner': 'owned', 'kvd-tattoo-liner': 'wishlist' },
    profilePins: [pi('lp1', 'm-vintage', 'friday, 1954', 1.4), pp('lp2', 'mac-ruby-woo'), note('lp3', 'red is a neutral.', 'blush'), pl('lp4', 'l-old-hollywood'), pi('lp5', 'p-lipstick', undefined, 1.0)],
    featuredBoard: 'b-old-hollywood',
  },
  {
    id: 'wen', handle: 'wen.sparkle', name: 'Wen Zhao', vibe: 'Douyin',
    bio: 'aegyo sal, sparkle, under-eye blush. shanghai to your feed.',
    tags: ['Douyin', 'Sparkle', 'Under-eye Blush', 'Doll Lips'],
    avatar: img('m-douyin'), banner: [img('m-douyin'), img('m-pinkflat'), img('p-palette')],
    theme: THEMES.butter, followers: 33900, following: 260,
    topShelf: ['judydoll-contour', 'huda-rose-quartz', 'fenty-gloss-bomb', 'clio-kill-cover', 'maybelline-sky-high'],
    shelf: { 'judydoll-contour': 'holygrail', 'huda-rose-quartz': 'owned', 'fenty-gloss-bomb': 'owned', 'clio-kill-cover': 'owned', 'maybelline-sky-high': 'holygrail', 'romand-juicy-tint': 'owned' },
    profilePins: [pi('wp1', 'm-douyin', 'aegyo sal tutorial soon', 1.4), pp('wp2', 'judydoll-contour'), note('wp3', 'sparkle is a personality.', 'butter'), pl('wp4', 'l-douyin-doll'), pi('wp5', 'm-pinkflat', undefined, 1.0)],
    featuredBoard: 'b-douyin',
  },
];

export const SEED_LOOKS: Look[] = [
  { id: 'l-soft-pink', ownerId: 'sophie', title: 'Soft Pink Everyday', img: img('m-softpink'), desc: 'Two dots of Hope tapped high on the cheek, concealer only where needed, and the glow oil for shine. Fifteen minutes, coffee in hand.', occasion: 'Everyday', tags: ['Romantic', 'Soft Glam'], productIds: ['rare-soft-pinch', 'nars-radiant-concealer', 'dior-lip-glow-oil', 'maybelline-sky-high'], createdAt: ago(5) },
  { id: 'l-graphic-wing', ownerId: 'emma', title: 'Negative Space Wing', img: img('m-graphic'), desc: 'A floating crease line with the wing pulled long. Skin kept almost bare so the line does all the talking.', occasion: 'Editorial', tags: ['Editorial'], productIds: ['kvd-tattoo-liner', 'mufe-hd-skin', 'ct-setting-spray'], createdAt: ago(20) },
  { id: 'l-gradient', ownerId: 'jade', title: 'Cherry Gradient and Glass', img: img('m-glass'), desc: 'Hydro primer, a thin cushion layer pressed in, and Fig Fig dabbed in the center of the lips then blurred out.', occasion: 'Weekend', tags: ['K-Beauty'], productIds: ['milk-hydro-grip', 'clio-kill-cover', 'romand-juicy-tint', 'laneige-glowy-balm'], createdAt: ago(30) },
  { id: 'l-berry-stain', ownerId: ME_ID, title: 'Blotted Berry Stain', img: img('m-berry'), desc: 'Ruby Woo pressed in with a finger, blotted twice, then a whisper of powder. The just-ate-cherries effect.', occasion: 'Date Night', tags: ['Vintage', 'Soft Glam'], productIds: ['mac-ruby-woo', 'ct-pillow-talk-liner', 'laura-mercier-powder'], createdAt: ago(48) },
  { id: 'l-douyin-doll', ownerId: 'wen', title: 'Strawberry Milk Doll', img: img('m-douyin'), desc: 'Pink under the eyes, a shimmer aegyo sal line, soft cool contour, and a juicy gloss on top.', occasion: 'Night Out', tags: ['Douyin'], productIds: ['judydoll-contour', 'huda-rose-quartz', 'fenty-gloss-bomb', 'maybelline-sky-high'], createdAt: ago(12) },
  { id: 'l-old-hollywood', ownerId: 'lucia', title: 'Friday, 1954', img: img('m-vintage'), desc: 'Matte skin, a hard wing, and a red lip lined slightly over. Powder everything, regret nothing.', occasion: 'Night Out', tags: ['Vintage'], productIds: ['mac-ruby-woo', 'stila-stay-all-day', 'laura-mercier-powder', 'ct-glow-glide'], createdAt: ago(70) },
  { id: 'l-ten-minute', ownerId: 'mia', title: 'The Ten Minute Face', img: img('m-bronze'), desc: 'Skin tint, brushed brows, a swipe of balm on cheeks and lips, bronzer where the sun would hit.', occasion: 'Work', tags: ['Clean Girl', 'Minimalist'], productIds: ['glossier-skin-tint', 'glossier-boy-brow', 'merit-flush-balm', 'benefit-hoola'], createdAt: ago(26) },
  { id: 'l-peach-wedding', ownerId: 'sophie', title: 'Garden Wedding Guest', img: img('m-peony'), desc: 'Long-wear but soft. Flawless filter under, Rosy Glow on top, and a setting spray sandwich.', occasion: 'Wedding Guest', tags: ['Romantic', 'Soft Glam'], productIds: ['ct-flawless-filter', 'dior-rosy-glow', 'ct-setting-spray', 'ct-matte-revolution'], createdAt: ago(96) },
  { id: 'l-swatch-sunday', ownerId: 'emma', title: 'Five Reds, One Mouth', img: img('m-swatches'), desc: 'A study in reds: blue-red, brick, cherry, wine, coral. Swatched, layered, and argued about.', occasion: 'Editorial', tags: ['Editorial', 'Vintage'], productIds: ['mac-ruby-woo', 'ct-matte-revolution', 'romand-juicy-tint'], createdAt: ago(120) },
  { id: 'l-pink-flat', ownerId: 'wen', title: 'Pink Everything', img: img('m-pinkflat'), desc: 'Monochrome pink from lids to lips. Shimmer pressed in with a fingertip.', occasion: 'Weekend', tags: ['Douyin', 'Romantic'], productIds: ['huda-rose-quartz', 'rare-soft-pinch', 'laneige-glowy-balm'], createdAt: ago(150) },
  { id: 'l-golden', ownerId: 'mia', title: 'Golden Hour Bronze', img: img('m-flatlay'), desc: 'Bronzer as eyeshadow, highlighter on the lids, tinted balm everywhere else.', occasion: 'Weekend', tags: ['Clean Girl'], productIds: ['benefit-hoola', 'ct-glow-glide', 'tower28-beachplease'], createdAt: ago(200) },
];

export const SEED_BOARDS: Board[] = [
  { id: 'b-dream-vanity', ownerId: ME_ID, title: 'My Dream Vanity', desc: 'Acrylic drawers, a round mirror, and every blush I have ever wanted.', cover: img('m-vanity'), tags: ['Minimalist', 'Soft Glam'], createdAt: ago(400),
    pins: [pi('dv1', 'm-vanity', 'the mirror, specifically', 1.3), pp('dv2', 'natasha-biba', 'someday'), note('dv3', 'a drawer for every era', 'butter'), pi('dv4', 'm-flatlay', undefined, 1.0), pp('dv5', 'patrick-ta-double-take'), pi('dv6', 'm-peony', 'fresh flowers, always', 1.4)] },
  { id: 'b-everyday', ownerId: ME_ID, title: 'Everyday Face', desc: 'What actually happens on a Tuesday.', cover: img('m-softpink'), tags: ['Clean Girl'], createdAt: ago(300),
    pins: [pp('ef1', 'nars-radiant-concealer'), pp('ef2', 'rare-soft-pinch', 'one dot, not three'), pl('ef3', 'l-soft-pink'), note('ef4', 'concealer only where you need it', 'sage'), pp('ef5', 'maybelline-sky-high')] },
  { id: 'b-fall-lips', ownerId: ME_ID, title: 'Fall Lip Combos', desc: 'Liner plus something. Berry, brick, and wine.', cover: img('m-berry'), tags: ['Vintage', 'Soft Glam'], createdAt: ago(200),
    pins: [pi('fl1', 'm-berry', undefined, 1.35), pp('fl2', 'ct-pillow-talk-liner', 'base for everything'), pp('fl3', 'mac-ruby-woo', 'blotted'), pi('fl4', 'm-swatches', 'swatch study', 1.0), note('fl5', 'liner one shade deeper, always', 'blush'), pp('fl6', 'romand-juicy-tint', 'Fig Fig')] },
  { id: 'b-pink-blush', ownerId: 'sophie', title: 'Pink Blush Era', desc: 'Every pink blush that made me look like I just came in from the cold.', cover: img('m-pinkflat'), tags: ['Romantic', 'Soft Glam'], createdAt: ago(8),
    pins: [pi('pb1', 'm-pinkflat', undefined, 1.0), pp('pb2', 'rare-soft-pinch', 'Hope'), pp('pb3', 'dior-rosy-glow'), pi('pb4', 'm-softpink', 'the flush', 1.35), note('pb5', 'blush on the nose too. trust me.', 'blush'), pp('pb6', 'tower28-beachplease')] },
  { id: 'b-douyin', ownerId: 'wen', title: 'Douyin Inspiration', desc: 'Aegyo sal, sparkle, and doll lips. Saved from a thousand scrolls.', cover: img('m-douyin'), tags: ['Douyin'], createdAt: ago(14),
    pins: [pi('dy1', 'm-douyin', 'the under-eye flush', 1.4), pp('dy2', 'judydoll-contour'), pp('dy3', 'huda-rose-quartz', 'for the aegyo sal'), note('dy4', 'sparkle on the inner corner, always', 'butter'), pl('dy5', 'l-douyin-doll')] },
  { id: 'b-date-night', ownerId: 'lucia', title: 'Date Night Makeup', desc: 'Candlelit, slightly smudged, completely intentional.', cover: img('m-vintage'), tags: ['Vintage', 'Soft Glam'], createdAt: ago(60),
    pins: [pl('dn1', 'l-old-hollywood'), pp('dn2', 'ct-matte-revolution', 'Walk of No Shame'), pi('dn3', 'm-berry', undefined, 1.3), note('dn4', 'smudge the liner after dinner', 'espresso'), pp('dn5', 'ct-glow-glide')] },
  { id: 'b-old-hollywood', ownerId: 'lucia', title: 'Old Hollywood', desc: 'Pin curls, red lips, and the right kind of matte.', cover: img('p-lipstick'), tags: ['Vintage'], createdAt: ago(240),
    pins: [pi('oh1', 'm-vintage', undefined, 1.4), pp('oh2', 'mac-ruby-woo'), pp('oh3', 'stila-stay-all-day'), note('oh4', 'red is a neutral.', 'blush')] },
  { id: 'b-graphic', ownerId: 'emma', title: 'Graphic Lines', desc: 'Liner as architecture.', cover: img('m-graphic'), tags: ['Editorial'], createdAt: ago(36),
    pins: [pi('gl1', 'm-graphic', undefined, 1.4), pp('gl2', 'kvd-tattoo-liner'), note('gl3', 'a line is a decision.', 'espresso'), pi('gl4', 'p-liner', undefined, 1.0), pl('gl5', 'l-graphic-wing')] },
  { id: 'b-glass-skin', ownerId: 'jade', title: 'Glass Skin Diary', desc: 'Prep, press, and pray for no midday shine.', cover: img('m-glass'), tags: ['K-Beauty'], createdAt: ago(18),
    pins: [pi('gs1', 'm-glass', undefined, 1.35), pp('gs2', 'milk-hydro-grip'), pp('gs3', 'clio-kill-cover'), note('gs4', 'press, do not buff', 'sage'), pi('gs5', 'p-cushion', undefined, 1.0), pp('gs6', 'laneige-glowy-balm')] },
  { id: 'b-five-minute', ownerId: 'mia', title: 'Five Minute Face', desc: 'If it takes longer than a coffee, it is not in here.', cover: img('m-bronze'), tags: ['Minimalist', 'Clean Girl'], createdAt: ago(44),
    pins: [pi('fm1', 'm-bronze', undefined, 1.35), pp('fm2', 'glossier-skin-tint'), pp('fm3', 'glossier-boy-brow'), note('fm4', 'less, but better.', 'ivory'), pp('fm5', 'merit-flush-balm')] },
];

type RD = [string, string, number, string, string[], string, number, string?];
const R: RD[] = [
  ['sophie', 'rare-soft-pinch', 5, 'Hope', ['Holy Grail', 'Long Lasting'], 'One dot per cheek and I look like I just got back from a walk in the cold. Lasts through a full workday and a dinner. I own three backups.', 6],
  ['emma', 'rare-soft-pinch', 3.5, 'Grace', ['Overrated', 'Long Lasting'], 'Pigment is wild, which is a feature until it is not. Blend fast or wear it as a statement.', 80],
  ['jade', 'rare-soft-pinch', 4.5, 'Joy', ['Worth the Hype', 'Beautiful Finish'], 'Melts into cushion foundation without lifting it. Gorgeous with gradient lips.', 140],
  ['mia', 'glossier-skin-tint', 4, 'G6', ['Good Value', 'Beautiful Finish'], 'Sheer enough that my freckles show, which is the whole point. Not for full coverage people.', 30],
  ['sophie', 'dior-lip-glow-oil', 5, '001 Pink', ['Holy Grail', 'Beautiful Finish'], 'The applicator is enormous and I would not change a thing. Glassy, not sticky.', 20],
  ['lucia', 'dior-lip-glow-oil', 3, '015 Cherry', ['Overrated'], 'Pretty, but it is a gloss that costs forty dollars. I keep reaching for liner and lipstick instead.', 210],
  ['emma', 'kvd-tattoo-liner', 5, 'Trooper Black', ['Holy Grail', 'Long Lasting'], 'The felt tip is the most precise thing in my kit. Survived a fourteen-hour shoot and a rainstorm.', 40],
  ['lucia', 'mac-ruby-woo', 5, 'Ruby Woo', ['Holy Grail', 'Would Repurchase'], 'Drying, yes. Iconic, also yes. Line first, blot, and it does not move through dinner.', 70],
  ['jade', 'romand-juicy-tint', 5, 'Fig Fig', ['Holy Grail', 'Good Value'], 'The gradient lip tint. Eleven dollars. Nothing else to say.', 26],
  ['wen', 'romand-juicy-tint', 4.5, 'Jujube', ['Worth the Hype', 'Good Value'], 'Juicy and glossy, stains just enough. Jujube is the perfect doll red.', 100],
  ['jade', 'clio-kill-cover', 4.5, 'Lingerie', ['Long Lasting', 'Beautiful Finish'], 'Covers redness without looking like a mask. Press with the puff, do not swipe.', 50],
  ['wen', 'judydoll-contour', 4.5, 'Cool Grey', ['Good Value', 'Worth the Hype'], 'The cool shade looks like a real shadow on my face. Twelve dollars well spent.', 14],
  ['mia', 'glossier-boy-brow', 4, 'Brown', ['Would Repurchase'], 'Brush up, done. Holds without crunch.', 90],
  ['mia', 'merit-flush-balm', 4.5, 'Cheeky', ['Beautiful Finish', 'Good Value'], 'Fingers only. Taps in like skin. The packaging is very pretty on a shelf too.', 33],
  ['sophie', 'dior-rosy-glow', 4.5, '001 Pink', ['Beautiful Finish'], 'Turns into exactly my pink. Soft, satin, and a little magic.', 120],
  ['emma', 'natasha-biba', 5, 'Biba', ['Holy Grail', 'Beautiful Finish'], 'The mattes blend like cream. Expensive, and it earns every dollar.', 160],
  ['lucia', 'stila-stay-all-day', 4.5, 'Intense Black', ['Long Lasting', 'Would Repurchase'], 'A fine wing that does not flake by the second martini.', 190],
  ['wen', 'fenty-gloss-bomb', 4, 'Fenty Glow', ['Worth the Hype'], 'Universal is not a lie. A touch sticky, but the shine is perfect.', 60],
  ['mia', 'benefit-hoola', 3.5, 'Hoola Lite', ['Good Value', 'Patchy'], 'Nice color, but can go patchy over dewy skin tint. Better over powder.', 260],
  ['sophie', 'laneige-glowy-balm', 4, 'Gummy Bear', ['Good Value'], 'Smells like candy, feels like a cushion. Lives in every bag I own.', 300],
  ['jade', 'etude-fixing-tint', 3.5, 'Analog Rose', ['Long Lasting', 'Patchy'], 'Lasts forever, but you need to prep lips or it settles into lines.', 220],
  ['emma', 'mufe-hd-skin', 4, '2R24', ['Long Lasting'], 'Disappears on camera. A bit thirsty on dry patches.', 340],
  ['lucia', 'ct-pillow-talk-liner', 5, 'Pillow Talk', ['Holy Grail', 'Would Repurchase'], 'Under red, under nude, under gloss. It is the foundation of my lip wardrobe.', 15],
  ['wen', 'maybelline-sky-high', 4.5, 'Very Black', ['Good Value', 'Worth the Hype'], 'Doll lashes for thirteen dollars. Clump-free with one coat.', 180],
  [ME_ID, 'ct-pillow-talk-liner', 5, 'Pillow Talk', ['Holy Grail'], 'My third one this year. It is the backbone of every berry lip I wear.', 48],
  [ME_ID, 'rare-soft-pinch', 4.5, 'Grace', ['Worth the Hype', 'Long Lasting'], 'Grace layered under a powder blush is my fall uniform.', 100],
];

export const SEED_REVIEWS: Review[] = R.map(([userId, productId, rating, shade, tags, text, h], i) => ({
  id: `r${i}`, userId, productId, rating, shade, tags, text, createdAt: ago(h), sample: userId !== ME_ID,
}));

export const SEED_ACTIVITY: Activity[] = [
  { id: 'a1', userId: 'sophie', kind: 'rated', productId: 'rare-soft-pinch', rating: 5, text: 'One dot per cheek and I look like I just got back from a walk in the cold.', createdAt: ago(6) },
  { id: 'a2', userId: 'wen', kind: 'look', lookId: 'l-douyin-doll', createdAt: ago(12) },
  { id: 'a3', userId: 'sophie', kind: 'board', boardId: 'b-pink-blush', createdAt: ago(8) },
  { id: 'a4', userId: 'mia', kind: 'wishlist', productId: 'rare-soft-pinch', createdAt: ago(9) },
  { id: 'a5', userId: 'jade', kind: 'rated', productId: 'romand-juicy-tint', rating: 5, text: 'The gradient lip tint. Eleven dollars. Nothing else to say.', createdAt: ago(26) },
  { id: 'a6', userId: 'emma', kind: 'holygrail', productId: 'kvd-tattoo-liner', createdAt: ago(40) },
  { id: 'a7', userId: 'jade', kind: 'board', boardId: 'b-glass-skin', createdAt: ago(18) },
  { id: 'a8', userId: 'wen', kind: 'rated', productId: 'judydoll-contour', rating: 4.5, text: 'The cool shade looks like a real shadow on my face.', createdAt: ago(14) },
  { id: 'a9', userId: 'mia', kind: 'look', lookId: 'l-ten-minute', createdAt: ago(26) },
  { id: 'a10', userId: 'sophie', kind: 'wishlist', productId: 'ct-flawless-filter', createdAt: ago(28) },
  { id: 'a11', userId: 'lucia', kind: 'rated', productId: 'ct-pillow-talk-liner', rating: 5, text: 'Under red, under nude, under gloss.', createdAt: ago(15) },
  { id: 'a12', userId: 'mia', kind: 'rated', productId: 'merit-flush-balm', rating: 4.5, text: 'Fingers only. Taps in like skin.', createdAt: ago(33) },
  { id: 'a13', userId: 'emma', kind: 'board', boardId: 'b-graphic', createdAt: ago(36) },
  { id: 'a14', userId: 'jade', kind: 'shelf', productId: 'clio-kill-cover', createdAt: ago(50) },
];

export const TRENDS = [
  { name: 'Berry lips', img: img('m-berry'), delta: '+212%', q: 'Lips' },
  { name: 'Blush layering', img: img('m-pinkflat'), delta: '+148%', q: 'Cheeks' },
  { name: 'Soft matte', img: img('m-vintage'), delta: '+76%', q: 'matte' },
  { name: 'Glass skin', img: img('m-glass'), delta: 'Skincare', q: 'Dryness' },
  { name: 'SPF every day', img: SKINCARE_PRODUCTS.find((p) => p.category === 'Sunscreen')!.img, delta: 'Skincare', q: 'Sunscreen' },
  { name: 'Hydration layers', img: SKINCARE_PRODUCTS[0].img, delta: 'Skincare', q: 'Essences' },
  { name: 'Wash-day care', img: HAIRCARE_PRODUCTS[0].img, delta: 'Haircare', q: 'Shampoos' },
  { name: 'Hair masks & moisture', img: HAIRCARE_PRODUCTS[1].img, delta: 'Haircare', q: 'Hair Masks' },
];

export const DAYMS = DAY;
