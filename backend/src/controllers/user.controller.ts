import { Request, Response } from 'express';
import * as userService from '../services/user.service';
import { asyncHandler } from '../utils/asyncHandler';

export const listUsers = asyncHandler(async (_req: Request, res: Response) => {
  const users = await userService.listUsers();
  res.status(200).json({
    success: true,
    data: { users },
  });
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  const result = await userService.createUserAccount(req.body);
  res.status(201).json({
    success: true,
    data: result,
  });
});

export const resetUserTotp = asyncHandler(async (req: Request, res: Response) => {
  const result = await userService.resetUserTotp(String(req.params.id));
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  const user = await userService.updateUserAccount(String(req.params.id), req.user!.id, req.body);
  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const deleteUser = asyncHandler(async (req: Request, res: Response) => {
  await userService.deleteUserAccount(String(req.params.id), req.user!.id);
  res.status(200).json({
    success: true,
    message: 'User deleted successfully',
  });
});
