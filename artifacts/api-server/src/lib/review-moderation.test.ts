import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, reviewReportsTable as reports, reviewsTable as reviews } from '@workspace/db';
import { builtinIdentities } from './builtin-identities';
import {
  deleteMemberReview, importMemberReviews, listMemberReviewReports, listMemberReviews, reportMemberReview,
  resolveMemberReviewReport, ReviewError, SafeImportMyReviewsBody, saveMemberReview,
  listAdminReviews, moderateAdminReview,
} from './review-moderation';

const run = randomUUID();
const reviewIds: string[] = [];
const reportIds: string[] = [];
const products = builtinIdentities.map(product => product.id);
const author = (id: string) => ({ id, name: 'Test member', avatar: '' });
const reviewInput = (productId: string, text = 'A temporary review for moderation verification.') => ({
  productId, rating: 4.5, shade: 'Rose', tags: ['Long Lasting'], text, visibility: 'public' as const,
});
async function addReview(owner: string, productId: string, text?: string) {
  const review = await saveMemberReview(author(owner), reviewInput(productId, text));
  reviewIds.push(review.id);
  return review;
}

after(async () => {
  if (reportIds.length) await db.delete(reports).where(inArray(reports.id, reportIds));
  if (reviewIds.length) await db.delete(reports).where(inArray(reports.reviewId, reviewIds));
  if (reviewIds.length) await db.delete(reviews).where(inArray(reviews.id, reviewIds));
  await pool.end();
});

test('admins can inspect hidden reviews and hide or restore with audit history and stale-write protection', async () => {
  const review = await addReview(`admin-review-${run}`, products[0]!);
  const listed = (await listAdminReviews(0)).find(row => row.id === review.id);
  assert(listed);
  await assert.rejects(moderateAdminReview(review.id, 'test-admin', {
    status: 'hidden', note: ' ', updatedAt: listed.updatedAt,
  }), { status: 400 });
  const hidden = await moderateAdminReview(review.id, 'test-admin', {
    status: 'hidden', note: 'Spam verification', updatedAt: listed.updatedAt,
  });
  assert.equal(hidden.moderationStatus, 'hidden');
  assert(!(await listMemberReviews()).some(row => row.id === review.id));
  assert((await listAdminReviews(0)).some(row => row.id === review.id && row.moderationStatus === 'hidden'));
  await assert.rejects(moderateAdminReview(review.id, 'test-admin', {
    status: 'visible', note: 'Stale edit', updatedAt: listed.updatedAt,
  }), { status: 409 });
  const restored = await moderateAdminReview(review.id, 'test-admin', {
    status: 'visible', note: 'Verified genuine', updatedAt: hidden.updatedAt,
  });
  assert.equal(restored.moderationStatus, 'visible');
  assert((await listMemberReviews()).some(row => row.id === review.id));
  const history = await db.select().from(reports).where(eq(reports.reviewId, review.id));
  assert.equal(history.length, 2);
  assert(history.every(row => row.reviewerId === 'test-admin' && row.status === 'resolved'));
});

test('import accepts only review content and is idempotent for the authenticated owner', async () => {
  const owner = `review-owner-${run}`;
  const row = reviewInput(products[0]!);
  assert.equal(SafeImportMyReviewsBody.safeParse({ reviews: [row] }).success, true);
  assert.equal(SafeImportMyReviewsBody.safeParse({ reviews: [{ ...row, userId: 'someone-else' }] }).success, false);
  assert.equal(SafeImportMyReviewsBody.safeParse({ reviews: [{ ...row, sample: true }] }).success, false);
  assert.equal(SafeImportMyReviewsBody.safeParse({ reviews: [{ ...row, authorId: 'someone-else' }] }).success, false);

  assert.deepEqual(await importMemberReviews(author(owner), [row]), { imported: 1 });
  assert.deepEqual(await importMemberReviews(author(owner), [row]), { imported: 0 });
  const own = await listMemberReviews(owner);
  const imported = own.find(review => review.productId === row.productId);
  assert(imported);
  reviewIds.push(imported.id);
  assert.equal(imported.authorId, owner);
  assert.equal(imported.authorName, 'Test member');
  assert.equal(imported.text, row.text);
  await assert.rejects(importMemberReviews(author(owner), [row, row]), { status: 400 });
});

