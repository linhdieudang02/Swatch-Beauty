import { readFile } from 'node:fs/promises';
import { db, pool, catalogProductsTable, productListingDetailsTable, productMetadataOverridesTable } from '@workspace/db';
import { registerProduct, listCatalog } from '../lib/product-catalog';
import { enrichProductListing, matchesListingIdentity, rememberListingSource, saveListingResult, type ListingProduct } from '../lib/product-listing';
import { extractProductMetadata } from '../lib/product-link-parser';
import { fetchProductSource } from '../lib/product-source';
import type { CatalogProductInput } from '@workspace/api-zod';
import { eq } from 'drizzle-orm';
import { extractListingTags } from '../lib/product-listing-parser';
import { builtinIdentities } from '../lib/builtin-identities';
import { validateProductSource } from '../lib/product-source';
import { productLinkKey } from '@workspace/product-identity';
import { dirname, join } from 'node:path';

const [action, inputFile, ...flags] = process.argv.slice(2);
const force = flags.includes('--force');
const limit = Number(flags.find(v => v.startsWith('--limit='))?.split('=')[1] ?? '100000');
const only = flags.find(v => v.startsWith('--only='))?.slice(7);
try {
  if (!inputFile || !['fragrances', 'all', 'snapshots'].includes(action)) throw new Error('Use catalog:enrich fragrances|all|snapshots [--force] [--limit=N] [--only=ID]');
  if (action === 'snapshots') {
    // Small dated facts fetched from public brand pages, not invented fallback
    // values. These supplement sites that block the runtime HTTP client.
    const snapshot = JSON.parse(await readFile(inputFile, 'utf8')) as {
      checkedAt: string; products: { id?: string; name: string; brand: string; sourceUrl: string; image?: string; fields: Record<string, string> }[];
    };
    const current = await listCatalog();
    const perfumeSources = new Set((JSON.parse(await readFile(join(dirname(inputFile), 'fragrances.json'), 'utf8')) as { url: string }[]).map(p => p.url));
    for (const product of current.filter(p => p.domain === 'fragrance' && p.sourceUrl && perfumeSources.has(p.sourceUrl))) {
      // Many brand pages default JSON-LD to a sample/travel variant. These
      // records have no selected size, so publishing that price is misleading.
      const payload = { ...product, price: 0, priceKnown: false,
        retailers: product.retailers?.map(r => ({ ...r, priceLabel: 'Check brand for current sizes and prices' })) };
      await db.update(catalogProductsTable).set({ payload }).where(eq(catalogProductsTable.id, product.id));
    }
    const labels: Record<string, string> = { skinTypes: 'Skin types', hairTypes: 'Hair types', concerns: 'Concerns',
      keyIngredients: 'Key ingredients', topNotes: 'Top notes', heartNotes: 'Heart notes', baseNotes: 'Base notes',
      fragranceNotes: 'Fragrance notes', fragranceFamily: 'Fragrance family' };
    const escape = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    for (const item of snapshot.products) {
      validateProductSource(item.sourceUrl);
      const target = item.id ? builtinIdentities.find(p => p.id === item.id) : current.find(p => p.sourceUrl === item.sourceUrl);
      if (!target || !matchesListingIdentity(target, item.name, item.brand, item.sourceUrl)) throw new Error('Snapshot identity mismatch');
      const html = '<main>' + Object.entries(item.fields).map(([field, value]) => {
        if (!labels[field]) throw new Error('Unsupported snapshot field');
        return `<p>${escape(labels[field])}: ${escape(value)}</p>`;
      }).join('') + '</main>';
      const extracted = extractListingTags(html, item.sourceUrl, new Date(snapshot.checkedAt).toISOString());
      await saveListingResult({ id: target.id, ...extracted, status: 'enriched', warnings: [],
        attemptedUrl: item.sourceUrl, checkedAt: new Date(snapshot.checkedAt).toISOString() });
      if (item.image && 'sourceUrl' in target) {
        validateProductSource(item.image);
        const [existing] = await db.select().from(catalogProductsTable).where(eq(catalogProductsTable.id, target.id));
        if (existing?.payload.img === '/img/product-placeholder.svg') await db.update(catalogProductsTable)
          .set({ payload: { ...existing.payload, img: item.image } }).where(eq(catalogProductsTable.id, target.id));
      }
      console.info(JSON.stringify({ product: target.id, status: 'enriched', method: 'dated-brand-page-extraction' }));
    }
  } else if (action === 'fragrances') {
    const manifest = JSON.parse(await readFile(inputFile, 'utf8')) as { name: string; brand: string; url: string }[];
    for (const entry of manifest) {
      let preview: ReturnType<typeof extractProductMetadata> | undefined;
      try {
        const document = await fetchProductSource(entry.url);
        const candidate = extractProductMetadata(document);
        if (flags.includes('--diagnostics')) console.info(JSON.stringify({ source: entry.url, foundName: candidate.name, foundBrand: candidate.brand }));
        if (!document.blocked && matchesListingIdentity({ ...entry, id: 'new' }, candidate.name, candidate.brand, document.url)) {
          preview = candidate; rememberListingSource(document);
        }
      } catch { /* The documented record remains source-linked with unknown fields. */ }
      const product: CatalogProductInput = {
        name: entry.name, brand: entry.brand, domain: 'fragrance', category: 'Perfume', type: 'Eau de Parfum',
        price: 0, priceKnown: false,
        img: preview?.image ?? '/img/product-placeholder.svg',
        desc: '', finish: 'unspecified', aesthetics: [], shades: [], sourceUrl: entry.url,
        retailers: [{ name: `${entry.brand} official`, url: entry.url, checkedAt: new Date().toISOString().slice(0, 10),
          priceLabel: 'Check brand for current sizes and prices', kind: 'product' }],
      };
      // These individually verified source pages are distinct manifest entries,
      // not a request to accept an arbitrary user's possible duplicate.
      const registered = await registerProduct({ product, confirmDistinct: true });
      if (registered.duplicate && preview) {
        const [existing] = await db.select().from(catalogProductsTable).where(eq(catalogProductsTable.id, registered.id));
        if (existing && existing.payload.sourceUrl === entry.url) {
          const payload = { ...existing.payload };
          if (payload.img === '/img/product-placeholder.svg' && preview.image) payload.img = preview.image;
          payload.price = 0; payload.priceKnown = false;
          await db.update(catalogProductsTable).set({ payload }).where(eq(catalogProductsTable.id, registered.id));
        }
      }
      const record = await enrichProductListing({ ...product, id: registered.id });
      console.info(JSON.stringify({ product: registered.id, brand: entry.brand, name: entry.name, duplicate: registered.duplicate, status: record.status }));
    }
  } else {
    const bundled = JSON.parse(await readFile(inputFile, 'utf8')) as ListingProduct[];
    const corrections = await db.select().from(productMetadataOverridesTable);
    const all = [...new Map([...bundled, ...await listCatalog()].map(p => [p.id, p])).values()].map(p => {
      const correction = corrections.find(c => c.id === p.id);
      const next = { ...p, ...correction?.metadata } as ListingProduct;
      const excluded = new Set(correction?.excludedLinks ?? []);
      if (next.sourceUrl && excluded.has(productLinkKey(next.sourceUrl))) next.sourceUrl = undefined;
      next.retailers = next.retailers?.filter(r => !excluded.has(productLinkKey(r.url)));
      return next;
    });
    const checked = await db.select({ id: productListingDetailsTable.productId, checkedAt: productListingDetailsTable.checkedAt }).from(productListingDetailsTable);
    const recent = new Set(checked.filter(r => r.checkedAt.getTime() > Date.now() - 86_400_000).map(r => r.id));
    const pending = all.filter(p => (!only || only.split(',').includes(p.id)) && (force || !recent.has(p.id))).slice(0, limit);
    console.info(`Checking ${pending.length} of ${all.length} shared products; existing identities and reviews are unchanged.`);
    let cursor = 0, completed = 0;
    const counts: Record<string, number> = {};
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (cursor < pending.length) {
        const product = pending[cursor++];
        const record = await enrichProductListing(product);
        counts[record.status] = (counts[record.status] ?? 0) + 1;
        console.info(JSON.stringify({ completed: ++completed, total: pending.length, product: product.id, status: record.status }));
      }
    }));
    console.info(JSON.stringify({ totalCatalog: all.length, checked: pending.length, counts }));
  }
} catch (error) {
  if (error && typeof error === 'object') {
    const e = error as { name?: string; code?: string; issues?: { path?: unknown; code?: string }[] };
    console.error(JSON.stringify({ errorType: e.name, code: e.code, validation: e.issues?.map(i => ({ path: i.path, code: i.code })) }));
  }
  console.error('Catalog enrichment did not finish. Completed records are saved; rerun to resume. No product identities or personal content were removed.');
  process.exitCode = 1;
} finally { await pool.end(); }
