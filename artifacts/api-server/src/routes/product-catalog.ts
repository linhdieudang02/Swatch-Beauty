import { Router, type IRouter } from 'express';
import { getAuth } from '../middlewares/clerk-auth';
import { BulkRegisterCatalogProductsBody, BulkRegisterCatalogProductsResponse, FindCatalogMatchesBody, FindCatalogMatchesResponse, RegisterCatalogProductBody, RegisterCatalogProductResponse } from '@workspace/api-zod';
import { CatalogConflict, catalogMatches, listCatalog, publicUrl, registerProduct, registerProductsBulk } from '../lib/product-catalog';
import { AppError, verifiedAppAccess } from '../lib/app-access';
import { enrichProductListing } from '../lib/product-listing';

const router: IRouter = Router();
const attempts = new Map<string, { count: number; until: number }>();
const bulkAttempts = new Map<string, { count: number; until: number }>();
router.use(['/products/catalog', '/products/matches'], (req, res, next) => {
  if (req.method === 'GET') { next(); return; }
  const id = getAuth(req).userId;
  if (!id) { res.status(401).json({ error: 'Sign in to add or match products.' }); return; }
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
  const rate = attempts.get(id) ?? { count: 0, until: now + 60_000 };
  attempts.set(id, rate);
  if (++rate.count > 90) { res.setHeader('Retry-After', '60'); res.status(429).json({ error: 'Please wait a minute before trying more products.' }); return; }
  next();
});
router.get('/products/catalog', async (req, res): Promise<void> => {
  try { res.setHeader('Cache-Control', 'no-store'); res.json(await listCatalog()); }
  catch { req.log.error('Shared product catalog could not be read'); res.status(503).json({ error: 'The shared catalog is temporarily unavailable.' }); }
});
router.post('/products/matches', async (req, res): Promise<void> => {
  const parsed = FindCatalogMatchesBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter a product link or name to check.' }); return; }
  const p = parsed.data;
  let url: string | undefined;
  try { url = p.url ? publicUrl(p.url) : undefined; }
  catch { res.status(400).json({ error: 'Use a public HTTPS product link without credentials.' }); return; }
  if (!url && (!p.name?.trim() || !p.brand?.trim())) { res.status(400).json({ error: 'Provide a product link or a brand and product name.' }); return; }
  try {
    res.json(FindCatalogMatchesResponse.parse(await catalogMatches({ name: p.name ?? '', brand: p.brand ?? '', domain: p.domain, sourceUrl: url })));
  } catch {
    res.status(503).json({ error: 'Could not check the shared catalog. Your draft is still here; retry before saving.' });
  }
});
router.post('/products/catalog', async (req, res): Promise<void> => {
  const parsed = RegisterCatalogProductBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Check the product fields before saving.' }); return; }
  try {
    const p = parsed.data.product;
    if (p.sourceUrl) publicUrl(p.sourceUrl);
    for (const url of parsed.data.sourceUrls ?? []) publicUrl(url);
    for (const r of p.retailers ?? []) publicUrl(r.url);
    if (p.img !== '/img/product-placeholder.svg') publicUrl(p.img);
  } catch { res.status(400).json({ error: 'Use public HTTPS links and images without credentials.' }); return; }
  try {
    const saved = await registerProduct(parsed.data);
    if (!saved.duplicate && saved.product) {
      // Network work happens after the short identity transaction. A source
      // failure is recorded without turning a saved product into a failed save.
      try { await enrichProductListing(saved.product); }
      catch { req.log.error('Saved product listing tags could not be recorded'); }
    }
    res.json(RegisterCatalogProductResponse.parse(saved));
  }
  catch (error) {
    if (error instanceof CatalogConflict) { res.status(409).json({ error: error.message, candidates: error.candidates }); return; }
    req.log.error('Product could not be registered in the shared catalog');
    res.status(503).json({ error: 'The shared catalog could not save this product. Your draft is still here; retry.' });
  }
});
router.post('/products/catalog/bulk', async (req, res): Promise<void> => {
  let canReview = false;
  try {
    canReview = (await verifiedAppAccess(req)).access.canReview;
  } catch (error) {
    if (error instanceof AppError) { res.status(error.status).json({ error: error.message }); return; }
    req.log.error('Bulk catalog import permission could not be checked');
    res.status(503).json({ error: 'Could not verify catalog reviewer access. Please retry.' });
    return;
  }
  if (!canReview) { res.status(403).json({ error: 'Only authorized catalog reviewers can bulk import products.' }); return; }
  const now = Date.now();
  for (const [id, value] of bulkAttempts) if (value.until <= now) bulkAttempts.delete(id);
  const userId = getAuth(req).userId!;
  const rate = bulkAttempts.get(userId) ?? { count: 0, until: now + 60_000 };
  bulkAttempts.set(userId, rate);
  if (++rate.count > 5) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((rate.until - now) / 1000))));
    res.status(429).json({ error: 'Limit bulk imports to five requests per minute.' });
    return;
  }

  const parsed = BulkRegisterCatalogProductsBody.strict().safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide 1 to 100 valid catalog products. No products were imported.' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  const result = await registerProductsBulk(parsed.data.products);
  res.json(BulkRegisterCatalogProductsResponse.parse(result));
});
export default router;
