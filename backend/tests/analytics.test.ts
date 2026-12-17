import request from 'supertest';
import { app } from '../src/app';
import { Student } from '../src/models/Student.model';
import { hashPassword, User } from '../src/models/User.model';

describe('Dashboard Analytics API', () => {
  it('computes accurate KPI summary, department breakdown, daily trend, and IST hourly distribution', async () => {
    const admin = await User.create({
      name: 'Analytics Admin',
      email: 'analytics@test.edu',
      passwordHash: await hashPassword('AdminPass@123'),
      role: 'admin',
      isActive: true,
    });

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'analytics@test.edu', password: 'AdminPass@123' });
    const token = login.body.data.accessToken as string;

    await Student.insertMany([
      {
        studentId: 'CS1',
        barcodeValue: 'BC-CS1',
        name: 'Alice',
        department: 'Computer Science',
        year: 2,
        status: 'active',
        createdBy: admin._id,
      },
      {
        studentId: 'CS2',
        barcodeValue: 'BC-CS2',
        name: 'Bob',
        department: 'Computer Science',
        year: 2,
        status: 'active',
        createdBy: admin._id,
      },
      {
        studentId: 'EC1',
        barcodeValue: 'BC-EC1',
        name: 'Charlie',
        department: 'Electronics',
        year: 3,
        status: 'active',
        createdBy: admin._id,
      },
    ]);

    // Alice scans IN + OUT
    await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ rawBarcode: 'BC-CS1' })
      .expect(201);
    await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ rawBarcode: 'BC-CS1' })
      .expect(200);

    // Charlie scans IN only
    await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({ rawBarcode: 'BC-EC1' })
      .expect(201);

    const analyticsRes = await request(app)
      .get('/api/v1/analytics/dashboard?days=7')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const data = analyticsRes.body.data;
    expect(data.timezone).toBe('Asia/Kolkata');
    expect(data.summary.totalActiveStudents).toBe(3);
    expect(data.summary.presentToday).toBe(2);
    expect(data.summary.checkedInOnly).toBe(1);
    expect(data.summary.checkedOut).toBe(1);
    expect(data.summary.absentToday).toBe(1);
    expect(data.dailyTrend.length).toBe(7);
    expect(data.departmentBreakdown.length).toBe(2);
    expect(data.recentScans.length).toBe(2);
  });
});
