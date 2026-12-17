import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createUserSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().trim().toLowerCase().min(2, 'Username is required').max(120),
    password: z.string().max(128).optional().default(''),
    role: z.enum(['admin', 'staff']).default('staff'),
    isActive: z.boolean().optional().default(true),
    enableTotp: z.boolean().optional().default(true),
  }),
});

export const updateUserSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    role: z.enum(['admin', 'staff']).optional(),
    isActive: z.boolean().optional(),
    totpEnabled: z.boolean().optional(),
    password: z.string().min(8).max(128).optional(),
  }),
});

export const userIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
});
