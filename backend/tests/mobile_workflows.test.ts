import request from 'supertest';
import { app } from '../src/app';
import { hashPassword, User } from '../src/models/User.model';
import { generateTotpCode } from '../src/utils/totp';

describe('Mobile-Only Workflows: Google Authenticator TOTP, Staff Member Registration, Roll No Scan & Excel Export', () => {
  it('allows Admin to create Staff with Google Authenticator TOTP, Staff to register member by Roll No, scan Roll No, and Admin to download Excel (.xlsx)', async () => {
    await User.create({
      name: 'Root Admin',
      email: 'root@app.edu',
      passwordHash: await hashPassword('AdminPass@123'),
      role: 'admin',
      isActive: true,
      totpEnabled: false,
    });

    // 1. Admin logs in
    const adminLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'root@app.edu', password: 'AdminPass@123' })
      .expect(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    // 2. Admin creates a Staff account with Google Authenticator enabled (no password needed)
    const createStaffRes = await request(app)
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Gate Staff 1',
        email: 'gate1@app.edu',
        role: 'staff',
        enableTotp: true,
      })
      .expect(201);

    const totpSecret = createStaffRes.body.data.totpSetup.secret as string;
    expect(totpSecret).toBeTruthy();
    expect(createStaffRes.body.data.totpSetup.otpauthUri).toContain('otpauth://totp/');

    // 3. Staff login without TOTP code returns TOTP_REQUIRED
    const noTotpRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'gate1@app.edu' })
      .expect(401);
    expect(noTotpRes.body.error.code).toBe('TOTP_REQUIRED');

    // 4. Staff login with ONLY username + valid Google Authenticator 6-digit code succeeds
    const validCode = generateTotpCode(totpSecret);
    const staffLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'gate1@app.edu', totpCode: validCode })
      .expect(200);
    const staffToken = staffLogin.body.data.accessToken as string;

    // 5. Staff registers a new member with Name, Branch, Department, Roll No, Role
    const regRes = await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        name: 'Karan Mehta',
        branch: 'Information Technology',
        department: 'Engineering',
        rollNo: '1023145',
        role: 'Student',
      })
      .expect(201);

    expect(regRes.body.data.student.studentId).toBe('1023145');
    expect(regRes.body.data.student.barcodeValue).toBe('1023145');
    expect(regRes.body.data.student.branch).toBe('Information Technology');
    expect(regRes.body.data.student.memberRole).toBe('Student');

    // 6. Scanning ID card whose barcode contains the Roll No matches & marks IN with IST timestamp
    const scanRes = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ rawBarcode: '1023145', barcodeFormat: 'code128' })
      .expect(201);

    expect(scanRes.body.data.action).toBe('CHECK_IN');
    expect(scanRes.body.data.student.studentId).toBe('1023145');
    expect(scanRes.body.data.attendance.checkInTimeIst).toMatch(/\+05:30$/);

    // 7. Staff cannot download Excel; Admin CAN download .xlsx Excel file
    await request(app)
      .get('/api/v1/attendance/export-excel')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(403);

    const excelRes = await request(app)
      .get('/api/v1/attendance/export-excel')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(excelRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(Number(excelRes.headers['content-length'])).toBeGreaterThan(1000);
  });
});
