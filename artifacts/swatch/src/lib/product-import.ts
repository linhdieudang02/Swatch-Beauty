import type { Product } from './data';

export type NewProductInput = Omit<Product, 'id' | 'baseRating' | 'baseCount'>;

export function productLinkKey(value: string): string {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    const asin = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:\/|$)/i)?.[1];
    if (host.startsWith('amazon.') && asin) return `${host}/dp/${asin.toUpperCase()}`;
    const sephoraId = host === 'sephora.com' && url.pathname.match(/-P(\d+)/i)?.[1];
    if (sephoraId) return `${host}/product/P${sephoraId}`;
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'tag', 'ref', 'ref_', 'linkCode', 'fbclid', 'gclid'].forEach(k => url.searchParams.delete(k));
    url.searchParams.sort();
    return `${host}${url.pathname.replace(/\/$/, '')}${url.search}`;
  } catch { return value; }
}

export function findLinkedProduct(products: Product[], url: string): Product | undefined {
  const key = productLinkKey(url);
  return products.find(p => [p.sourceUrl, ...(p.retailers?.map(r => r.url) ?? [])].some(link => link && productLinkKey(link) === key));
}

export function formatProductPrice(p: Product): string {
  if (p.priceKnown === false) return 'Price not listed';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency || 'USD', maximumFractionDigits: 2 }).format(p.price);
  } catch { return `${p.price} ${p.currency || ''}`.trim(); }
}
