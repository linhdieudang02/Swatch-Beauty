import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, productReportsTable as reports, catalogLinksTable as links, catalogProductsTable as products, productMetadataOverridesTable as overrides, productListingDetailsTable as listingDetails } from '@workspace/db';
import { ListProductReportsResponse, ReportProductBody, ResolveProductReportBody } from '@workspace/api-zod';
import { registerProduct, catalogMatches } from './product-catalog';
import { canReviewMetadata, cleanCorrection, currentProduct, listReports, resolveReport, submitReport } from './product-reports';
import { productLinkKey } from '@workspace/product-identity';

const run = randomUUID();
const ids: string[] = [];
const reportIds: string[] = [];
const listingBackups: (typeof listingDetails.$inferSelect)[] = [];
async function backupListing(id: string) {
  const [row] = await db.select().from(listingDetails).where(eq(listingDetails.productId, id));
  if (row) listingBackups.push(row);
}
async function fixture(label: string) {
  const sourceUrl = `https://example.com/reports/${run}/${label}`;
  const result = await registerProduct({ product: {
    name: `QA report ${label} ${run}`, brand: `QA report ${run}`, domain: 'makeup', category: 'Lips',
    type: 'Lipstick', img: '/img/product-placeholder.svg', price: 5, desc: 'Temporary test product',
    finish: 'satin', shades: [], aesthetics: [], sourceUrl,
  }, confirmDistinct: true });
  ids.push(result.id);
  const report = await submitReport(result.id, `reporter-${run}`, { reason: 'name', details: 'The shared product title is wrong.' });
  reportIds.push(report.id);
  return { id: result.id, reportId: report.id, sourceUrl };
}
after(async () => {
  if (reportIds.length) await db.delete(reports).where(inArray(reports.id, reportIds));
  if (ids.length) {
    await db.delete(links).where(inArray(links.productId, ids));
    await db.delete(products).where(inArray(products.id, ids));
  }
  for (const row of listingBackups) await db.insert(listingDetails).values(row).onConflictDoUpdate({ target: listingDetails.productId, set: row });
  await pool.end();
});

