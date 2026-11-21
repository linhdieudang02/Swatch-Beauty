import { Router, type IRouter, type Response } from 'express';
import { clerkClient } from '@clerk/express';
import { getAuth } from '../middlewares/clerk-auth';
import {
  DeleteMyReviewParams, DeleteMyReviewResponse, ImportMyReviewsResponse, type MemberReviewInput,
  ListReviewsResponse, ListReviewReportsQueryParams, ListReviewReportsResponse, ReportReviewBody,
  ReportReviewParams, ReportReviewResponse, ResolveReviewReportBody, ResolveReviewReportParams,
  ResolveReviewReportResponse, SaveReviewBody, SaveReviewResponse,
} from '@workspace/api-zod';
import {
  deleteMemberReview, importMemberReviews, listMemberReviewReports, listMemberReviews, SafeImportMyReviewsBody,
  reportMemberReview, resolveMemberReviewReport, ReviewError, saveMemberReview,
} from '../lib/review-moderation';
import { requireCatalogReviewer } from './product-reports';

const router: IRouter = Router();
router.use(['/reviews', '/review-reports'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

async function clerkAuthor(id: string) {
  const user = await clerkClient.users.getUser(id);
  return {
    id,
    name: [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.username || 'Swatch member',
    avatar: user.imageUrl || '',
  };
}

function sendReviewError(res: Response, error: unknown) {
  if (error instanceof ReviewError) {
    if (error.status === 429) res.setHeader('Retry-After', '3600');
    res.status(error.status).json({ error: error.message });
    return;
  }
  res.status(503).json({ error: 'The review service is temporarily unavailable. Please retry.' });
}

router.get('/reviews', async (req, res): Promise<void> => {
  try {
    res.json(ListReviewsResponse.parse(await listMemberReviews(getAuth(req).userId ?? undefined)));
  } catch (error) {
    req.log.error({ err: error }, 'Shared reviews could not be loaded');
    res.status(503).json({ error: 'Reviews are temporarily unavailable.' });
  }
});

router.post('/reviews', async (req, res): Promise<void> => {
  const authorId = getAuth(req).userId;
  if (!authorId) { res.status(401).json({ error: 'Sign in to save a review.' }); return; }
  const body = SaveReviewBody.strict().safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: 'Check the rating and review text.' }); return; }
  try {
    const author = await clerkAuthor(authorId);
    res.json(SaveReviewResponse.parse(await saveMemberReview(author, body.data)));
  } catch (error) {
    req.log.error({ err: error }, 'Member review could not be saved');
    sendReviewError(res, error);
  }
});

router.post('/reviews/import', async (req, res): Promise<void> => {
  const authorId = getAuth(req).userId;
  if (!authorId) { res.status(401).json({ error: 'Sign in to import your reviews.' }); return; }
  const body = SafeImportMyReviewsBody.safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: 'Only valid review content can be imported.' }); return; }
  try {
    const author = await clerkAuthor(authorId);
    res.json(ImportMyReviewsResponse.parse(await importMemberReviews(author, body.data.reviews as MemberReviewInput[])));
  } catch (error) {
    req.log.error({ err: error }, 'Member reviews could not be imported');
    sendReviewError(res, error);
  }
});

router.delete('/reviews/:productId', async (req, res): Promise<void> => {
  const authorId = getAuth(req).userId;
  if (!authorId) { res.status(401).json({ error: 'Sign in to delete your review.' }); return; }
  const params = DeleteMyReviewParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid product.' }); return; }
  try { res.json(DeleteMyReviewResponse.parse(await deleteMemberReview(authorId, params.data.productId))); }
  catch (error) {
    req.log.error({ err: error }, 'Member review could not be deleted');
    sendReviewError(res, error);
  }
});

router.post('/reviews/:id/reports', async (req, res): Promise<void> => {
  const reporterId = getAuth(req).userId;
  if (!reporterId) { res.status(401).json({ error: 'Sign in to report a review.' }); return; }
  const params = ReportReviewParams.safeParse(req.params);
  const body = ReportReviewBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Check the report details.' }); return; }
  try {
    res.status(201).json(ReportReviewResponse.parse(await reportMemberReview(params.data.id, reporterId, body.data.details)));
  } catch (error) {
    req.log.error({ err: error }, 'Member review report could not be saved');
    sendReviewError(res, error);
  }
});

// This reuses the existing server-managed reviewer permissions; browser roles are never trusted.
router.use('/review-reports', requireCatalogReviewer);
router.get('/review-reports', async (req, res): Promise<void> => {
  const query = ListReviewReportsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid report status.' }); return; }
  try { res.json(ListReviewReportsResponse.parse(await listMemberReviewReports(query.data.status))); }
  catch (error) {
    req.log.error({ err: error }, 'Review report queue could not be loaded');
    res.status(503).json({ error: 'The review report queue is temporarily unavailable.' });
  }
});

router.post('/review-reports/:id/resolve', async (req, res): Promise<void> => {
  const params = ResolveReviewReportParams.safeParse(req.params);
  const body = ResolveReviewReportBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Check the action and add a resolution note.' }); return; }
  try {
    res.json(ResolveReviewReportResponse.parse(await resolveMemberReviewReport(params.data.id, getAuth(req).userId!, body.data)));
  } catch (error) {
    req.log.error({ err: error }, 'Review report could not be resolved');
    sendReviewError(res, error);
  }
});

export default router;
