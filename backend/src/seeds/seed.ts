import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { BarcodeConfig } from '../models/BarcodeConfig.model';
import { hashPassword, User } from '../models/User.model';
import { buildGoogleAuthenticatorUri, generateTotpSecret } from '../utils/totp';

dotenv.config();

async function seed() {
  await connectDatabase();

  // 1. Seed Admin: username = ADMIN, password = Tech$Head$Property (from .env)
  const adminUsername = (process.env.SEED_ADMIN_EMAIL || 'ADMIN').toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Tech$Head$Property';
  const adminName = process.env.SEED_ADMIN_NAME || 'Administrator';

  const existingAdmin = await User.findOne({ email: adminUsername }).select('+passwordHash');
  if (!existingAdmin) {
    await User.create({
      name: adminName,
      email: adminUsername,
      passwordHash: await hashPassword(adminPassword),
      role: 'admin',
      isActive: true,
      totpEnabled: false,
    });
    console.log(`[SEED] Created Admin: username="ADMIN"`);
  } else {
    existingAdmin.passwordHash = await hashPassword(adminPassword);
    existingAdmin.isActive = true;
    await existingAdmin.save();
    console.log(`[SEED] Updated Admin password for "${adminUsername}"`);
  }

  // 2. Seed 3 Staff accounts (staff1, staff2, staff3) with unique Google Authenticator secrets
  const staffAccounts = [
    {
      name: 'Staff 1',
      username: 'staff1',
      password: 'staff1',
      secret: process.env.SEED_STAFF1_TOTP_SECRET,
    },
    {
      name: 'Staff 2',
      username: 'staff2',
      password: 'staff2',
      secret: process.env.SEED_STAFF2_TOTP_SECRET,
    },
    {
      name: 'Staff 3',
      username: 'staff3',
      password: 'staff3',
      secret: process.env.SEED_STAFF3_TOTP_SECRET,
    },
  ];

  for (const acc of staffAccounts) {
    const existing = await User.findOne({ email: acc.username }).select('+totpSecret');
    if (!existing) {
      const secret = acc.secret || generateTotpSecret();
      await User.create({
        name: acc.name,
        email: acc.username,
        passwordHash: await hashPassword(acc.password),
        role: 'staff',
        isActive: true,
        totpEnabled: true,
        totpSecret: secret,
      });
      console.log(
        `[SEED] Created ${acc.name}: username="${acc.username}" password="${acc.password}" | Google Auth Secret: ${secret}`
      );
      console.log(`       URI: ${buildGoogleAuthenticatorUri(acc.username, secret)}`);
    } else {
      console.log(
        `[SEED] ${acc.name} already exists ("${acc.username}") | Google Auth Secret: ${existing.totpSecret ?? 'N/A'}`
      );
    }
  }

  // Ensure default raw_exact barcode config exists
  await BarcodeConfig.findOneAndUpdate(
    { singletonKey: 'active_config' },
    {
      $setOnInsert: {
        singletonKey: 'active_config',
        mode: 'raw_exact',
        verifiedWithActualCards: false,
        notes: 'Default raw_exact mode.',
      },
    },
    { upsert: true }
  );

  console.log('[SEED] Completed successfully.');
  await disconnectDatabase();
}

seed().catch(async (err) => {
  console.error('[SEED ERROR]', err);
  await disconnectDatabase();
  process.exit(1);
});
