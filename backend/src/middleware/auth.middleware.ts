import { NextFunction, Request, Response } from 'express';
import { User } from '../models/User.model';
import { Errors } from '../utils/appError';
import { UserRole, verifyAccessToken } from '../utils/jwt';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: UserRole;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw Errors.unauthorized('Missing or malformed Authorization header', 'NO_TOKEN');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw Errors.unauthorized('Access token is empty', 'NO_TOKEN');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw Errors.unauthorized('Invalid or expired access token', 'INVALID_ACCESS_TOKEN');
    }

    const user = await User.findById(payload.sub).select('name email role isActive').lean();
    if (!user || !user.isActive) {
      throw Errors.unauthorized('User account is inactive or no longer exists', 'USER_INACTIVE');
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      name: user.name,
    };

    next();
  } catch (err) {
    next(err);
  }
}
