import { z } from 'zod';

export const loginSchema = z.object({
  body: z
    .object({
      email: z.string().trim().toLowerCase().min(1).optional(),
      username: z.string().trim().toLowerCase().min(1).optional(),
      password: z.string().optional().default(''),
      totpCode: z.string().trim().optional(),
    })
    .transform((data, ctx) => {
      const identifier = data.email || data.username;
      if (!identifier) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Username is required',
          path: ['email'],
        });
        return z.NEVER;
      }
      return {
        email: identifier,
        password: data.password ?? '',
        totpCode: data.totpCode,
      };
    }),
});

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  }),
});

export const logoutSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required').optional(),
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128, 'Password too long'),
  }),
});
