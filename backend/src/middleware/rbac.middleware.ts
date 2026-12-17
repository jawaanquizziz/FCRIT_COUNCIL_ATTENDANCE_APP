import { NextFunction, Request, Response } from 'express';
import { Errors } from '../utils/appError';
import { UserRole } from '../utils/jwt';

/**
 * Role-Based Access Control middleware.
 * Ensures the authenticated user holds one of the allowed roles ('admin' | 'staff').
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(Errors.unauthorized('Authentication required', 'UNAUTHORIZED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        Errors.forbidden(
          `Access denied. Required role: ${allowedRoles.join(' or ')}`,
          'INSUFFICIENT_ROLE'
        )
      );
      return;
    }

    next();
  };
}
