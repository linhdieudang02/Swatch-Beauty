import type { Activity, Board, Review, ShelfStatus } from './data';

const recent = Date.now();
export const SKINCARE_DEMO_REVIEWS: Review[] = [
  { id: 'sk-demo-r1', userId: 'jade', productId: 'cosrx-snail-96', rating: 4.5, tags: ['Hydrating', 'Would Repurchase'], text: 'Sample review: a light layer before my cream is my favorite part of the evening.', createdAt: recent - 2 * 3600000, sample: true },
  { id: 'sk-demo-r2', userId: 'mia', productId: 'ordinary-squalane-cleanser', rating: 4, tags: ['Gentle', 'Good Value'], text: 'Sample review: keeping my evening shelf simple with this cleanser.', createdAt: recent - 4 * 3600000, sample: true },
  { id: 'sk-demo-r3', userId: 'sophie', productId: 'roundlab-birch-cream', rating: 4.5, tags: ['Hydrating', 'Would Repurchase'], text: 'Sample review: a little cream and an early night. My kind of beauty ritual.', createdAt: recent - 5 * 3600000, sample: true },
];

export const SKINCARE_DEMO_BOARDS: Board[] = [
  { id: 'sk-demo-board', ownerId: 'jade', title: 'My Evening Skincare Shelf', desc: 'Sample board · cleansers, hydration, and a slower evening.', cover: 'https://d1flfk77wl2xk4.cloudfront.net/Assets/96/819/XXL_p0056481996.jpg', tags: ['K-Beauty'], createdAt: recent - 3600000,
    pins: [
      { id: 'sk-pin1', kind: 'product', productId: 'cosrx-low-ph-cleanser', caption: 'Start with a clean slate.' },
      { id: 'sk-pin2', kind: 'product', productId: 'cosrx-snail-96', caption: 'A hydration step.' },
      { id: 'sk-pin3', kind: 'product', productId: 'cosrx-snail-92-cream', caption: 'Finish with moisturizer.' },
      { id: 'sk-pin4', kind: 'note', text: 'Skincare is personal. Patch test new products and follow the packaging instructions.', tone: 'sage' },
    ] },
];

export const SKINCARE_DEMO_ACTIVITY: Activity[] = [
  ...SKINCARE_DEMO_REVIEWS.map((r) => ({ id: `activity-${r.id}`, userId: r.userId, kind: 'rated' as const, productId: r.productId, rating: r.rating, text: r.text, createdAt: r.createdAt })),
  { id: 'sk-demo-a-board', userId: 'jade', kind: 'board', boardId: 'sk-demo-board', createdAt: recent - 3600000 },
];

export const SKINCARE_DEMO_SHELVES: Record<string, Record<string, ShelfStatus>> = {
  jade: { 'cosrx-snail-96': 'holygrail', 'cosrx-low-ph-cleanser': 'owned', 'cosrx-snail-92-cream': 'owned', 'roundlab-birch-sunscreen-triple': 'wishlist' },
  mia: { 'ordinary-squalane-cleanser': 'owned', 'ordinary-hyaluronic': 'owned', 'ordinary-natural-moisturizer': 'owned' },
  sophie: { 'roundlab-birch-cream': 'owned', 'roundlab-dokdo-mask': 'wishlist', 'cosrx-snail-eye-cream': 'owned' },
};
