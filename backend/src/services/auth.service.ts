import mongoose from 'mongoose';
import { runInTransaction } from '../config/database';
import { RefreshToken } from '../models/RefreshToken.model';
import { hashPassword, IUser, User } from '../models/User.model';
import { Errors } from '../utils/appError';
import {
  generateTokenId,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt';
import { verifyTotpCode } from '../utils/totp';

export interface AuthTokensResponse {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
    totpEnabled: boolean;
  };
}

function sanitizeUser(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    totpEnabled: Boolean(user.totpEnabled),
  };
}

export async function loginUser(
  email: string,
  password: string,
  meta: { userAgent?: string; ipAddress?: string; totpCode?: string }
): Promise<AuthTokensResponse> {
  const user = await User.findOne({ email: email.toLowerCase() }).select(
    '+passwordHash +totpSecret'
  );
  if (!user) {
    throw Errors.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw Errors.forbidden('Your account has been deactivated. Contact an administrator.', 'ACCOUNT_DISABLED');
  }

  // Staff with Google Authenticator enabled log in using Username + 6-digit TOTP code (no password needed).
  // Admins (and non-TOTP accounts) authenticate with password (+ TOTP if enabled).
  const isPasswordlessStaffTotp = user.role === 'staff' && user.totpEnabled && Boolean(user.totpSecret);

  if (!isPasswordlessStaffTotp) {
    if (!password) {
      throw Errors.unauthorized('Password is required', 'INVALID_CREDENTIALS');
    }
    const isValid = await user.comparePassword(password);
    if (!isValid) {
      throw Errors.unauthorized('Invalid username or password', 'INVALID_CREDENTIALS');
    }
  }

  if (user.totpEnabled && user.totpSecret) {
    if (!meta.totpCode || !meta.totpCode.trim()) {
      throw Errors.unauthorized(
        'Enter the 6-digit code from Google Authenticator',
        'TOTP_REQUIRED'
      );
    }
    const totpValid = verifyTotpCode(user.totpSecret, meta.totpCode);
    if (!totpValid) {
      throw Errors.unauthorized(
        'Invalid or expired Google Authenticator code',
        'INVALID_TOTP_CODE'
      );
    }
  }

  const accessToken = signAccessToken(user._id.toString(), user.email, user.role);
  const jti = generateTokenId();
  const family = generateTokenId();
  const { token: refreshToken, expiresAt } = signRefreshToken(user._id.toString(), jti, family);

  await runInTransaction(async (session) => {
    await RefreshToken.create(
      [
        {
          user: user._id,
          tokenHash: hashToken(refreshToken),
          jti,
          family,
          expiresAt,
          userAgent: meta.userAgent ?? '',
          ipAddress: meta.ipAddress ?? '',
        },
      ],
      { session }
    );

    user.lastLoginAt = new Date();
    await user.save({ session });
  });

  return {
    accessToken,
    refreshToken,
    refreshTokenExpiresAt: expiresAt.toISOString(),
    user: sanitizeUser(user),
  };
}

/**
 * Rotates refresh tokens inside a transaction.
 * If a previously rotated/revoked refresh token is reused (potential token theft),
 * revokes the entire token family immediately.
 */
export async function refreshAuthTokens(
  rawRefreshToken: string,
  meta: { userAgent?: string; ipAddress?: string }
): Promise<AuthTokensResponse> {
  let payload;
  try {
    payload = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw Errors.unauthorized('Invalid or expired refresh token', 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const existing = await RefreshToken.findOne({ tokenHash, jti: payload.jti });

  if (!existing) {
    throw Errors.unauthorized('Refresh token not recognized', 'REFRESH_TOKEN_NOT_FOUND');
  }

  // Reuse detection: revoke entire token family if already revoked
  if (existing.revokedAt) {
    await RefreshToken.updateMany(
      { family: existing.family, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw Errors.unauthorized(
      'Refresh token reuse detected. All sessions in this family have been revoked.',
      'REFRESH_TOKEN_REUSE_DETECTED'
    );
  }

  if (existing.expiresAt <= new Date()) {
    throw Errors.unauthorized('Refresh token expired', 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(existing.user);
  if (!user || !user.isActive) {
    throw Errors.unauthorized('User account is inactive or not found', 'USER_INACTIVE');
  }

  const newJti = generateTokenId();
  const accessToken = signAccessToken(user._id.toString(), user.email, user.role);
  const { token: newRefreshToken, expiresAt } = signRefreshToken(
    user._id.toString(),
    newJti,
    existing.family
  );

  await runInTransaction(async (session) => {
    const updated = await RefreshToken.findOneAndUpdate(
      { _id: existing._id, revokedAt: null },
      { $set: { revokedAt: new Date(), replacedByJti: newJti } },
      { session, new: true }
    );

    if (!updated) {
      throw Errors.unauthorized('Refresh token was already consumed', 'REFRESH_TOKEN_REUSE_DETECTED');
    }

    await RefreshToken.create(
      [
        {
          user: user._id,
          tokenHash: hashToken(newRefreshToken),
          jti: newJti,
          family: existing.family,
          expiresAt,
          userAgent: meta.userAgent ?? '',
          ipAddress: meta.ipAddress ?? '',
        },
      ],
      { session }
    );
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    refreshTokenExpiresAt: expiresAt.toISOString(),
    user: sanitizeUser(user),
  };
}

export async function logoutUser(userId: string, rawRefreshToken?: string): Promise<void> {
  if (rawRefreshToken) {
    const tokenHash = hashToken(rawRefreshToken);
    const tokenDoc = await RefreshToken.findOne({ tokenHash, user: userId });
    if (tokenDoc) {
      await RefreshToken.updateMany(
        { family: tokenDoc.family, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      return;
    }
  }

  // Fallback: revoke all active refresh tokens for this user
  await RefreshToken.updateMany(
    { user: new mongoose.Types.ObjectId(userId), revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function getCurrentUserProfile(userId: string): Promise<IUser> {
  const user = await User.findById(userId);
  if (!user) {
    throw Errors.notFound('User not found', 'USER_NOT_FOUND');
  }
  return user;
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw Errors.notFound('User not found', 'USER_NOT_FOUND');
  }

  const valid = await user.comparePassword(currentPassword);
  if (!valid) {
    throw Errors.badRequest('Current password is incorrect', 'INVALID_CURRENT_PASSWORD');
  }

  const newHash = await hashPassword(newPassword);

  await runInTransaction(async (session) => {
    user.passwordHash = newHash;
    await user.save({ session });
    // Revoke existing refresh tokens after password change
    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } },
      { session }
    );
  });
}
