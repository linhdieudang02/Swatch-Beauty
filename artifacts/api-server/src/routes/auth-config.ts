import { Router, type IRouter } from 'express';
import { GetAuthConfigResponse } from '@workspace/api-zod';
import { authMigrationReady } from '../middlewares/auth';
import { testEmailMode } from '../lib/auth-email';

const router: IRouter = Router();
router.get('/auth-config', async (req, res): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    res.json(GetAuthConfigResponse.parse({ ready: await authMigrationReady(), testEmailMode }));
  } catch {
    req.log.error('Account setup status could not be read');
    res.status(503).json({ error: 'Account service is temporarily unavailable.' });
  }
});
export default router;
