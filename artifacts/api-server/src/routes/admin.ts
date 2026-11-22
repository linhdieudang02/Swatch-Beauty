import { Router, type IRouter, type RequestHandler } from 'express';
import { getAuth } from '../middlewares/clerk-auth';
import {
  GetAppAccessResponse, GetAdminOverviewResponse, ListMyFeedbackResponse,
  SubmitFeedbackBody, SubmitFeedbackResponse, ListAdminFeedbackQueryParams, ListAdminFeedbackResponse,
  UpdateAdminFeedbackBody, UpdateAdminFeedbackParams, UpdateAdminFeedbackResponse,
  ListAdminReviewsQueryParams, ListAdminReviewsResponse, ModerateAdminReviewParams,
  ModerateAdminReviewBody, ModerateAdminReviewResponse,
  ListAdminRoleMembersQueryParams, ListAdminRoleMembersResponse,
  UpdateAdminMemberRoleParams, UpdateAdminMemberRoleBody, UpdateAdminMemberRoleResponse,
  ListAdminRoleHistoryQueryParams, ListAdminRoleHistoryResponse,
} from '@workspace/api-zod';
import { changeMemberRole, listRoleHistory, listRoleMembers } from '../lib/role-management';
import { listAdminReviews, moderateAdminReview, ReviewError } from '../lib/review-moderation';
import { verifiedAppAccess, AppError } from '../lib/app-access';
import { adminOverview, listAdminFeedback, listMyFeedback, submitFeedback, updateFeedback } from '../lib/feedback';

const router: IRouter = Router();
router.use(['/app-access', '/admin', '/feedback'], (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
// Keeping errors in one wrapper prevents provider/database failures becoming
// successful empty queues or falsely healthy service status.
const run = (handler: RequestHandler): RequestHandler => async (req, res, next) => {
  try { await handler(req, res, next); }
  catch (error) {
    if (error instanceof AppError || error instanceof ReviewError) {
      if (error.status === 429) res.setHeader('Retry-After', '3600');
      res.status(error.status).json({ error: error.message }); return;
    }
    req.log.error('Admin or feedback service request failed');
    res.status(503).json({ error: 'This service is temporarily unavailable. Your changes were not confirmed; please retry.' });
  }
};
router.get('/app-access', run(async (req, res): Promise<void> => {
  const { access } = await verifiedAppAccess(req);
  res.json(GetAppAccessResponse.parse(access));
}));
router.use('/feedback', (req, res, next) => {
  const userId = getAuth(req).userId;
  if (!userId) { res.status(401).json({ error: 'Sign in to send feedback or view your help requests.' }); return; }
  res.locals.feedbackUserId = userId; next();
});
router.get('/feedback', run(async (_req, res): Promise<void> => {
  res.json(ListMyFeedbackResponse.parse(await listMyFeedback(res.locals.feedbackUserId)));
}));
router.post('/feedback', run(async (req, res): Promise<void> => {
  const body = SubmitFeedbackBody.strict().safeParse(req.body);
  if (!body.success) { res.status(400).json({ error: 'Choose a request type, add a subject and a message, and submit a valid request ID.' }); return; }
  res.status(201).json(SubmitFeedbackResponse.parse(await submitFeedback(res.locals.feedbackUserId, body.data)));
}));
router.use('/admin', run(async (req, res, next): Promise<void> => {
  const { userId, access } = await verifiedAppAccess(req);
  if (!access.canAdmin) { res.status(403).json({ error: 'Only Swatch admins and developers can open this dashboard.' }); return; }
  res.locals.adminUserId = userId; next();
}));
router.get('/admin/overview', run(async (_req, res): Promise<void> => {
  res.json(GetAdminOverviewResponse.parse(await adminOverview()));
}));
router.get('/admin/role-members', run(async (req, res): Promise<void> => {
  const query = ListAdminRoleMembersQueryParams.strict().safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid member search and page.' }); return; }
  res.json(ListAdminRoleMembersResponse.parse(await listRoleMembers(res.locals.adminUserId, query.data.query, query.data.offset)));
}));
router.patch('/admin/role-members/:id', run(async (req, res): Promise<void> => {
  const params = UpdateAdminMemberRoleParams.safeParse(req.params);
  const body = UpdateAdminMemberRoleBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Confirm a valid role change, include current roles and give a reason of 1–1000 characters.' }); return; }
  res.json(UpdateAdminMemberRoleResponse.parse(await changeMemberRole(res.locals.adminUserId, params.data.id, body.data)));
}));
router.get('/admin/role-history', run(async (req, res): Promise<void> => {
  const query = ListAdminRoleHistoryQueryParams.strict().safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid history page.' }); return; }
  res.json(ListAdminRoleHistoryResponse.parse(await listRoleHistory(query.data.offset)));
}));
router.get('/admin/reviews', run(async (req, res): Promise<void> => {
  const query = ListAdminReviewsQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid page.' }); return; }
  res.json(ListAdminReviewsResponse.parse(await listAdminReviews(query.data.offset ?? 0)));
}));
router.patch('/admin/reviews/:id', run(async (req, res): Promise<void> => {
  const params = ModerateAdminReviewParams.safeParse(req.params);
  const body = ModerateAdminReviewBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Choose a visibility, add a reason and include the current review version.' }); return; }
  res.json(ModerateAdminReviewResponse.parse(await moderateAdminReview(params.data.id, res.locals.adminUserId, body.data)));
}));
router.get('/admin/feedback', run(async (req, res): Promise<void> => {
  const query = ListAdminFeedbackQueryParams.safeParse(req.query);
  if (!query.success) { res.status(400).json({ error: 'Choose a valid feedback status.' }); return; }
  res.json(ListAdminFeedbackResponse.parse(await listAdminFeedback(query.data.status)));
}));
router.patch('/admin/feedback/:id', run(async (req, res): Promise<void> => {
  const params = UpdateAdminFeedbackParams.safeParse(req.params);
  const body = UpdateAdminFeedbackBody.strict().safeParse(req.body);
  if (!params.success || !body.success) { res.status(400).json({ error: 'Choose a status and include the current version and reply.' }); return; }
  res.json(UpdateAdminFeedbackResponse.parse(await updateFeedback(params.data.id, res.locals.adminUserId, body.data)));
}));
export default router;
