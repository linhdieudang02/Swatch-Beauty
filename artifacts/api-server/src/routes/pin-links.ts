import { Router, type IRouter } from 'express';
import { getAuth } from '../middlewares/clerk-auth';
import { PreviewPinLinkBody, PreviewPinLinkResponse } from '@workspace/api-zod';
import { fetchRetailerDocument, ProductLinkError } from '../lib/product-link-fetch';
import { extractPinMetadata, validatePinUrl } from '../lib/pin-link-preview';

const router: IRouter = Router();
const attempts = new Map<string, { count: number; until: number }>();
let active = 0;

router.post('/pins/preview', async (req, res): Promise<void> => {
  const userId = getAuth(req).userId;
  if (!userId) { res.status(401).json({ error: 'Log in to import a pin.' }); return; }
  const input = PreviewPinLinkBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: 'Paste an HTTPS link up to 2,048 characters.' }); return; }
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until < now) attempts.delete(key);
  const rate = attempts.get(userId) ?? { count: 0, until: now + 60_000 };
  attempts.set(userId, rate);
  if (++rate.count > 8 || active >= 4) { res.setHeader('Retry-After', '60'); res.status(429).json({ error: 'Wait a minute before importing another preview. Your draft is kept.' }); return; }
  let source: ReturnType<typeof validatePinUrl>;
  try { source = validatePinUrl(input.data.url); }
  catch (error) { res.status(400).json({ error: (error as Error).message }); return; }
  active++;
  try {
    const document = await fetchRetailerDocument(input.data.url, validatePinUrl);
    res.setHeader('Cache-Control', 'no-store');
    // A login/challenge redirect must never replace the user's actual pin URL.
    res.json(PreviewPinLinkResponse.parse({ ...extractPinMetadata(document), url: source.url.href, siteName: source.retailer }));
  } catch (error) {
    if (error instanceof ProductLinkError) { res.status(400).json({ error: error.message }); return; }
    req.log.warn('Could not read public pin metadata');
    res.status(502).json({ error: 'This page could not be read right now. Retry, or keep the link and enter your own details.' });
  } finally { active--; }
});

export default router;
