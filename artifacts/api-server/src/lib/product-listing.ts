import { eq, sql } from 'drizzle-orm';
import { db, productListingDetailsTable as listings, catalogProductsTable, productMetadataOverridesTable } from '@workspace/db';
import { productLinkKey } from '@workspace/product-identity';
import { ListProductListingDetailsResponseItem as RecordSchema, type ProductListingRecord } from '@workspace/api-zod';
import { extractProductMetadata } from './product-link-parser';
import { extractListingTags } from './product-listing-parser';
import { fetchProductSource } from './product-source';
import type { RetailerDocument } from './product-link-fetch';

export interface ListingProduct {
  id: string; name: string; brand: string; domain?: string; sourceUrl?: string;
  retailers?: { url: string; kind?: string }[];
}
const normalize = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export function matchesListingIdentity(product: ListingProduct, name?: string, brand?: string, sourceUrl?: string) {
  if (!name) return false;
  const expectedBrand = normalize(product.brand), actualBrand = normalize(brand ?? ''), actualName = normalize(name);
  const compactExpected = expectedBrand.replaceAll(' ', ''), compactActual = actualBrand.replaceAll(' ', '');
  if (actualBrand && compactActual !== compactExpected && !compactActual.includes(compactExpected) && !compactExpected.includes(compactActual)) return false;
  let brandOwnedHost = false;
  try { brandOwnedHost = normalize(new URL(sourceUrl ?? product.sourceUrl ?? '').hostname.split('.').at(-2) ?? '').replaceAll(' ', '') === compactExpected; } catch { /* not a usable source */ }
  if (!actualBrand && !actualName.includes(expectedBrand) && !brandOwnedHost) return false;
  for (const concentration of ['eau de parfum', 'eau de toilette', 'body mist', 'fragrance oil']) {
    if (normalize(product.name).includes(concentration) && /eau de parfum|eau de toilette|body mist|fragrance oil/.test(actualName) && !actualName.includes(concentration)) return false;
  }
  const ignored = new Set(['the', 'and', 'for', 'with', 'eau', 'de', 'parfum', 'toilette', 'fragrance', 'perfume', 'ml', 'oz', ...expectedBrand.split(' ')]);
  const tokens = normalize(product.name).split(' ').filter(v => v.length > 1 && !ignored.has(v) && !/^\d+$/.test(v));
  const actualTokens = actualName.split(' ').filter(v => v.length > 1 && !ignored.has(v) && !/^\d+$/.test(v));
  return tokens.length > 0 && actualTokens.length > 0 && tokens.filter(v => actualTokens.includes(v)).length / Math.min(tokens.length, actualTokens.length) >= 0.6;
}
const cache = new Map<string, { at: number; document: RetailerDocument }>();
export function rememberListingSource(document: RetailerDocument) {
  if (document.blocked) return;
  if (cache.size >= 100) cache.delete(cache.keys().next().value!);
  cache.set(document.url, { at: Date.now(), document });
}

