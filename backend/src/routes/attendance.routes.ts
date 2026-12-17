import { Router } from 'express';
import * as attendanceController from '../controllers/attendance.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  listAttendanceQuerySchema,
  manualOverrideAttendanceSchema,
  scanAttendanceSchema,
} from '../validators/attendance.validator';

const router = Router();

router.use(authenticate);

// Both admin and staff can scan ID cards and view today's/filtered attendance
router.post(
  '/scan',
  authorize('admin', 'staff'),
  validate(scanAttendanceSchema),
  attendanceController.scanBarcode
);
router.get('/today', authorize('admin', 'staff'), attendanceController.getTodayAttendance);
router.get(
  '/',
  authorize('admin', 'staff'),
  validate(listAttendanceQuerySchema),
  attendanceController.listAttendance
);

// Admin-only CSV & Excel (.xlsx) export and manual attendance correction
router.get(
  '/export',
  authorize('admin'),
  validate(listAttendanceQuerySchema),
  attendanceController.exportCsv
);
router.get(
  '/export-excel',
  authorize('admin'),
  validate(listAttendanceQuerySchema),
  attendanceController.exportExcel
);
router.get(
  '/report',
  authorize('admin'),
  validate(listAttendanceQuerySchema),
  attendanceController.getDateWiseReport
);
router.patch(
  '/:id/override',
  authorize('admin'),
  validate(manualOverrideAttendanceSchema),
  attendanceController.overrideAttendance
);

export default router;
