import crypto from 'crypto';
import { RefreshToken } from '../models/RefreshToken.model';
import { hashPassword, IUser, User } from '../models/User.model';
import { Errors } from '../utils/appError';
import { UserRole } from '../utils/jwt';
import { buildGoogleAuthenticatorUri, generateTotpSecret } from '../utils/totp';

export interface TotpSetupInfo {
  secret: string;
  otpauthUri: string;
  issuer: string;
}

export async function listUsers(): Promise<IUser[]> {
  return User.find().select('+totpSecret').sort({ createdAt: -1 });
}

export async function createUserAccount(input: {
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  isActive?: boolean;
  enableTotp?: boolean;
}): Promise<{ user: IUser; totpSetup?: TotpSetupInfo }> {
  const existing = await User.findOne({ email: input.email.toLowerCase() });
  if (existing) {
    throw Errors.conflict('A user with this username already exists', 'EMAIL_EXISTS');
  }

  const enableTotp = input.enableTotp ?? true;
  if ((!input.password || input.password.length < 4) && !(input.role === 'staff' && enableTotp)) {
    throw Errors.badRequest('Password must be at least 4 characters', 'INVALID_PASSWORD');
  }

  const effectivePassword =
    input.password && input.password.length > 0
      ? input.password
      : crypto.randomBytes(24).toString('hex');
  const passwordHash = await hashPassword(effectivePassword);
  const secret = enableTotp ? generateTotpSecret() : null;

  const user = await User.create({
    name: input.name,
    email: input.email.toLowerCase(),
    passwordHash,
    role: input.role,
    isActive: input.isActive ?? true,
    totpEnabled: enableTotp,
    totpSecret: secret,
  });

  if (enableTotp && secret) {
    return {
      user,
      totpSetup: {
        secret,
        otpauthUri: buildGoogleAuthenticatorUri(user.email, secret),
        issuer: 'AttendSync',
      },
    };
  }

  return { user };
}

export async function resetUserTotp(targetUserId: string): Promise<{
  user: IUser;
  totpSetup: TotpSetupInfo;
}> {
  const user = await User.findById(targetUserId);
  if (!user) {
    throw Errors.notFound('User not found', 'USER_NOT_FOUND');
  }

  const secret = generateTotpSecret();
  user.totpEnabled = true;
  user.totpSecret = secret;
  await user.save();

  return {
    user,
    totpSetup: {
      secret,
      otpauthUri: buildGoogleAuthenticatorUri(user.email, secret),
      issuer: 'AttendSync',
    },
  };
}

export async function updateUserAccount(
  targetUserId: string,
  actorUserId: string,
  updates: {
    name?: string;
    role?: UserRole;
    isActive?: boolean;
    totpEnabled?: boolean;
    password?: string;
  }
): Promise<IUser> {
  const user = await User.findById(targetUserId).select('+passwordHash');
  if (!user) {
    throw Errors.notFound('User not found', 'USER_NOT_FOUND');
  }

  // Prevent an admin from deactivating or demoting themselves accidentally
  if (targetUserId === actorUserId) {
    if (updates.isActive === false) {
      throw Errors.badRequest('You cannot deactivate your own account', 'SELF_DEACTIVATION_BLOCKED');
    }
    if (updates.role && updates.role !== 'admin') {
      throw Errors.badRequest('You cannot downgrade your own admin role', 'SELF_DEMOTION_BLOCKED');
    }
  }

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.role !== undefined) user.role = updates.role;
  if (updates.isActive !== undefined) user.isActive = updates.isActive;
  if (updates.totpEnabled !== undefined) user.totpEnabled = updates.totpEnabled;
  if (updates.password) {
    user.passwordHash = await hashPassword(updates.password);
  }

  await user.save();

  if (updates.isActive === false || updates.password) {
    await RefreshToken.updateMany(
      { user: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
  }

  return (await User.findById(user._id)) as IUser;
}

export async function deleteUserAccount(targetUserId: string, actorUserId: string): Promise<void> {
  if (targetUserId === actorUserId) {
    throw Errors.badRequest('You cannot delete your own account', 'SELF_DELETE_BLOCKED');
  }

  const user = await User.findById(targetUserId);
  if (!user) {
    throw Errors.notFound('User not found', 'USER_NOT_FOUND');
  }

  await RefreshToken.deleteMany({ user: user._id });
  await User.deleteOne({ _id: user._id });
}
