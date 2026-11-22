import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, or, sql } from 'drizzle-orm';
import {
  db, catalogProductsTable as products, reviewReportsTable as reports, reviewsTable as reviews,
} from '@workspace/db';
import type { MemberReviewInput, MemberReviewReportResolution } from '@workspace/api-zod';
import { ImportMyReviewsBody, SaveReviewBody } from '@workspace/api-zod';
import { builtinIdentities } from './builtin-identities';
import { canReadEntry, entryAudience } from './entry-privacy';

type Reader = Pick<typeof db, 'select'>;

export class ReviewError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export const SafeImportMyReviewsBody = ImportMyReviewsBody.extend({
  reviews: SaveReviewBody.strict().array().max(500),
}).strict();

export type ReviewAuthor = { id: string; name: string; avatar: string };
export type ReviewEvidence = {
  authorId: string; authorName: string; authorAvatar: string; productId: string; rating: number;
  shade: string; tags: string[]; text: string; createdAt: string;
};

async function hasSharedProduct(productId: string, reader: Reader = db) {
  if (builtinIdentities.some(product => product.id === productId)) return true;
  const [product] = await reader.select({ id: products.id }).from(products).where(eq(products.id, productId)).limit(1);
  return !!product;
}

function cleanInput(input: MemberReviewInput) {
  const shade = input.shade?.trim() ?? '';
  const tags = [...new Set(input.tags.map(tag => tag.trim()).filter(Boolean))];
  const text = input.text.trim();
  if (shade.length > 100 || tags.some(tag => tag.length > 100) || text.length > 2000)
    throw new ReviewError(400, 'Review content is too long.');
  return { productId: input.productId, rating: input.rating, shade, tags, text };
}

function toResponse(row: typeof reviews.$inferSelect, viewerId?: string) {
  const isAuthor = viewerId === row.authorId;
  return {
    id: row.id,
    authorId: row.authorId,
    authorName: row.authorName,
    authorAvatar: row.authorAvatar,
    productId: row.productId,
    rating: row.rating,
    shade: row.shade,
    tags: row.tags,
    text: row.text,
    visibility: row.visibility,
    moderationStatus: isAuthor ? row.status : 'visible',
    ...(isAuthor && row.status === 'hidden' ? { moderationNote: row.moderationNote } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listMemberReviews(viewerId?: string) {
  const visibility = viewerId
    ? or(eq(reviews.status, 'visible'), eq(reviews.authorId, viewerId))
    : eq(reviews.status, 'visible');
  const rows = await db.select().from(reviews).where(visibility).orderBy(desc(reviews.createdAt)).limit(1000);
  const audience = await entryAudience(viewerId);
  return rows.filter(row => canReadEntry(row.authorId, row.visibility, audience)).map(row => toResponse(row, viewerId));
}

const adminResponse = (row: typeof reviews.$inferSelect) => ({
  ...toResponse(row, row.authorId), updatedAt: row.updatedAt.toISOString(),
});

export async function listAdminReviews(offset: number) {
  const rows = await db.select().from(reviews).orderBy(desc(reviews.createdAt), desc(reviews.id)).limit(50).offset(offset);
  return rows.map(adminResponse);
}

export async function moderateAdminReview(id: string, actorId: string, input: {
  status: 'visible' | 'hidden'; note: string; updatedAt: string;
}) {
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const [current] = await tx.select().from(reviews).where(eq(reviews.id, id)).limit(1).for('update');
    if (!current) throw new ReviewError(404, 'Review not found.');
    if (current.updatedAt.toISOString() !== input.updatedAt) throw new ReviewError(409, 'This review changed. Reload before moderating.');
    const note = input.note.trim();
    if (!note) throw new ReviewError(400, 'Add a moderation reason.');
    const now = new Date();
    const [row] = await tx.update(reviews).set({
      status: input.status, moderationNote: input.status === 'hidden' ? note : '',
      moderatedBy: actorId, moderatedAt: now, updatedAt: now,
    }).where(eq(reviews.id, id)).returning();
    // Store an immutable moderation event using the existing report ledger.
    await tx.insert(reports).values({
      id: randomUUID(), reviewId: id, reporterId: actorId,
      details: 'Direct admin moderation', evidence: { ...toResponse(current, current.authorId) },
      status: 'resolved', resolvedAt: now, reviewerId: actorId,
      resolutionNote: `${input.status}: ${note}`,
    });
    return adminResponse(row!);
  });
}

export async function saveMemberReview(author: ReviewAuthor, input: MemberReviewInput) {
  const clean = cleanInput(input);
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${author.id}), hashtext(${clean.productId}))`);
    if (!await hasSharedProduct(clean.productId, tx)) throw new ReviewError(404, 'Shared product not found.');
    const now = new Date();
    await tx.insert(reviews).values({
      id: randomUUID(),
      authorId: author.id,
      authorName: author.name,
      authorAvatar: author.avatar,
      productId: clean.productId,
      rating: clean.rating,
      shade: clean.shade,
      tags: clean.tags,
      text: clean.text,
      visibility: input.visibility ?? 'private',
      createdAt: now,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: [reviews.authorId, reviews.productId],
      set: {
        authorName: author.name,
        authorAvatar: author.avatar,
        rating: clean.rating,
        shade: clean.shade,
        tags: clean.tags,
        text: clean.text,
        visibility: input.visibility ?? sql`${reviews.visibility}`,
        createdAt: now,
        updatedAt: now,
      },
    });
    const [row] = await tx.select().from(reviews).where(and(
      eq(reviews.authorId, author.id), eq(reviews.productId, clean.productId),
    )).limit(1);
    if (!row) throw new Error('Saved review could not be reloaded.');
    return toResponse(row, author.id);
  });
}

export async function importMemberReviews(author: ReviewAuthor, inputs: MemberReviewInput[]) {
  const clean = inputs.map(cleanInput);
  const productIds = clean.map(review => review.productId);
  if (new Set(productIds).size !== productIds.length)
    throw new ReviewError(400, 'Import one review per product.');
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${author.id}))`);
    for (const productId of productIds) {
      if (!await hasSharedProduct(productId, tx)) throw new ReviewError(404, 'A review references a product that is not in the shared catalog.');
    }
    if (!clean.length) return { imported: 0 };
    const now = new Date();
    const rows = clean.map((review, index) => ({
      id: randomUUID(),
      authorId: author.id,
      authorName: author.name,
      authorAvatar: author.avatar,
      productId: review.productId,
      rating: review.rating,
      shade: review.shade,
      tags: review.tags,
      text: review.text,
      visibility: inputs[index]?.visibility ?? 'private',
      createdAt: now,
      updatedAt: now,
    }));
    const inserted = await tx.insert(reviews).values(rows)
      .onConflictDoNothing({ target: [reviews.authorId, reviews.productId] })
      .returning({ id: reviews.id });
    return { imported: inserted.length };
  });
}

