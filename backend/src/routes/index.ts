import { Router } from 'express';
import mongoose from 'mongoose';
import { ATTENDANCE_TIMEZONE, getIstTimestamp } from '../utils/timezone';
import analyticsRoutes from './analytics.routes';
import attendanceRoutes from './attendance.routes';
import authRoutes from './auth.routes';
import barcodeRoutes from './barcode.routes';
import studentRoutes from './student.routes';
import userRoutes from './user.routes';

const router = Router();

router.get('/health', (_req, res) => {
  const ist = getIstTimestamp();
  const dbReady = mongoose.connection.readyState === 1;
  res.status(dbReady ? 200 : 503).json({
    success: dbReady,
    data: {
      status: dbReady ? 'ok' : 'degraded',
      database: dbReady ? 'connected' : 'disconnected',
      timezone: ATTENDANCE_TIMEZONE,
      serverTimeIst: ist.isoIst,
      dateIst: ist.dateKey,
    },
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/students', studentRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/barcodes', barcodeRoutes);

export default router;
