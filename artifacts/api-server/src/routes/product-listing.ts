import { Router, type IRouter } from 'express';
import { ListProductListingDetailsResponse } from '@workspace/api-zod';
import { listProductListings } from '../lib/product-listing';
const router: IRouter = Router();
router.get('/products/listing-details', async (req, res): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  try { res.json(ListProductListingDetailsResponse.parse(await listProductListings())); }
  catch { req.log.error('Product listing tags could not be read'); res.status(503).json({ error: 'Source-backed product details are temporarily unavailable.' }); }
});
export default router;