export async function saveListingResult(result: ProductListingRecord, expected?: ListingProduct) {
  const incoming = RecordSchema.parse(result);
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${incoming.id}))`);
    const [override] = await tx.select().from(productMetadataOverridesTable).where(eq(productMetadataOverridesTable.id, incoming.id));
    if (incoming.evidence.some(e => override?.excludedLinks.includes(productLinkKey(e.sourceUrl)))) throw new Error('This source was excluded by a reviewer.');
    if (expected) {
      const [current] = await tx.select().from(catalogProductsTable).where(eq(catalogProductsTable.id, incoming.id));
      const fields = { ...current?.payload, ...override?.metadata };
      if ((typeof fields.name === 'string' && normalize(fields.name) !== normalize(expected.name)) ||
          (typeof fields.brand === 'string' && normalize(fields.brand) !== normalize(expected.brand))) throw new Error('Product identity changed during source check.');
    }
    const [old] = await tx.select().from(listings).where(eq(listings.productId, incoming.id));
    const retained: Record<string, unknown> = { ...(old?.details ?? {}) };
    const previousEvidence = RecordSchema.shape.evidence.parse(old?.evidence ?? []);
    const replacedSources = incoming.status === 'enriched' ? new Set(incoming.evidence.map(e => e.sourceUrl)) : new Set<string>();
    for (const field of Object.keys(retained)) {
      const proof = previousEvidence.filter(e => e.field === field || (field === 'fragranceNotes' && ['topNotes', 'heartNotes', 'baseNotes'].includes(e.field)));
      if (proof.length && proof.every(e => replacedSources.has(e.sourceUrl))) delete retained[field];
    }
    const details = RecordSchema.shape.details.parse({ ...retained, ...incoming.details });
    const replaced = new Set(Object.keys(incoming.details));
    const evidence = [
      ...previousEvidence.filter(e => !replaced.has(e.field) && !replacedSources.has(e.sourceUrl)),
      ...incoming.evidence,
    ];
    await tx.insert(listings).values({
      productId: incoming.id, details: details as Record<string, unknown>,
      evidence: evidence as Record<string, unknown>[], status: incoming.status,
      warnings: incoming.warnings, attemptedUrl: incoming.attemptedUrl,
      checkedAt: new Date(incoming.checkedAt),
    }).onConflictDoUpdate({ target: listings.productId, set: {
      details: details as Record<string, unknown>, evidence: evidence as Record<string, unknown>[],
      status: incoming.status, warnings: incoming.warnings,
      attemptedUrl: incoming.attemptedUrl, checkedAt: new Date(incoming.checkedAt),
    } });
    return { ...incoming, details, evidence } as ProductListingRecord;
  });
}

export async function enrichProductListing(product: ListingProduct, options: { sourceLimit?: number } = {}) {
  const urls = [...new Set([product.sourceUrl, ...(product.retailers ?? []).filter(r => r.kind !== 'search').map(r => r.url)]
    .filter((u): u is string => !!u && !/\/(?:search|collections)(?:\/|[?#]|$)/i.test(u)))].slice(0, options.sourceLimit ?? 2);
  let result: ProductListingRecord = {
    id: product.id, details: {}, evidence: [], status: urls.length ? 'unavailable' : 'no_source',
    warnings: urls.length ? [] : ['No exact product-page source is available. Listing tags remain unknown.'],
    checkedAt: new Date().toISOString(),
  };
  for (const url of urls) {
    result.attemptedUrl = url;
    try {
      const cached = cache.get(url);
      const document = cached && cached.at + 300_000 > Date.now() ? cached.document : await fetchProductSource(url);
      if (document.blocked) { result.status = 'blocked'; result.warnings = ['The source blocked automated reading. Existing details were kept.']; continue; }
      const preview = extractProductMetadata(document);
      if (preview.status === 'blocked') { result.status = 'blocked'; result.warnings = preview.warnings; continue; }
      if (!matchesListingIdentity(product, preview.name, preview.brand, document.url)) {
        result.status = 'identity_mismatch'; result.warnings = ['The source did not clearly match this product and formulation. No tags were published.']; continue;
      }
      const extracted = extractListingTags(document.html, document.url);
      // Skincare claims on perfume marketing must not imply cosmetic suitability.
      if (product.domain === 'fragrance') {
        delete extracted.details.skinTypes; delete extracted.details.hairTypes;
        extracted.evidence = extracted.evidence.filter(e => e.field !== 'skinTypes' && e.field !== 'hairTypes');
      }
      result = { ...result, ...extracted, status: Object.keys(extracted.details).length ? 'enriched' : 'partial',
        warnings: Object.keys(extracted.details).length ? [] : ['This page did not explicitly list supported tags. Missing details are unknown, not unsuitable.'],
        checkedAt: new Date().toISOString(), attemptedUrl: document.url };
      rememberListingSource(document);
      if (result.status === 'enriched') break;
    } catch {
      result.status = 'unavailable';
      result.warnings = ['The source could not be read within the safe request limits or its crawling rules. Existing details were kept.'];
    }
  }
  return saveListingResult(result, product);
}
export async function listProductListings() {
  const rows = await db.select().from(listings);
  return rows.map(row => RecordSchema.parse({
    id: row.productId, details: row.details, evidence: row.evidence, status: row.status,
    warnings: row.warnings, attemptedUrl: row.attemptedUrl ?? undefined, checkedAt: row.checkedAt.toISOString(),
  }));
}
