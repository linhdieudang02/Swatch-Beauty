import { Router, type IRouter, type Response } from 'express';
import { getAuth } from '@clerk/express';
import {
  ListApprovedPurchaseLinksParams, ListApprovedPurchaseLinksResponse,
  SuggestPurchaseLinkParams, SuggestPurchaseLinkBody, SuggestPurchaseLinkResponse,
  ListPurchaseLinkReviewsQueryParams, ListPurchaseLinkReviewsResponse,
  ResolvePurchaseLinkReviewParams, ResolvePurchaseLinkReviewBody, ResolvePurchaseLinkReviewResponse,
} from '@workspace/api-zod';
import { approvedPurchaseLinks, purchaseLinkReviews, resolvePurchaseLink, suggestPurchaseLink } from '../lib/purchase-links';
import { ReportError } from '../lib/product-reports';
import { requireCatalogReviewer } from './product-reports';

const router: IRouter = Router();
router.use(['/products/:id/purchase-links', '/products/:id/purchase-link-suggestions', '/purchase-link-reviews'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
function knownError(error: unknown, res: Response) {
  if (!(error instanceof ReportError)) return false;
  if (error.status === 429) res.setHeader('Retry-After', '3600');
  res.status(error.status).json({ error: error.message });
  return true;
}
router.get('/products/:id/purchase-links', async (req, res): Promise<void> => {
  const params = ListApprovedPurchaseLinksParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: 'Choose a valid product.' }); return; }
  try { res.json(ListApprovedPurchaseLinksResponse.parse(await approvedPurchaseLinks(params.data.id))); }
  catch (error) {
    if (knownError(error, res)) return;
    req.log.error('Approved purchase links unavailable');
    res.status(503).json({ error: 'Community purchase links are temporarily unavailable.' });
  }
});
router.post('/products/:id/purchase-link-suggestions', async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) { res.status(401).json({ error: 'Sign in to suggest a purchase link.' }); return; }
  const params = SuggestPurchaseLinkParams.safeParse(req.params);
  const body = SuggestPurchaseLinkBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Add a retailer name and a public HTTPS product URL; keep the note within 500 characters.' }); return; }
  try { res.status(201).json(SuggestPurchaseLinkResponse.parse(await suggestPurchaseLink(params.data.id, userId, body.data))); }
  catch (error) {
    if (knownError(error, res)) return;
    req.log.error('Purchase link suggestion could not be saved');
    res.status(503).json({ error: 'Your suggestion could not be saved. Please retry.' });
  }
});
router.use('/purchase-link-reviews', requireCatalogReviewer);
router.get('/purchase-link-reviews', async (req, res): Promise<void> => {
  const query = ListPurchaseLinkReviewsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose pending, approved, or rejected.' }); return; }
  try { res.json(ListPurchaseLinkReviewsResponse.parse(await purchaseLinkReviews(query.data.status))); }
  catch (error) {
    if (knownError(error, res)) return;
    req.log.error('Purchase link review queue unavailable');
    res.status(503).json({ error: 'The purchase link review queue could not be loaded.' });
  }
});
router.post('/purchase-link-reviews/:id/resolve', async (req, res): Promise<void> => {
  const params = ResolvePurchaseLinkReviewParams.safeParse(req.params);
  const body = ResolvePurchaseLinkReviewBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Choose approve or reject and add a short review note.' }); return; }
  try { res.json(ResolvePurchaseLinkReviewResponse.parse(await resolvePurchaseLink(params.data.id, getAuth(req).userId!, body.data))); }
  catch (error) {
    if (knownError(error, res)) return;
    req.log.error('Purchase link decision could not be saved');
    res.status(503).json({ error: 'The decision could not be saved. Please retry.' });
  }
});
export default router;
