import { Request, Response } from 'express';
import * as authService from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { email, password, totpCode } = req.body;
  const result = await authService.loginUser(email, password, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
    totpCode,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;
  const result = await authService.refreshAuthTokens(refreshToken, {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  await authService.logoutUser(req.user!.id, req.body?.refreshToken);
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUserProfile(req.user!.id);
  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  await authService.changeUserPassword(req.user!.id, currentPassword, newPassword);
  res.status(200).json({
    success: true,
    message: 'Password updated successfully. Please sign in again.',
  });
});
