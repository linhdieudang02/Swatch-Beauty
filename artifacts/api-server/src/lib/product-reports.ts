import { createHash, randomUUID } from 'node:crypto';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import {
  db, catalogProductsTable as products, catalogLinksTable as links,
  productReportsTable as reports, productMetadataOverridesTable as overrides,
  productListingDetailsTable as listingDetails,
} from '@workspace/db';
import type { ProductMetadataPatch, ProductReportInput, ProductReportResolution } from '@workspace/api-zod';
import { productIdentityKey, productLinkKey, productLinks, type ProductIdentity } from '@workspace/product-identity';
import { builtinIdentities } from './builtin-identities';
import { effectiveBuiltinIdentities } from './effective-builtin-identities';
import { publicUrl } from './product-catalog';
import { appPermissions } from './app-permissions';

type Reader = Pick<typeof db, 'select'>;
export class ReportError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const canReviewMetadata = (metadata: Record<string, unknown>) => appPermissions(metadata).canReview;

export async function currentProduct(id: string, reader: Reader = db) {
  const builtin = builtinIdentities.find(p => p.id === id);
  const [row] = await reader.select().from(products).where(eq(products.id, id)).limit(1);
  const [override] = await reader.select().from(overrides).where(eq(overrides.id, id)).limit(1);
  if (!row && !builtin) throw new ReportError(404, 'Shared product not found.');
  const metadata = (row?.payload ?? {
    name: builtin!.name, brand: builtin!.brand, domain: builtin!.domain, ...override?.metadata,
  }) as unknown as ProductMetadataPatch & ProductIdentity;
  const aliases = await reader.select().from(links).where(eq(links.productId, id));
  const matchingLinks = [...new Set([
    ...(builtin?.keys ?? []).filter(k => !override?.excludedLinks.includes(k)),
    ...aliases.map(a => a.key),
  ])].sort();
  const version = createHash('sha256').update(JSON.stringify({ metadata, matchingLinks })).digest('hex');
  return { metadata, matchingLinks, version, row, builtin, override };
}

export async function submitReport(productId: string, reporterId: string, input: ProductReportInput) {
  const details = input.details.trim();
  if (!details) throw new ReportError(400, 'Describe what needs to be corrected.');
  return db.transaction(async tx => {
    // Durable per-account throttling also applies across server instances.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${reporterId}))`);
    await currentProduct(productId, tx);
    const recent = await tx.select({ id: reports.id }).from(reports).where(and(
      eq(reports.reporterId, reporterId), gte(reports.createdAt, new Date(Date.now() - 3_600_000)),
    )).limit(10);
    if (recent.length >= 10) throw new ReportError(429, 'You have sent several reports. Please try again in an hour.');
    const id = randomUUID();
    await tx.insert(reports).values({ id, productId, reporterId, reason: input.reason, details });
    return { id, status: 'open' as const };
  });
}

export async function listReports(status: string) {
  const rows = await db.select().from(reports).where(eq(reports.status, status)).orderBy(desc(reports.createdAt)).limit(100);
  return Promise.all(rows.map(async r => {
    const current = await currentProduct(r.productId);
    // Explicit allowlist: never serialize reporterId, reviewerId or audit snapshots.
    return {
      id: r.id, productId: r.productId, reason: r.reason, details: r.details, status: r.status,
      createdAt: r.createdAt.toISOString(), resolvedAt: r.resolvedAt?.toISOString(),
      metadata: current.metadata, matchingLinks: current.matchingLinks,
      version: current.version, resolutionNote: r.resolutionNote,
    };
  }));
}

export function cleanCorrection(input: ProductMetadataPatch): ProductMetadataPatch {
  const patch = { ...input };
  for (const field of ['name', 'brand'] as const) {
    if (patch[field] !== undefined) {
      patch[field] = patch[field]!.trim();
      if (!patch[field]) throw new ReportError(400, 'Name and brand cannot be blank.');
    }
  }
  try {
    if (patch.img && patch.img !== '/img/product-placeholder.svg') patch.img = publicUrl(patch.img);
    if (patch.sourceUrl) patch.sourceUrl = publicUrl(patch.sourceUrl);
    if (patch.retailers) patch.retailers = patch.retailers.map(r => ({
      ...r, url: publicUrl(r.url), checkedAt: new Date().toISOString().slice(0, 10),
    }));
  } catch { throw new ReportError(400, 'Use public HTTPS links and images without credentials.'); }
  return patch;
}