export async function deleteMemberReview(authorId: string, productId: string) {
  const deleted = await db.delete(reviews).where(and(
    eq(reviews.authorId, authorId), eq(reviews.productId, productId),
  )).returning({ id: reviews.id });
  return { deleted: deleted.length > 0 };
}

export async function reportMemberReview(reviewId: string, reporterId: string, details = '') {
  const cleanedDetails = details.trim();
  if (cleanedDetails.length > 1000) throw new ReviewError(400, 'Report details are too long.');
  const audience = await entryAudience(reporterId);
  return db.transaction(async tx => {
    // The account lock makes hourly abuse limits durable across server instances.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${reporterId}))`);
    const [review] = await tx.select().from(reviews).where(and(
      eq(reviews.id, reviewId), eq(reviews.status, 'visible'),
    )).limit(1);
    if (!review) throw new ReviewError(404, 'Visible member review not found.');
    if (!canReadEntry(review.authorId, review.visibility, audience)) throw new ReviewError(404, 'Visible member review not found.');
    if (review.authorId === reporterId) throw new ReviewError(400, 'You cannot report your own review.');
    const recent = await tx.select({ id: reports.id }).from(reports).where(and(
      eq(reports.reporterId, reporterId), gte(reports.createdAt, new Date(Date.now() - 3_600_000)),
    )).limit(10);
    if (recent.length >= 10) throw new ReviewError(429, 'You have sent several reports. Please try again in an hour.');
    const duplicate = await tx.select({ id: reports.id }).from(reports).where(and(
      eq(reports.reviewId, reviewId), eq(reports.reporterId, reporterId), eq(reports.status, 'open'),
    )).limit(1);
    if (duplicate.length) throw new ReviewError(409, 'You have already reported this review.');
    const evidence: ReviewEvidence = {
      authorId: review.authorId,
      authorName: review.authorName,
      authorAvatar: review.authorAvatar,
      productId: review.productId,
      rating: review.rating,
      shade: review.shade,
      tags: review.tags,
      text: review.text,
      createdAt: review.createdAt.toISOString(),
    };
    const id = randomUUID();
    await tx.insert(reports).values({ id, reviewId, reporterId, details: cleanedDetails, evidence });
    return { id, status: 'open' as const };
  });
}

export async function listMemberReviewReports(status: string) {
  const rows = await db.select().from(reports).where(eq(reports.status, status))
    .orderBy(desc(reports.createdAt)).limit(100);
  return Promise.all(rows.map(async report => {
    const evidence = report.evidence as unknown as ReviewEvidence;
    const [review] = await db.select({ status: reviews.status }).from(reviews).where(eq(reviews.id, report.reviewId)).limit(1);
    return {
      id: report.id,
      status: report.status,
      reviewId: report.reviewId,
      ...evidence,
      reviewCreatedAt: evidence.createdAt,
      reviewStatus: review?.status ?? 'deleted',
      createdAt: report.createdAt.toISOString(),
      ...(report.resolvedAt ? { resolvedAt: report.resolvedAt.toISOString() } : {}),
      details: report.details,
      resolutionNote: report.resolutionNote,
    };
  }));
}

export async function resolveMemberReviewReport(id: string, reviewerId: string, input: MemberReviewReportResolution) {
  const note = input.note.trim();
  if (!note) throw new ReviewError(400, 'Add a short resolution note.');
  return db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`);
    const [report] = await tx.select().from(reports).where(eq(reports.id, id)).limit(1);
    if (!report) throw new ReviewError(404, 'Report not found.');
    if (report.status !== 'open') throw new ReviewError(409, 'This report was already reviewed. Refresh the queue.');
    if (input.action !== 'dismiss') {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${report.reviewId}))`);
      const [review] = await tx.select().from(reviews).where(eq(reviews.id, report.reviewId)).limit(1);
      if (!review) throw new ReviewError(409, 'This review no longer exists. Dismiss the report with a note.');
      const status = input.action === 'hide' ? 'hidden' : 'visible';
      await tx.update(reviews).set({
        status,
        moderationNote: status === 'hidden' ? 'This review is hidden from the community while it is under review.' : '',
        moderatedBy: reviewerId,
        moderatedAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(reviews.id, report.reviewId));
    }
    const status = input.action === 'dismiss' ? 'dismissed' : 'resolved';
    await tx.update(reports).set({
      status,
      reviewerId,
      resolvedAt: new Date(),
      resolutionNote: note,
    }).where(eq(reports.id, id));
    return { id, status };
  });
}
