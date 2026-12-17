import request from 'supertest';
import { app } from '../src/app';
import { Attendance } from '../src/models/Attendance.model';
import { Student } from '../src/models/Student.model';
import { hashPassword, User } from '../src/models/User.model';
import { getTodayIstDateKey } from '../src/utils/timezone';

async function setupActorsAndStudent() {
  const admin = await User.create({
    name: 'Admin Scanner',
    email: 'admin@scan.edu',
    passwordHash: await hashPassword('AdminPass@123'),
    role: 'admin',
    isActive: true,
  });

  await User.create({
    name: 'Staff Scanner',
    email: 'staff@scan.edu',
    passwordHash: await hashPassword('StaffPass@123'),
    role: 'staff',
    isActive: true,
  });

  const student = await Student.create({
    studentId: 'CS2026-101',
    barcodeValue: '*CS2026/101-A*', // Arbitrary real-world barcode with symbols
    barcodeFormat: 'code39',
    name: 'Rohan Deshmukh',
    department: 'Computer Science',
    year: 3,
    section: 'A',
    status: 'active',
    createdBy: admin._id,
  });

  const staffLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'staff@scan.edu', password: 'StaffPass@123' });

  const adminLogin = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@scan.edu', password: 'AdminPass@123' });

  return {
    student,
    staffToken: staffLogin.body.data.accessToken as string,
    adminToken: adminLogin.body.data.accessToken as string,
  };
}

describe('Attendance Scanning State Machine, Asia/Kolkata Timezone & Concurrency Safety', () => {
  it('marks 1st scan IN, 2nd scan OUT, rejects 3rd+ scans, and generates Asia/Kolkata timestamps', async () => {
    const { student, staffToken } = await setupActorsAndStudent();
    const expectedIstDate = getTodayIstDateKey();

    // 1st scan -> CHECK_IN (201)
    const firstScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        rawBarcode: student.barcodeValue,
        barcodeFormat: 'code39',
        deviceInfo: 'Flutter Pixel 8',
      })
      .expect(201);

    expect(firstScan.body.data.action).toBe('CHECK_IN');
    expect(firstScan.body.data.timezone).toBe('Asia/Kolkata');
    expect(firstScan.body.data.serverTimeIst).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}\+05:30$/);
    expect(firstScan.body.data.attendance.date).toBe(expectedIstDate);
    expect(firstScan.body.data.attendance.status).toBe('IN');
    expect(firstScan.body.data.attendance.scanCount).toBe(1);
    expect(firstScan.body.data.attendance.checkInTimeIst).toMatch(/\+05:30$/);
    expect(firstScan.body.data.attendance.checkOutTime).toBeNull();

    // 2nd scan -> CHECK_OUT (200)
    const secondScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        rawBarcode: student.barcodeValue,
        barcodeFormat: 'code39',
      })
      .expect(200);

    expect(secondScan.body.data.action).toBe('CHECK_OUT');
    expect(secondScan.body.data.attendance.status).toBe('OUT');
    expect(secondScan.body.data.attendance.scanCount).toBe(2);
    expect(secondScan.body.data.attendance.checkOutTimeIst).toMatch(/\+05:30$/);
    expect(typeof secondScan.body.data.attendance.durationMinutes).toBe('number');

    // 3rd scan -> REJECTED (409 Conflict)
    const thirdScan = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        rawBarcode: student.barcodeValue,
      })
      .expect(409);

    expect(thirdScan.body.success).toBe(false);
    expect(thirdScan.body.error.code).toBe('ALREADY_CHECKED_OUT');

    // 4th scan -> STILL REJECTED (409 Conflict)
    await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ rawBarcode: student.barcodeValue })
      .expect(409);

    // Strictly ONE document per student per day in MongoDB
    const totalDocs = await Attendance.countDocuments({
      student: student._id,
      date: expectedIstDate,
    });
    expect(totalDocs).toBe(1);
  });

  it('handles 8 simultaneous parallel scans atomically without duplicates or double transitions', async () => {
    const { student, staffToken } = await setupActorsAndStudent();
    const expectedIstDate = getTodayIstDateKey();

    // Fire 8 concurrent HTTP scan requests at the exact same instant
    const responses = await Promise.all(
      Array.from({ length: 8 }, () =>
        request(app)
          .post('/api/v1/attendance/scan')
          .set('Authorization', `Bearer ${staffToken}`)
          .send({ rawBarcode: student.barcodeValue, barcodeFormat: 'code39' })
      )
    );

    const checkIns = responses.filter((r) => r.status === 201 && r.body.data?.action === 'CHECK_IN');
    const checkOuts = responses.filter((r) => r.status === 200 && r.body.data?.action === 'CHECK_OUT');
    const rejections = responses.filter(
      (r) => r.status === 409 && r.body.error?.code === 'ALREADY_CHECKED_OUT'
    );

    // Exactly 1 CHECK_IN, at most 1 CHECK_OUT (always 1 here since 8 >= 2), and the rest rejected!
    expect(checkIns.length).toBe(1);
    expect(checkOuts.length).toBe(1);
    expect(rejections.length).toBe(6);

    // Exactly ONE attendance document in MongoDB with scanCount === 2 and status === 'OUT'
    const docs = await Attendance.find({ student: student._id, date: expectedIstDate });
    expect(docs.length).toBe(1);
    expect(docs[0].status).toBe('OUT');
    expect(docs[0].scanCount).toBe(2);
  });

  it('returns 404 STUDENT_BARCODE_NOT_FOUND for unregistered barcodes and supports admin override & CSV export', async () => {
    const { student, staffToken, adminToken } = await setupActorsAndStudent();

    // Unknown barcode
    const unknownRes = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ rawBarcode: 'UNREGISTERED-999999' })
      .expect(404);
    expect(unknownRes.body.error.code).toBe('STUDENT_BARCODE_NOT_FOUND');

    // Create IN record
    const scanIn = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ rawBarcode: student.barcodeValue })
      .expect(201);

    const attendanceId = scanIn.body.data.attendance._id;

    // Staff cannot perform manual override
    await request(app)
      .patch(`/api/v1/attendance/${attendanceId}/override`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ markCheckOutNow: true, reason: 'Student forgot card' })
      .expect(403);

    // Admin can override inside transaction
    const overrideRes = await request(app)
      .patch(`/api/v1/attendance/${attendanceId}/override`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        markCheckOutNow: true,
        notes: 'Verified by HOD',
        reason: 'Student lost ID card before exit',
      })
      .expect(200);

    expect(overrideRes.body.data.attendance.status).toBe('OUT');
    expect(overrideRes.body.data.attendance.auditTrail.length).toBe(2);

    // Admin CSV export
    const csvRes = await request(app)
      .get('/api/v1/attendance/export')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Rohan Deshmukh');
    expect(csvRes.text).toContain('CS2026-101');
  });
});
