import { Router, type IRouter, type RequestHandler } from 'express';
import { getAuth } from '../middlewares/clerk-auth';
import { db, productMetadataOverridesTable } from '@workspace/db';
import {
  GetProductReviewAccessResponse, ListProductMetadataOverridesResponse,
  ListProductReportsQueryParams, ListProductReportsResponse,
  ReportProductBody, ReportProductParams, ReportProductResponse,
  ResolveProductReportBody, ResolveProductReportParams, ResolveProductReportResponse,
} from '@workspace/api-zod';
import { listReports, ReportError, resolveReport, submitReport } from '../lib/product-reports';
import { verifiedAppAccess } from '../lib/app-access';

const router: IRouter = Router();
router.use(['/product-reports', '/products/metadata-overrides', '/products/:id/reports'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
router.get('/products/metadata-overrides', async (req, res): Promise<void> => {
  try {
    const rows = await db.select().from(productMetadataOverridesTable);
    res.json(ListProductMetadataOverridesResponse.parse(rows.map(r => ({ id: r.id, metadata: r.metadata, excludedMatchingLinks: r.excludedLinks }))));
  } catch { req.log.error('Product corrections unavailable'); res.status(503).json({ error: 'Product corrections are temporarily unavailable.' }); }
});
router.post('/products/:id/reports', async (req, res): Promise<void> => {
  const reporterId = getAuth(req).userId;
  if (!reporterId) { res.status(401).json({ error: 'Sign in to report a product.' }); return; }
  const params = ReportProductParams.safeParse(req.params);
  const body = ReportProductBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Choose a reason and describe the problem in 2,000 characters or fewer.' }); return; }
  try { res.status(201).json(ReportProductResponse.parse(await submitReport(params.data.id, reporterId, body.data))); }
  catch (error) {
    if (error instanceof ReportError) {
      if (error.status === 429) res.setHeader('Retry-After', '3600');
      res.status(error.status).json({ error: error.message }); return;
    }
    req.log.error('Product report could not be saved');
    res.status(503).json({ error: 'Your report could not be saved. Please retry.' });
  }
});
export const requireCatalogReviewer: RequestHandler = async (req, res, next): Promise<void> => {
  const id = getAuth(req).userId;
  if (!id) { res.status(401).json({ error: 'Sign in to review reports.' }); return; }
  try {
    // Server-side permission lookup: never trust request bodies,
    // profile fields, browser role claims, or a default "first user" admin.
    const { access } = await verifiedAppAccess(req);
    const canReview = access.canReview;
    if (req.path === '/access' && req.method === 'GET') {
      res.json(GetProductReviewAccessResponse.parse({ canReview })); return;
    }
    if (!canReview) { res.status(403).json({ error: 'Only explicitly authorized catalog reviewers can access this queue.' }); return; }
    next();
  } catch { req.log.error('Reviewer permission could not be checked'); res.status(503).json({ error: 'Could not verify reviewer access. Please retry.' }); }
};
router.use('/product-reports', requireCatalogReviewer);
router.get('/product-reports', async (req, res): Promise<void> => {
  const query = ListProductReportsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid report status.' }); return; }
  try { res.json(ListProductReportsResponse.parse(await listReports(query.data.status))); }
  catch { req.log.error('Product report queue unavailable'); res.status(503).json({ error: 'Could not load reports. Please retry.' }); }
});
router.post('/product-reports/:id/resolve', async (req, res): Promise<void> => {
  const params = ResolveProductReportParams.safeParse(req.params);
  const body = ResolveProductReportBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Check the correction and add a resolution note.' }); return; }
  // Strict nested allowlist prevents IDs, counters and personal data being edited.
  const allowed = new Set(['name', 'brand', 'img', 'sourceUrl', 'retailers']);
  if (req.body.metadata && Object.keys(req.body.metadata).some(k => !allowed.has(k))) {
    res.status(400).json({ error: 'Only shared name, brand, image and product links can be corrected.' }); return;
  }
  try { res.json(ResolveProductReportResponse.parse(await resolveReport(params.data.id, getAuth(req).userId!, body.data))); }
  catch (error) {
    if (error instanceof ReportError) { res.status(error.status).json({ error: error.message }); return; }
    req.log.error('Product report resolution could not be saved');
    res.status(503).json({ error: 'The resolution was not saved. Please retry.' });
  }
});
export default router;
