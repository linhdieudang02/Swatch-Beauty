import { Router, type IRouter } from 'express';
import { getAuth } from '../middlewares/clerk-auth';
import { PreviewProductLinkBody, PreviewProductLinkResponse } from '@workspace/api-zod';
import { ProductLinkError } from '../lib/product-link-fetch';
import { extractProductMetadata } from '../lib/product-link-parser';
import { fetchProductSource, validateProductSource } from '../lib/product-source';
import { rememberListingSource } from '../lib/product-listing';

const router: IRouter = Router();
const attempts = new Map<string, { count: number; until: number }>();
const cache = new Map<string, { value: ReturnType<typeof extractProductMetadata>; until: number }>();
let active = 0;

router.post('/products/preview', async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) { res.status(401).json({ error: 'Log in to import a product.' }); return; }
  const parsed = PreviewProductLinkBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Enter a valid product URL up to 2,048 characters.' }); return; }
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
  const rate = attempts.get(userId) ?? { count: 0, until: now + 60_000 };
  if (++rate.count > 8 || active >= 4) { res.setHeader('Retry-After', '60'); res.status(429).json({ error: 'Too many import attempts. Wait a minute and try again.' }); return; }
  attempts.set(userId, rate);
  let validated: ReturnType<typeof validateProductSource>;
  try { validated = validateProductSource(parsed.data.url); }
  catch (error) { res.status(400).json({ error: (error as Error).message }); return; }
  const saved = cache.get(validated.url.href);
  if (saved && saved.until > now) { res.json(PreviewProductLinkResponse.parse(saved.value)); return; }
  active++;
  try {
    const document = await fetchProductSource(validated.url.href);
    rememberListingSource(document);
    const value = PreviewProductLinkResponse.parse(extractProductMetadata(document));
    // Blocked responses are not cached; a transient restriction should be retryable.
    if (value.status !== 'blocked') {
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      cache.set(validated.url.href, { value, until: now + 30 * 60_000 });
    }
    res.json(value);
  } catch (error) {
    if (error instanceof ProductLinkError) { res.status(400).json({ error: error.message }); return; }
    req.log.warn({ retailer: validated.retailer }, 'Could not read retailer product metadata');
    res.status(502).json({ error: 'The retailer could not be read right now. You can still enter the product details manually, or try again later.' });
  } finally { active--; }
});

export default router;
