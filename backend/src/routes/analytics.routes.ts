import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import { analyticsQuerySchema } from '../validators/attendance.validator';

const router = Router();

router.use(authenticate);

router.get(
  '/dashboard',
  authorize('admin', 'staff'),
  validate(analyticsQuerySchema),
  analyticsController.getDashboardAnalytics
);

export default router;