test('review writes are scoped to the active owner and updates keep one review per product', async () => {
  const productId = products[1]!;
  const firstOwner = `review-first-${run}`;
  const secondOwner = `review-second-${run}`;
  const first = await addReview(firstOwner, productId);
  const updated = await saveMemberReview(author(firstOwner), reviewInput(productId, 'Updated by its owner.'));
  const second = await addReview(secondOwner, productId, 'A separate member review.');
  assert.equal(updated.id, first.id);
  assert.equal(updated.authorId, firstOwner);
  assert.equal(updated.text, 'Updated by its owner.');
  assert.notEqual(second.id, first.id);
  assert.equal(second.authorId, secondOwner);
  assert.equal((await db.select().from(reviews).where(eq(reviews.productId, productId))).filter(r =>
    r.authorId === firstOwner || r.authorId === secondOwner).length, 2);
  assert.deepEqual(await deleteMemberReview(firstOwner, productId), { deleted: true });
  assert.equal((await listMemberReviews('viewer')).some(review => review.id === first.id), false);
  assert.equal((await listMemberReviews('viewer')).some(review => review.id === second.id), true);
});

test('reports keep reporter IDs private and moderators can hide and restore reviews', async () => {
  const owner = `reported-owner-${run}`;
  const reporter = `private-reporter-${run}`;
  const secondReporter = `private-reporter-two-${run}`;
  const row = await addReview(owner, products[2]!);
  await assert.rejects(reportMemberReview(row.id, owner), { status: 400 });
  await assert.rejects(reportMemberReview('fictional-seed-review', reporter), { status: 404 });
  const first = await reportMemberReview(row.id, reporter, 'Looks like repetitive promotional spam.');
  reportIds.push(first.id);
  await assert.rejects(reportMemberReview(row.id, reporter, ''), { status: 409 });
  const second = await reportMemberReview(row.id, secondReporter, '');
  reportIds.push(second.id);

  const queue = await listMemberReviewReports('open');
  const item = queue.find(report => report.id === first.id)!;
  assert(item);
  assert.equal(item.authorId, owner);
  assert.equal(item.text, row.text);
  assert.equal(item.details, 'Looks like repetitive promotional spam.');
  assert.equal('reporterId' in item, false);
  assert.equal(JSON.stringify(queue).includes(reporter), false);

  await resolveMemberReviewReport(first.id, `moderator-${run}`, { action: 'hide', note: 'Confirmed repeated promotion.' });
  assert.equal((await listMemberReviews('public-viewer')).filter(review => review.productId === row.productId).length, 0);
  const privateReview = (await listMemberReviews(owner)).find(review => review.id === row.id);
  assert.equal(privateReview?.moderationStatus, 'hidden');
  assert.equal(privateReview?.moderationNote, 'This review is hidden from the community while it is under review.');

  await resolveMemberReviewReport(second.id, `moderator-${run}`, { action: 'restore', note: 'The report did not match the policy.' });
  assert.equal((await listMemberReviews('public-viewer')).filter(review => review.productId === row.productId).length, 1);
  assert.equal((await listMemberReviews(owner)).find(review => review.id === row.id)?.moderationStatus, 'visible');
});