test('reviewer authorization accepts explicit server-owned review/admin/developer roles, never user-editable claims', () => {
  assert(canReviewMetadata({ role: 'catalog_reviewer' }));
  assert(canReviewMetadata({ role: 'admin' }));
  assert(canReviewMetadata({ roles: ['developer'] }));
  for (const m of [{}, { role: 'user' }, { isAdmin: true }, { unsafeMetadata: { role: 'catalog_reviewer' } }])
    assert.equal(canReviewMetadata(m), false);
  assert.equal(ReportProductBody.strict().safeParse({ reason: 'name', details: 'wrong', role: 'admin' }).success, false);
});
test('correction changes only metadata, preserves ID and counters, and omits reporter identity', async () => {
  const f = await fixture('preserve');
  const before = await currentProduct(f.id);
  const list = ListProductReportsResponse.parse(await listReports('open'));
  const report = list.find(r => r.id === f.reportId)!;
  assert(report);
  assert(!JSON.stringify(report).includes(`reporter-${run}`));
  assert(!('reporterId' in report));
  await resolveReport(f.reportId, `reviewer-${run}`, { action: 'correct', note: 'Verified title', version: before.version, metadata: { name: `${before.metadata.name} corrected` } });
  const after = await currentProduct(f.id);
  assert.equal(after.row?.id, f.id);
  assert.equal(after.row?.payload.baseCount, before.row?.payload.baseCount);
  assert.equal(after.row?.payload.baseRating, before.row?.payload.baseRating);
  assert.notEqual(after.metadata.name, before.metadata.name);
  const [audit] = await db.select().from(reports).where(eq(reports.id, f.reportId));
  assert.equal(audit?.status, 'corrected');
  assert.equal(audit?.before?.name, before.metadata.name);
  assert.equal(audit?.after?.name, after.metadata.name);
  await assert.rejects(resolveReport(f.reportId, 'reviewer', { action: 'dismiss', note: 'again', version: after.version }), { status: 409 });
});
test('mistaken links can be detached without moving or deleting the product', async () => {
  const f = await fixture('unlink');
  const c = await currentProduct(f.id);
  await resolveReport(f.reportId, 'reviewer', { action: 'correct', note: 'Wrong retailer match', version: c.version, removeMatchingLinks: [productLinkKey(f.sourceUrl)] });
  const after = await currentProduct(f.id);
  assert.equal(after.metadata.sourceUrl, '');
  assert.equal(after.matchingLinks.length, 0);
  assert.equal((await catalogMatches({ name: '', brand: '', sourceUrl: f.sourceUrl })).exact, undefined);
  assert(after.row);
});
test('stale reviewers cannot overwrite a correction from another report', async () => {
  const f = await fixture('stale');
  const second = await submitReport(f.id, `second-${run}`, { reason: 'image', details: 'Wrong image' });
  reportIds.push(second.id);
  const c = await currentProduct(f.id);
  await resolveReport(f.reportId, 'reviewer', { action: 'correct', note: 'Name checked', version: c.version, metadata: { name: `${c.metadata.name} fixed` } });
  await assert.rejects(resolveReport(second.id, 'reviewer', { action: 'correct', note: 'Old name', version: c.version, metadata: { name: 'Stale name' } }), { status: 409 });
});
test('identity collisions roll back correction and leave report open', async () => {
  const a = await fixture('collision-a');
  const b = await fixture('collision-b');
  const first = await currentProduct(a.id);
  const second = await currentProduct(b.id);
  await assert.rejects(resolveReport(a.reportId, 'reviewer', { action: 'correct', note: 'Conflicting', version: first.version, metadata: { name: second.metadata.name!, brand: second.metadata.brand! } }), { status: 409 });
  assert.equal((await currentProduct(a.id)).metadata.name, first.metadata.name);
  const [r] = await db.select().from(reports).where(eq(reports.id, a.reportId));
  assert.equal(r?.status, 'open');
});
test('dismissal leaves product metadata and aliases unchanged', async () => {
  const f = await fixture('dismiss');
  const c = await currentProduct(f.id);
  await resolveReport(f.reportId, 'reviewer', { action: 'dismiss', note: 'Details are correct', version: c.version });
  assert.equal((await currentProduct(f.id)).version, c.version);
});
test('malformed corrections, blank reports and unknown products are rejected', async () => {
  assert.throws(() => cleanCorrection({ name: '   ' }), { status: 400 });
  for (const url of ['javascript:alert(1)', 'http://example.com', 'https://name:pass@example.com', 'https://example.com:8080']) {
    assert.throws(() => cleanCorrection({ img: url }), { status: 400 });
    assert.throws(() => cleanCorrection({ sourceUrl: url }), { status: 400 });
  }
  assert.equal(ResolveProductReportBody.shape.metadata.unwrap().strict().safeParse({ id: 'replacement' }).success, false);
  await assert.rejects(submitReport('unknown', 'user', { reason: 'name', details: 'wrong' }), { status: 404 });
  await assert.rejects(submitReport('unknown', 'user', { reason: 'name', details: ' ' }), { status: 400 });
});
test('bundled products accept sparse corrections without copying ratings or personal data', async () => {
  // This fixture is used only if untouched; never overwrite an existing correction.
  const id = 'clio-kill-cover';
  await backupListing(id);
  const [existing] = await db.select().from(overrides).where(eq(overrides.id, id));
  if (existing) return;
  const report = await submitReport(id, `builtin-${run}`, { reason: 'name', details: 'Temporary regression test' });
  reportIds.push(report.id);
  try {
    const c = await currentProduct(id);
    await resolveReport(report.id, 'reviewer', { action: 'correct', note: 'Temporary verification', version: c.version, metadata: { name: `${c.metadata.name} QA ${run}` } });
    const after = await currentProduct(id);
    assert.equal(after.row, undefined);
    assert.equal(after.builtin?.id, id);
    assert.equal(after.override?.metadata.name, `${c.metadata.name} QA ${run}`);
    assert(!('baseCount' in after.override!.metadata));
  } finally { await db.delete(overrides).where(eq(overrides.id, id)); }
});
test('removing a bundled matching link stops future accidental matches', async () => {
  const id = 'gisou-honey-hair-oil';
  await backupListing(id);
  const c = await currentProduct(id);
  // Leave existing community corrections/aliases alone.
  if (c.override || (await db.select().from(links).where(eq(links.productId, id))).length) return;
  const report = await submitReport(id, `builtin-link-${run}`, { reason: 'accidental_match', details: 'Temporary link-detachment regression' });
  reportIds.push(report.id);
  try {
    const key = c.matchingLinks[0]!;
    await resolveReport(report.id, 'reviewer', { action: 'correct', note: 'Temporary verification', version: c.version, removeMatchingLinks: [key] });
    const after = await currentProduct(id);
    assert.equal(after.matchingLinks.includes(key), false);
    assert(after.override?.excludedLinks.includes(key));
    assert.equal((await catalogMatches({ name: '', brand: '', sourceUrl: `https://${key}` })).exact, undefined);
  } finally { await db.delete(overrides).where(eq(overrides.id, id)); }
});
test('report throttling persists per authenticated identity', async () => {
  const f = await fixture('rate-limit');
  for (let i = 0; i < 10; i++) {
    const receipt = await submitReport(f.id, `rate-limit-${run}`, { reason: 'other', details: 'Temporary rate-limit test' });
    reportIds.push(receipt.id);
  }
  await assert.rejects(submitReport(f.id, `rate-limit-${run}`, { reason: 'other', details: 'Eleventh report' }), { status: 429 });
});
