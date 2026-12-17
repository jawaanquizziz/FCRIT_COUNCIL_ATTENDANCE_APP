import request from 'supertest';
import { app } from '../src/app';
import { Student } from '../src/models/Student.model';
import { hashPassword, User } from '../src/models/User.model';

async function getAdminToken() {
  await User.create({
    name: 'Admin User',
    email: 'admin@students.edu',
    passwordHash: await hashPassword('AdminPass@123'),
    role: 'admin',
    isActive: true,
  });

  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'admin@students.edu', password: 'AdminPass@123' });

  return res.body.data.accessToken as string;
}

describe('Student Management & Transactional Bulk Import', () => {
  it('supports full CRUD and enforces unique barcodeValue and studentId', async () => {
    const token = await getAdminToken();

    const createRes = await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        studentId: 'ETX-2026-001',
        barcodeValue: '000492817263',
        barcodeFormat: 'code128',
        name: 'Priya Nair',
        department: 'Computer Science',
        year: 3,
        section: 'A',
        email: 'priya@college.edu',
      })
      .expect(201);

    const createdId = createRes.body.data.student._id;
    expect(createRes.body.data.student.barcodeValue).toBe('000492817263');

    // Duplicate barcode rejected
    const dupRes = await request(app)
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${token}`)
      .send({
        studentId: 'ETX-2026-002',
        barcodeValue: '000492817263',
        name: 'Duplicate Card',
        department: 'Computer Science',
        year: 3,
      })
      .expect(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_BARCODE');

    // Update student
    const updateRes = await request(app)
      .patch(`/api/v1/students/${createdId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ section: 'B', year: 4 })
      .expect(200);
    expect(updateRes.body.data.student.section).toBe('B');

    // Delete student
    await request(app)
      .delete(`/api/v1/students/${createdId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    const count = await Student.countDocuments();
    expect(count).toBe(0);
  });

  it('rolls back entire bulk import transaction if any row violates uniqueness', async () => {
    const token = await getAdminToken();

    // First import succeeds
    await request(app)
      .post('/api/v1/students/bulk')
      .set('Authorization', `Bearer ${token}`)
      .send({
        students: [
          {
            studentId: 'S001',
            barcodeValue: 'RAW-CARD-001',
            name: 'Student One',
            department: 'Electronics',
            year: 2,
          },
          {
            studentId: 'S002',
            barcodeValue: 'RAW-CARD-002',
            name: 'Student Two',
            department: 'Mechanical',
            year: 2,
          },
        ],
      })
      .expect(201);

    expect(await Student.countDocuments()).toBe(2);

    // Second import contains 1 valid new student and 1 duplicate -> entire transaction rolls back
    await request(app)
      .post('/api/v1/students/bulk')
      .set('Authorization', `Bearer ${token}`)
      .send({
        students: [
          {
            studentId: 'S003',
            barcodeValue: 'RAW-CARD-003',
            name: 'Student Three',
            department: 'Civil',
            year: 1,
          },
          {
            studentId: 'S004',
            barcodeValue: 'RAW-CARD-001', // duplicate barcode
            name: 'Student Four Conflict',
            department: 'Civil',
            year: 1,
          },
        ],
      })
      .expect(409);

    // S003 must NOT have been committed
    expect(await Student.countDocuments()).toBe(2);
    expect(await Student.findOne({ studentId: 'S003' })).toBeNull();
  });
});
