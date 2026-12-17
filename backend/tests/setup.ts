// Configure test environment variables BEFORE any src imports
process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/attendance_test_placeholder';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-key-at-least-32-chars-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-key-at-least-32-chars-long';
process.env.JWT_ACCESS_EXPIRES_IN = '15m';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.APP_TIMEZONE = 'Asia/Kolkata';
process.env.MIN_RESCAN_COOLDOWN_SECONDS = '0';
process.env.BCRYPT_SALT_ROUNDS = '4';

import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { Attendance } from '../src/models/Attendance.model';
import { BarcodeConfig } from '../src/models/BarcodeConfig.model';
import { BarcodeSample } from '../src/models/BarcodeSample.model';
import { RefreshToken } from '../src/models/RefreshToken.model';
import { Student } from '../src/models/Student.model';
import { User } from '../src/models/User.model';

let replSet: MongoMemoryReplSet;

beforeAll(async () => {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const uri = replSet.getUri();
  await mongoose.connect(uri);

  // Ensure all unique compound indexes are built before running concurrency tests
  await Promise.all([
    User.syncIndexes(),
    RefreshToken.syncIndexes(),
    Student.syncIndexes(),
    Attendance.syncIndexes(),
    BarcodeSample.syncIndexes(),
    BarcodeConfig.syncIndexes(),
  ]);
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (replSet) {
    await replSet.stop();
  }
});
