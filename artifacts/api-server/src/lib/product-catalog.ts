import { randomUUID } from 'node:crypto';
import { eq, inArray, sql } from 'drizzle-orm';
import { db, catalogLinksTable as links, catalogProductsTable as products } from '@workspace/db';
import { ListProductCatalogResponse, type CatalogBulkImportResponse, type CatalogMatch, type CatalogMatches, type CatalogRegistrationInput, type CatalogProduct } from '@workspace/api-zod';
import { possibleProductMatch, productIdentityKey, productLinkKey, productLinks, type ProductIdentity } from '@workspace/product-identity';
import { builtinIdentities } from './builtin-identities';
import { effectiveBuiltinIdentities } from './effective-builtin-identities';

type Reader = Pick<typeof db, 'select'>;
const builtinMatch = (id: string): CatalogMatch => ({ id });
const dynamicMatch = (payload: Record<string, unknown>): CatalogMatch => ({ id: String(payload.id), product: payload as unknown as CatalogProduct });

export function publicUrl(value: string): string {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) throw new Error('Use public HTTPS product links without credentials.');
  for (const k of [...u.searchParams.keys()]) {
    if (/^(utm_|ref$|ref_|tag$|linkcode$|fbclid$|gclid$|access_token$|token$|signature$|x-amz-)/i.test(k)) u.searchParams.delete(k);
  }
  u.hash = '';
  return u.href;
}

export async function catalogMatches(identity: ProductIdentity, extraUrls: string[] = [], reader: Reader = db): Promise<CatalogMatches> {
  const builtinProducts = await effectiveBuiltinIdentities(reader);
  const keys = [...new Set([...productLinks(identity), ...extraUrls].map(productLinkKey))];
  const identityKey = productIdentityKey(identity);
  const builtin = builtinProducts.find(p => p.keys.some(k => keys.includes(k)) || (identityKey && identityKey === p.identityKey));
  if (builtin) return { exact: builtinMatch(builtin.id), candidates: [] };
  if (keys.length) {
    const [alias] = await reader.select().from(links).where(inArray(links.key, keys)).limit(1);
    if (alias) {
      if (builtinIdentities.some(p => p.id === alias.productId)) return { exact: builtinMatch(alias.productId), candidates: [] };
      const [row] = await reader.select().from(products).where(eq(products.id, alias.productId)).limit(1);
      if (row) return { exact: dynamicMatch(row.payload), candidates: [] };
    }
  }
  if (identityKey) {
    const [row] = await reader.select().from(products).where(eq(products.identityKey, identityKey)).limit(1);
    if (row) return { exact: dynamicMatch(row.payload), candidates: [] };
  }
  // This capped pass is suggestions only. Exact checks above use unique indexes.
  const rows = identity.name && identity.brand ? await reader.select().from(products).limit(500) : [];
  const candidates = [
    ...builtinProducts.filter(p => possibleProductMatch(identity, p)).map(p => builtinMatch(p.id)),
    ...rows.filter(p => possibleProductMatch(identity, p.payload as unknown as ProductIdentity)).map(p => dynamicMatch(p.payload)),
  ].slice(0, 6);
  return { candidates };
}

export class CatalogConflict extends Error {
  constructor(public candidates: CatalogMatch[]) { super('This may already be in Swatch. Choose a match or confirm this is a different product.'); }
}

export async function registerProduct(input: CatalogRegistrationInput) {
  const p = input.product;
  // Ignore client IDs, counts, ownership, and timestamps. Never publish personal data.
  const identity: ProductIdentity = { ...p, name: p.name.trim(), brand: p.brand.trim() };
  const urls = [...new Set([...productLinks(identity), ...(input.sourceUrls ?? [])].map(publicUrl))];
  const keys = urls.map(productLinkKey);
  return db.transaction(async tx => {
    // Serialize the short read/insert sequence across processes and users. Unique
    // constraints are a second safeguard, including simultaneous first imports.
    await tx.execute(sql`select pg_advisory_xact_lock(734928160)`);
    const found = await catalogMatches(identity, urls, tx);
    if (found.exact) {
      if (keys.length) await tx.insert(links).values(keys.map(key => ({ key, productId: found.exact!.id }))).onConflictDoNothing();
      return { ...found.exact, duplicate: true };
    }
    if (found.candidates.length && !input.confirmDistinct) throw new CatalogConflict(found.candidates);
    const today = new Date().toISOString().slice(0, 10);
    const product: CatalogProduct = {
      ...p, name: p.name.trim(), brand: p.brand.trim(), id: `product-${randomUUID()}`,
      baseRating: 0, baseCount: 0, importedAt: today,
      sourceUrl: p.sourceUrl ? publicUrl(p.sourceUrl) : undefined,
      retailers: p.retailers?.map(r => ({ ...r, url: publicUrl(r.url), checkedAt: today })),
    };
    if (!product.name || !product.brand) throw new Error('A product name and brand are required.');
    if (product.img !== '/img/product-placeholder.svg') publicUrl(product.img);
    const payload = product as unknown as Record<string, unknown>;
    await tx.insert(products).values({ id: product.id, identityKey: productIdentityKey(identity), payload });
    if (keys.length) await tx.insert(links).values(keys.map(key => ({ key, productId: product.id }))).onConflictDoNothing();
    return { id: product.id, product, duplicate: false };
  });
}

export async function registerProductsBulk(inputs: CatalogRegistrationInput[]): Promise<CatalogBulkImportResponse> {
  if (inputs.length < 1 || inputs.length > 100) throw new Error('Provide 1 to 100 products.');
  const items: CatalogBulkImportResponse['items'] = [];
  for (const [index, input] of inputs.entries()) {
    try {
      const categories: Record<string, string[]> = {
        makeup: ['Lips', 'Cheeks', 'Eyes', 'Face', 'Brows', 'Setting'],
        skincare: ['Cleansers', 'Toners', 'Essences', 'Serums', 'Moisturizers', 'Sunscreen', 'Masks', 'Eye Care', 'Treatments'],
        haircare: ['Shampoos', 'Conditioners', 'Hair Masks', 'Leave-In Care', 'Hair Oils', 'Scalp Care', 'Styling', 'Heat Protection', 'Dry Shampoo'],
        fragrance: ['Perfume', 'Body Mist', 'Fragrance Oil'],
      };
      if (!categories[input.product.domain]?.includes(input.product.category)) {
        items.push({ index, status: 'failed', message: 'The category does not belong to this beauty domain.' });
        continue;
      }
      const result = await registerProduct(input);
      items.push({ index, status: result.duplicate ? 'duplicate' : 'created', id: result.id });
    } catch (error) {
      if (error instanceof CatalogConflict) {
        items.push({ index, status: 'conflict', candidates: error.candidates, message: error.message });
      } else {
        items.push({ index, status: 'failed', message: 'This product could not be saved. Check its details and retry.' });
      }
    }
  }
  return {
    total: inputs.length,
    created: items.filter(item => item.status === 'created').length,
    duplicates: items.filter(item => item.status === 'duplicate').length,
    conflicts: items.filter(item => item.status === 'conflict').length,
    failed: items.filter(item => item.status === 'failed').length,
    items,
  };
}

export async function listCatalog() {
  const rows = await db.select().from(products);
  return ListProductCatalogResponse.parse(rows.map(r => r.payload));
}
