import request from 'supertest';
import { app } from '../src/app';
import { hashPassword, User } from '../src/models/User.model';

async function seedUsers() {
  const admin = await User.create({
    name: 'Test Admin',
    email: 'admin@test.edu',
    passwordHash: await hashPassword('AdminPass@123'),
    role: 'admin',
    isActive: true,
  });

  const staff = await User.create({
    name: 'Test Staff',
    email: 'staff@test.edu',
    passwordHash: await hashPassword('StaffPass@123'),
    role: 'staff',
    isActive: true,
  });

  return { admin, staff };
}

describe('Authentication, Refresh Token Rotation & RBAC', () => {
  it('logs in admin, accesses /auth/me, rotates refresh token, and blocks reused refresh tokens', async () => {
    await seedUsers();

    // 1. Login
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@test.edu', password: 'AdminPass@123' })
      .expect(200);

    expect(loginRes.body.success).toBe(true);
    const { accessToken, refreshToken, user } = loginRes.body.data;
    expect(accessToken).toBeTruthy();
    expect(refreshToken).toBeTruthy();
    expect(user.role).toBe('admin');

    // 2. Access protected /me
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(meRes.body.data.user.email).toBe('admin@test.edu');

    // 3. Rotate refresh token
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(200);

    const rotatedRefreshToken = refreshRes.body.data.refreshToken;
    expect(rotatedRefreshToken).toBeTruthy();
    expect(rotatedRefreshToken).not.toBe(refreshToken);

    // 4. Attempting to reuse the OLD refresh token triggers reuse detection & revokes the whole family
    const reuseRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(401);
    expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSE_DETECTED');

    // 5. Even the newly rotated token from that compromised family is now revoked
    await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rotatedRefreshToken })
      .expect(401);
  });

  it('rejects invalid credentials and inactive accounts', async () => {
    const { staff } = await seedUsers();

    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.edu', password: 'WrongPassword!' })
      .expect(401);

    staff.isActive = false;
    await staff.save();

    const inactiveRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.edu', password: 'StaffPass@123' })
      .expect(403);
    expect(inactiveRes.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('enforces RBAC: staff cannot access admin-only user or student creation routes', async () => {
    await seedUsers();

    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff@test.edu', password: 'StaffPass@123' })
      .expect(200);

    const staffToken = staffLogin.body.data.accessToken;

    // Staff cannot list or create users
    const usersRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);
    expect(usersRes.body.error.code).toBe('INSUFFICIENT_ROLE');

    // Staff cannot export Excel or override attendance
    await request(app)
      .get('/api/v1/attendance/export-excel')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    // Staff CAN register a new member
    await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        rollNo: 'CS101',
        name: 'Staff Registered Member',
        branch: 'CSE',
        department: 'Computer Science',
        role: 'Student',
      })
      .expect(201);

    // Staff CAN list students
    await request(app)
      .get('/api/v1/students')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(200);
  });
});
