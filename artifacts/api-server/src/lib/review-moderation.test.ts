import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, reviewReportsTable as reports, reviewsTable as reviews } from '@workspace/db';
import { builtinIdentities } from './builtin-identities';
import {
  deleteMemberReview, importMemberReviews, listMemberReviewReports, listMemberReviews, reportMemberReview,
  resolveMemberReviewReport, ReviewError, SafeImportMyReviewsBody, saveMemberReview,
} from './review-moderation';

const run = randomUUID();
const reviewIds: string[] = [];
const reportIds: string[] = [];
const products = builtinIdentities.map(product => product.id);
const author = (id: string) => ({ id, name: 'Test member', avatar: '' });
const reviewInput = (productId: string, text = 'A temporary review for moderation verification.') => ({
  productId, rating: 4.5, shade: 'Rose', tags: ['Long Lasting'], text,
});
async function addReview(owner: string, productId: string, text?: string) {
  const review = await saveMemberReview(author(owner), reviewInput(productId, text));
  reviewIds.push(review.id);
  return review;
}

after(async () => {
  if (reportIds.length) await db.delete(reports).where(inArray(reports.id, reportIds));
  if (reviewIds.length) await db.delete(reviews).where(inArray(reviews.id, reviewIds));
  await pool.end();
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