export async function resolveReport(id: string, reviewerId: string, input: ProductReportResolution) {
  if (!input.note.trim()) throw new ReportError(400, 'Add a short resolution note.');
  const patch = cleanCorrection(input.metadata ?? {});
  const removeKeys = input.removeMatchingLinks ?? [];
  if (input.action === 'correct' && !Object.keys(patch).length && !removeKeys.length)
    throw new ReportError(400, 'Change a metadata field or remove an incorrect matching link.');
  return db.transaction(async tx => {
    // Same lock as imports; corrections cannot race identity/alias registration.
    await tx.execute(sql`select pg_advisory_xact_lock(734928160)`);
    const [report] = await tx.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!report) throw new ReportError(404, 'Report not found.');
    if (report.status !== 'open') throw new ReportError(409, 'This report was already reviewed. Refresh the queue.');
    const current = await currentProduct(report.productId, tx);
    if (input.version !== current.version) throw new ReportError(409, 'This product changed. Refresh the queue before reviewing it.');
    if (removeKeys.some(key => !current.matchingLinks.includes(key)))
      throw new ReportError(400, 'Only matching links belonging to this product can be removed.');
    let after: Record<string, unknown> = { ...current.metadata };
    if (input.action === 'correct') {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${report.productId}))`);
      if (['name', 'brand', 'sourceUrl', 'retailers'].some(k => k in patch) || removeKeys.length) {
        // A corrected identity/source must not retain tags from the wrong item.
        await tx.delete(listingDetails).where(eq(listingDetails.productId, report.productId));
      }
      after = { ...current.metadata, ...patch };
      // Removing a matching link also removes it from displayed metadata.
      if (after.sourceUrl && removeKeys.includes(productLinkKey(String(after.sourceUrl)))) after.sourceUrl = '';
      if (Array.isArray(after.retailers)) after.retailers = (after.retailers as { url: string }[]).filter(r => !removeKeys.includes(productLinkKey(r.url)));
      const identityKey = productIdentityKey(after as unknown as ProductIdentity);
      const existing = identityKey
        ? await tx.select({ id: products.id }).from(products).where(eq(products.identityKey, identityKey)).limit(1) : [];
      const otherBuiltins = await effectiveBuiltinIdentities(tx);
      if (existing.some(p => p.id !== report.productId) || otherBuiltins.some(p => p.id !== report.productId && p.identityKey === identityKey))
        throw new ReportError(409, 'Another product already has this identity. Products were not merged.');
      if (current.row) {
        await tx.update(products).set({ identityKey, payload: after }).where(eq(products.id, report.productId));
      } else {
        const metadata: Record<string, unknown> = { ...current.override?.metadata, ...patch };
        if (after.sourceUrl !== current.metadata.sourceUrl) metadata.sourceUrl = after.sourceUrl;
        if (after.retailers !== current.metadata.retailers) metadata.retailers = after.retailers;
        const excludedLinks = [...new Set([
          ...(current.override?.excludedLinks ?? []), ...removeKeys,
          // A new set of purchase/source links replaces the bundled match keys too.
          ...(patch.sourceUrl !== undefined || patch.retailers !== undefined ? current.builtin!.keys : []),
        ])].filter(key => removeKeys.includes(key) || !productLinks(after as unknown as ProductIdentity).map(productLinkKey).includes(key));
        await tx.insert(overrides).values({ id: report.productId, metadata, excludedLinks })
          .onConflictDoUpdate({ target: overrides.id, set: { metadata, excludedLinks } });
      }
      const oldDisplayKeys = productLinks(current.metadata).map(productLinkKey);
      const newDisplayKeys = productLinks(after as unknown as ProductIdentity).map(productLinkKey);
      const obsoleteKeys = new Set([...removeKeys, ...oldDisplayKeys.filter(k => !newDisplayKeys.includes(k))]);
      for (const key of obsoleteKeys)
        await tx.delete(links).where(and(eq(links.key, key), eq(links.productId, report.productId)));
      for (const key of newDisplayKeys.filter(k => !removeKeys.includes(k))) {
        const found = await tx.select().from(links).where(eq(links.key, key)).limit(1);
        if (found.some(l => l.productId !== report.productId) || otherBuiltins.some(p => p.id !== report.productId && p.keys.includes(key)))
          throw new ReportError(409, 'That link belongs to another product. Products were not merged.');
        await tx.insert(links).values({ key, productId: report.productId }).onConflictDoNothing();
      }
    }
    const status = input.action === 'correct' ? 'corrected' : 'dismissed';
    await tx.update(reports).set({
      status, reviewerId, resolvedAt: new Date(), resolutionNote: input.note.trim(),
      before: { ...current.metadata, matchingLinks: current.matchingLinks },
      after: { ...after, matchingLinks: (await currentProduct(report.productId, tx)).matchingLinks },
    }).where(eq(reports.id, id));
    return { id, status };
  });
}
