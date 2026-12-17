import request from 'supertest';
import { app } from '../src/app';
import { Student } from '../src/models/Student.model';
import { hashPassword, User } from '../src/models/User.model';

async function getAdminToken() {
  const admin = await User.create({
    name: 'Barcode Admin',
    email: 'barcode@admin.edu',
    passwordHash: await hashPassword('AdminPass@123'),
    role: 'admin',
    isActive: true,
  });
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email: 'barcode@admin.edu', password: 'AdminPass@123' });
  return { token: login.body.data.accessToken as string, adminId: admin._id };
}

describe('Barcode Inspection & Configurable Parser (Rule #4: No Format Assumptions)', () => {
  it('inspects raw barcode payloads faithfully and allows testing/updating verified parser rules', async () => {
    const { token, adminId } = await getAdminToken();

    await Student.create({
      studentId: '2026CS042',
      barcodeValue: '2026CS042',
      name: 'Ananya Verma',
      department: 'Computer Science',
      year: 2,
      status: 'active',
      createdBy: adminId,
    });

    // 1. Inspect an actual scanned ID card that happens to carry a prefix & trailing newline
    const rawCardValue = 'CLG|2026CS042|CS\r\n';
    const inspectRes = await request(app)
      .post('/api/v1/barcodes/inspect')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rawValue: rawCardValue,
        format: 'code128',
        notes: 'Sample from Batch 2026 physical ID card',
      })
      .expect(200);

    expect(inspectRes.body.data.inspection.rawValue).toBe(rawCardValue);
    expect(inspectRes.body.data.inspection.hasControlChars).toBe(true);
    expect(inspectRes.body.data.inspection.hasTrailingWhitespace).toBe(true);
    expect(inspectRes.body.data.activeConfig.mode).toBe('raw_exact');
    expect(inspectRes.body.data.matchedStudent).toBeNull();

    // 2. Dry-run a delimiter parser rule against the real sample
    const testRes = await request(app)
      .post('/api/v1/barcodes/test-rule')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rule: {
          mode: 'delimiter',
          delimiter: '|',
          delimiterIndex: 1,
        },
        samples: [rawCardValue],
      })
      .expect(200);

    expect(testRes.body.data.results[0].result.extractedValue).toBe('2026CS042');
    expect(testRes.body.data.results[0].result.matchedRule).toBe(true);

    // 3. Activate the verified rule in DB
    await request(app)
      .put('/api/v1/barcodes/config')
      .set('Authorization', `Bearer ${token}`)
      .send({
        mode: 'delimiter',
        delimiter: '|',
        delimiterIndex: 1,
        verifiedWithActualCards: true,
        notes: 'Verified with Batch 2026 Code128 cards',
      })
      .expect(200);

    // 4. Now scanning the actual raw card payload resolves Ananya Verma and marks CHECK_IN!
    const scanRes = await request(app)
      .post('/api/v1/attendance/scan')
      .set('Authorization', `Bearer ${token}`)
      .send({
        rawBarcode: rawCardValue,
        barcodeFormat: 'code128',
      })
      .expect(201);

    expect(scanRes.body.data.action).toBe('CHECK_IN');
    expect(scanRes.body.data.student.studentId).toBe('2026CS042');
    expect(scanRes.body.data.attendance.checkInBarcodeRaw).toBe(rawCardValue);
  });
});
