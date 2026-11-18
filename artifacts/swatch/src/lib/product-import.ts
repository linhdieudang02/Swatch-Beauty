import type { Product } from './data';
import { productLinkKey, productLinks } from '@workspace/product-identity';
export { productLinkKey } from '@workspace/product-identity';

export type NewProductInput = Omit<Product, 'id' | 'baseRating' | 'baseCount'>;

export function findLinkedProduct(products: Product[], url: string): Product | undefined {
  const key = productLinkKey(url);
  return products.find(p => productLinks(p).some(link => productLinkKey(link) === key));
}

export function formatProductPrice(p: Product): string {
  if (p.priceKnown === false) return 'Price not listed';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: p.currency || 'USD', maximumFractionDigits: 2 }).format(p.price);
  } catch { return `${p.price} ${p.currency || ''}`.trim(); }
}
