import { Request, Response } from 'express';
import * as analyticsService from '../services/analytics.service';
import { asyncHandler } from '../utils/asyncHandler';

export const getDashboardAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    days?: number;
    date?: string;
    department?: string;
  };

  const data = await analyticsService.getDashboardAnalytics({
    days: query.days ? Number(query.days) : 14,
    date: query.date,
    department: query.department,
  });

  res.status(200).json({
    success: true,
    data,
  });
});