test('concurrent resolutions of separate reports leave review visibility consistent with the last decision', async () => {
  const owner = `concurrent-review-owner-${run}`;
  const row = await addReview(owner, products[2]!);
  const hideReport = await reportMemberReview(row.id, `concurrent-reporter-hide-${run}`, '');
  const restoreReport = await reportMemberReview(row.id, `concurrent-reporter-restore-${run}`, '');
  reportIds.push(hideReport.id, restoreReport.id);

  const hideModerator = `concurrent-moderator-hide-${run}`;
  const restoreModerator = `concurrent-moderator-restore-${run}`;
  const hideNote = 'Concurrent decision: hide.';
  const restoreNote = 'Concurrent decision: restore.';
  const resolutions = await Promise.all([
    resolveMemberReviewReport(hideReport.id, hideModerator, { action: 'hide', note: hideNote }),
    resolveMemberReviewReport(restoreReport.id, restoreModerator, { action: 'restore', note: restoreNote }),
  ]);
  assert.deepEqual(resolutions, [
    { id: hideReport.id, status: 'resolved' },
    { id: restoreReport.id, status: 'resolved' },
  ]);

  const resolvedReports = await db.select({
    id: reports.id,
    status: reports.status,
    reviewerId: reports.reviewerId,
    resolutionNote: reports.resolutionNote,
    resolvedAt: reports.resolvedAt,
  }).from(reports).where(inArray(reports.id, [hideReport.id, restoreReport.id]));
  assert.equal(resolvedReports.length, 2);
  const hideResolution = resolvedReports.find(report => report.id === hideReport.id);
  const restoreResolution = resolvedReports.find(report => report.id === restoreReport.id);
  assert.equal(hideResolution?.status, 'resolved');
  assert.equal(hideResolution?.reviewerId, hideModerator);
  assert.equal(hideResolution?.resolutionNote, hideNote);
  assert(hideResolution?.resolvedAt);
  assert.equal(restoreResolution?.status, 'resolved');
  assert.equal(restoreResolution?.reviewerId, restoreModerator);
  assert.equal(restoreResolution?.resolutionNote, restoreNote);
  assert(restoreResolution?.resolvedAt);

  const [finalReview] = await db.select({
    status: reviews.status,
    moderationNote: reviews.moderationNote,
    moderatedBy: reviews.moderatedBy,
  }).from(reviews).where(eq(reviews.id, row.id)).limit(1);
  assert(finalReview);
  const lastDecisionStatus = finalReview.moderatedBy === hideModerator
    ? 'hidden'
    : finalReview.moderatedBy === restoreModerator
      ? 'visible'
      : undefined;
  assert(lastDecisionStatus, 'The final review must identify one of the concurrent moderators.');
  assert.equal(finalReview.status, lastDecisionStatus);
  assert.equal(finalReview.moderationNote, lastDecisionStatus === 'hidden'
    ? 'This review is hidden from the community while it is under review.'
    : '');
  assert.equal((await listMemberReviews()).some(review => review.id === row.id), lastDecisionStatus === 'visible');
});

test('spam report limits apply per reporter across different reviews', async () => {
  const reviewer = `limited-reporter-${run}`;
  const rows = await Promise.all(products.slice(3, 14).map((productId, index) =>
    addReview(`limit-owner-${run}-${index}`, productId)));
  for (const row of rows.slice(0, 10)) {
    const receipt = await reportMemberReview(row.id, reviewer, '');
    reportIds.push(receipt.id);
  }
  await assert.rejects(reportMemberReview(rows[10]!.id, reviewer, ''), { status: 429 });
});

test('deleted reports retain evidence and require an explicit resolution note', async () => {
  const row = await addReview(`deleted-owner-${run}`, products[14]!);
  const receipt = await reportMemberReview(row.id, `deleted-reporter-${run}`, '');
  reportIds.push(receipt.id);
  // The review row itself can be removed without deleting private report evidence.
  await db.delete(reviews).where(eq(reviews.id, row.id));
  await assert.rejects(resolveMemberReviewReport(receipt.id, `moderator-${run}`, { action: 'hide', note: 'No longer possible.' }), { status: 409 });
  await resolveMemberReviewReport(receipt.id, `moderator-${run}`, { action: 'dismiss', note: 'Review was deleted by its author.' });
  const resolved = (await listMemberReviewReports('dismissed')).find(report => report.id === receipt.id);
  assert.equal(resolved?.reviewStatus, 'deleted');
  assert.equal(resolved?.text, row.text);
});
