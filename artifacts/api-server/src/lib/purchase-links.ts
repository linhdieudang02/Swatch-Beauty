import { randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { db, purchaseLinkSuggestionsTable as suggestions, catalogLinksTable as links } from '@workspace/db';
import type { PurchaseLinkInput, PurchaseLinkResolution } from '@workspace/api-zod';
import { productLinkKey } from '@workspace/product-identity';
import { currentProduct, ReportError } from './product-reports';
import { effectiveBuiltinIdentities } from './effective-builtin-identities';
import { publicUrl } from './product-catalog';

export function cleanPurchaseLink(input: PurchaseLinkInput): PurchaseLinkInput {
  const name = input.name.trim();
  if (!name || name.length > 100) throw new ReportError(400, 'Add a retailer name in 100 characters or fewer.');
  try {
    const url = publicUrl(input.url.trim());
    const host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!host.includes('.') || isIP(host) || /(?:^|\.)(localhost|local|internal|test|invalid|example)$/.test(host))
      throw new Error('Not a public retailer');
    if (url.length > 2048 || (input.regionNote?.length ?? 0) > 500) throw new Error('Too long');
    return { name, url, regionNote: input.regionNote?.trim() ?? '' };
  } catch { throw new ReportError(400, 'Use a public HTTPS retailer link, without credentials, local addresses, or custom ports.'); }
}

export async function suggestPurchaseLink(productId: string, submitterId: string, input: PurchaseLinkInput) {
  const clean = cleanPurchaseLink(input);
  const key = productLinkKey(clean.url);
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${submitterId}))`);
    await tx.execute(sql`select pg_advisory_xact_lock(734928160)`);
    const current = await currentProduct(productId, tx);
    const recent = await tx.select({ id: suggestions.id }).from(suggestions).where(and(
      eq(suggestions.submitterId, submitterId), gte(suggestions.createdAt, new Date(Date.now() - 3_600_000)),
    )).limit(10);
    if (recent.length >= 10) throw new ReportError(429, 'You have suggested several links. Please try again in an hour.');
    const [duplicate] = await tx.select({ id: suggestions.id }).from(suggestions).where(and(
      eq(suggestions.productId, productId), eq(suggestions.linkKey, key),
      inArray(suggestions.status, ['pending', 'approved']),
    )).limit(1);
    if (duplicate || current.matchingLinks.includes(key))
      throw new ReportError(409, 'This purchase link is already known or waiting for review.');
    const [alias] = await tx.select().from(links).where(eq(links.key, key)).limit(1);
    const builtins = await effectiveBuiltinIdentities(tx);
    if (alias || builtins.some(p => p.id !== productId && p.keys.includes(key)))
      throw new ReportError(409, 'This link already belongs to another product. Check the exact product and variant.');
    const id = randomUUID();
    await tx.insert(suggestions).values({ id, productId, submitterId, ...clean, linkKey: key });
    return { id, status: 'pending' as const };
  });
}

export async function approvedPurchaseLinks(productId: string) {
  await currentProduct(productId);
  // If an existing product correction removes an incorrect alias, it must also
  // disappear here; an old approval must never restore that removed link.
  const rows = await db.select({ suggestion: suggestions }).from(suggestions).innerJoin(links, and(
    eq(links.key, suggestions.linkKey), eq(links.productId, suggestions.productId),
  )).where(and(eq(suggestions.productId, productId), eq(suggestions.status, 'approved')))
    .orderBy(desc(suggestions.reviewedAt));
  return rows.map(({ suggestion: r }) => ({
    id: r.id, name: r.name, url: r.url, regionNote: r.regionNote, reviewedAt: r.reviewedAt!.toISOString(),
  }));
}

export async function purchaseLinkReviews(status: string) {
  const rows = await db.select().from(suggestions).where(eq(suggestions.status, status))
    .orderBy(desc(suggestions.createdAt)).limit(100);
  return Promise.all(rows.map(async r => {
    const current = await currentProduct(r.productId);
    return {
      id: r.id, productId: r.productId, productName: current.metadata.name ?? r.productId,
      brand: current.metadata.brand ?? '', name: r.name, url: r.url, regionNote: r.regionNote,
      status: r.status, createdAt: r.createdAt.toISOString(), reviewedAt: r.reviewedAt?.toISOString(),
      resolutionNote: r.resolutionNote,
    };
  }));
}

export async function resolvePurchaseLink(id: string, reviewerId: string, input: PurchaseLinkResolution) {
  const note = input.note.trim();
  if (!note || note.length > 2000) throw new ReportError(400, 'Add a short review note in 2,000 characters or fewer.');
  return db.transaction(async tx => {
    // Approval and catalog imports use one lock, so a link can never become
    // matching evidence for two products during concurrent decisions/imports.
    await tx.execute(sql`select pg_advisory_xact_lock(734928160)`);
    const [row] = await tx.select().from(suggestions).where(eq(suggestions.id, id)).limit(1);
    if (!row) throw new ReportError(404, 'Purchase link suggestion not found.');
    if (row.status !== 'pending') throw new ReportError(409, 'This link was already reviewed. Refresh the queue.');
    await currentProduct(row.productId, tx);
    if (input.action === 'approve') {
      cleanPurchaseLink(row);
      const [alias] = await tx.select().from(links).where(eq(links.key, row.linkKey)).limit(1);
      const builtins = await effectiveBuiltinIdentities(tx);
      if ((alias && alias.productId !== row.productId) || builtins.some(p => p.id !== row.productId && p.keys.includes(row.linkKey)))
        throw new ReportError(409, 'This link belongs to another product. It was not published.');
      await tx.insert(links).values({ key: row.linkKey, productId: row.productId }).onConflictDoNothing();
    }
    const status = input.action === 'approve' ? 'approved' as const : 'rejected' as const;
    await tx.update(suggestions).set({ status, reviewerId, reviewedAt: new Date(), resolutionNote: note })
      .where(eq(suggestions.id, id));
    return { id, status };
  });
}
