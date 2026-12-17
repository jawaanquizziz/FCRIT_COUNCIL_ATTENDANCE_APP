import ExcelJS from 'exceljs';
import mongoose from 'mongoose';
import { runInTransaction } from '../config/database';
import { env } from '../config/env';
import { Attendance, AttendanceStatus, IAttendance } from '../models/Attendance.model';
import { Student } from '../models/Student.model';
import { Errors } from '../utils/appError';
import {
  ATTENDANCE_TIMEZONE,
  computeDurationMinutes,
  getIstTimestamp,
  getTodayIstDateKey,
} from '../utils/timezone';
import { resolveStudentFromBarcode } from './barcode.service';

export interface ScanResult {
  action: 'CHECK_IN' | 'CHECK_OUT';
  message: string;
  timezone: string;
  serverTimeIst: string;
  attendance: IAttendance;
  student: {
    id: string;
    studentId: string;
    name: string;
    department: string;
    year: number;
    section: string;
    barcodeValue: string;
  };
}

/**
 * Concurrency-safe, atomic attendance state machine.
 *
 * Rules enforced:
 * - Backend generates ALL timestamps using Asia/Kolkata (Rule #5).
 * - One student can have ONLY ONE attendance document per day via unique compound index { student, date } (Rule #6).
 * - First scan marks IN, second scan marks OUT, subsequent scans are REJECTED (HTTP 409) (Rule #7).
 * - Atomic MongoDB operations prevent race conditions, duplicate records, and double check-in/out (Rule #8).
 */
export async function processBarcodeScan(input: {
  rawBarcode: string;
  barcodeFormat?: string;
  deviceInfo?: string;
  scannedByUserId: string;
}): Promise<ScanResult> {
  const { student } = await resolveStudentFromBarcode(input.rawBarcode);

  if (!student) {
    throw Errors.notFound(
      'No student is registered with this ID card barcode. Use Barcode Inspector to inspect or enroll this card.',
      'STUDENT_BARCODE_NOT_FOUND',
      {
        rawBarcode: input.rawBarcode,
        barcodeFormat: input.barcodeFormat ?? 'unknown',
      }
    );
  }

  if (student.status !== 'active') {
    throw Errors.forbidden(
      `Student ${student.name} (${student.studentId}) is currently marked as "${student.status}" and cannot record attendance.`,
      'STUDENT_NOT_ACTIVE'
    );
  }

  const now = getIstTimestamp();
  const actorId = new mongoose.Types.ObjectId(input.scannedByUserId);
  const barcodeFormat = input.barcodeFormat ?? 'unknown';
  const deviceInfo = input.deviceInfo ?? '';

  const studentSummary = {
    id: student._id.toString(),
    studentId: student.studentId,
    name: student.name,
    branch: student.branch ?? '',
    department: student.department ?? '',
    sem: student.sem ?? '',
    yearOfStudy: student.yearOfStudy ?? '',
    year: student.year,
    section: student.section ?? '',
    barcodeValue: student.barcodeValue,
  };

  // STEP 1: Attempt atomic FIRST SCAN (NONE -> IN) using $setOnInsert + upsert + returnDocument: 'before'.
  // If no document existed for { student, date }, MongoDB atomically inserts it and returns null.
  // Under simultaneous requests, at most ONE request observes null (or triggers E11000 on insert race).
  let existingBefore: IAttendance | null = null;
  let insertedNew = false;

  try {
    const beforeDoc = await Attendance.findOneAndUpdate(
      { student: student._id, date: now.dateKey },
      {
        $setOnInsert: {
          student: student._id,
          date: now.dateKey,
          status: 'IN',
          checkInTime: now.utcDate,
          checkInTimeIst: now.isoIst,
          checkInBy: actorId,
          checkInBarcodeRaw: input.rawBarcode,
          checkInBarcodeFormat: barcodeFormat,
          checkOutTime: null,
          checkOutTimeIst: null,
          checkOutBy: null,
          checkOutBarcodeRaw: null,
          checkOutBarcodeFormat: null,
          durationMinutes: null,
          scanCount: 1,
          deviceInfo,
          notes: '',
          auditTrail: [
            {
              action: 'CHECK_IN',
              performedBy: actorId,
              timestamp: now.utcDate,
              timestampIst: now.isoIst,
              reason: 'Barcode scan IN',
            },
          ],
        },
      },
      {
        upsert: true,
        new: false, // returns the document BEFORE the update (null if freshly inserted)
        setDefaultsOnInsert: true,
      }
    );

    if (beforeDoc === null) {
      insertedNew = true;
    } else {
      existingBefore = beforeDoc;
    }
  } catch (err: unknown) {
    // Handle concurrent upsert race on unique compound index { student: 1, date: 1 }
    if ((err as { code?: number }).code === 11000) {
      existingBefore = await Attendance.findOne({ student: student._id, date: now.dateKey });
    } else {
      throw err;
    }
  }

  if (insertedNew) {
    const createdDoc = await Attendance.findOne({ student: student._id, date: now.dateKey })
      .populate('checkInBy', 'name email role')
      .populate('checkOutBy', 'name email role');

    return {
      action: 'CHECK_IN',
      message: `${student.name} checked IN at ${now.timeIst} IST`,
      timezone: ATTENDANCE_TIMEZONE,
      serverTimeIst: now.isoIst,
      attendance: createdDoc as IAttendance,
      student: studentSummary,
    };
  }

  // Document already exists for today. Check optional anti-bounce cooldown before allowing OUT.
  if (existingBefore && existingBefore.status === 'IN' && env.MIN_RESCAN_COOLDOWN_SECONDS > 0) {
    const elapsedSeconds = Math.floor(
      (now.utcDate.getTime() - existingBefore.checkInTime.getTime()) / 1000
    );
    if (elapsedSeconds < env.MIN_RESCAN_COOLDOWN_SECONDS) {
      throw Errors.conflict(
        `Already checked IN recently. Please wait ${
          env.MIN_RESCAN_COOLDOWN_SECONDS - elapsedSeconds
        }s before scanning OUT.`,
        'SCAN_COOLDOWN_ACTIVE',
        {
          status: existingBefore.status,
          checkInTimeIst: existingBefore.checkInTimeIst,
          retryAfterSeconds: env.MIN_RESCAN_COOLDOWN_SECONDS - elapsedSeconds,
        }
      );
    }
  }

  // STEP 2: Attempt atomic SECOND SCAN (IN -> OUT).
  // Filter requires status: 'IN', checkOutTime: null, scanCount: 1.
  // Under any concurrency, ONLY ONE request can match and transition IN -> OUT.
  const estimatedDuration = existingBefore
    ? computeDurationMinutes(existingBefore.checkInTime, now.utcDate)
    : 0;

  const checkedOutDoc = await Attendance.findOneAndUpdate(
    {
      student: student._id,
      date: now.dateKey,
      status: 'IN',
      checkOutTime: null,
      scanCount: 1,
    },
    {
      $set: {
        status: 'OUT',
        checkOutTime: now.utcDate,
        checkOutTimeIst: now.isoIst,
        checkOutBy: actorId,
        checkOutBarcodeRaw: input.rawBarcode,
        checkOutBarcodeFormat: barcodeFormat,
        durationMinutes: estimatedDuration,
      },
      $inc: { scanCount: 1 },
      $push: {
        auditTrail: {
          action: 'CHECK_OUT',
          performedBy: actorId,
          timestamp: now.utcDate,
          timestampIst: now.isoIst,
          reason: 'Barcode scan OUT',
        },
      },
    },
    { new: true }
  )
    .populate('checkInBy', 'name email role')
    .populate('checkOutBy', 'name email role');

  if (checkedOutDoc) {
    return {
      action: 'CHECK_OUT',
      message: `${student.name} checked OUT at ${now.timeIst} IST`,
      timezone: ATTENDANCE_TIMEZONE,
      serverTimeIst: now.isoIst,
      attendance: checkedOutDoc,
      student: studentSummary,
    };
  }

  // STEP 3: Subsequent scan (3rd, 4th, ...) -> REJECTED!
  const currentRecord = await Attendance.findOne({ student: student._id, date: now.dateKey }).lean();
  throw Errors.conflict(
    `${student.name} (${student.studentId}) has already completed IN and OUT attendance for ${now.dateKey}. Subsequent scans are rejected.`,
    'ALREADY_CHECKED_OUT',
    {
      student: studentSummary,
      date: now.dateKey,
      status: currentRecord?.status ?? 'OUT',
      checkInTimeIst: currentRecord?.checkInTimeIst ?? null,
      checkOutTimeIst: currentRecord?.checkOutTimeIst ?? null,
      durationMinutes: currentRecord?.durationMinutes ?? null,
      scanCount: currentRecord?.scanCount ?? 2,
    }
  );
}

export async function listAttendanceRecords(filters: {
  date?: string;
  startDate?: string;
  endDate?: string;
  status?: AttendanceStatus;
  department?: string;
  studentId?: string;
  search?: string;
  page: number;
  limit: number;
}) {
  const query: Record<string, unknown> = {};

  if (filters.date) {
    query.date = filters.date;
  } else if (filters.startDate || filters.endDate) {
    const dateRange: Record<string, string> = {};
    if (filters.startDate) dateRange.$gte = filters.startDate;
    if (filters.endDate) dateRange.$lte = filters.endDate;
    query.date = dateRange;
  }

  if (filters.status) {
    query.status = filters.status;
  }

  if (filters.studentId) {
    query.student = new mongoose.Types.ObjectId(filters.studentId);
  }

  // Apply department / search filtering across Student collection
  if (filters.department || (filters.search && filters.search.trim())) {
    const studentQuery: Record<string, unknown> = {};
    if (filters.department) {
      studentQuery.department = filters.department;
    }
    if (filters.search && filters.search.trim()) {
      const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = new RegExp(escaped, 'i');
      studentQuery.$or = [{ name: rx }, { studentId: rx }, { barcodeValue: rx }];
    }
    const matchingStudents = await Student.find(studentQuery).select('_id').lean();
    const ids = matchingStudents.map((s) => s._id);
    if (filters.studentId) {
      const targetId = filters.studentId;
      query.student = { $in: ids.filter((id) => id.toString() === targetId) };
    } else {
      query.student = { $in: ids };
    }
  }

  const skip = (filters.page - 1) * filters.limit;

  const [records, total] = await Promise.all([
    Attendance.find(query)
      .populate('student', 'studentId barcodeValue name branch department sem yearOfStudy memberRole year section status')
      .populate('checkInBy', 'name email role')
      .populate('checkOutBy', 'name email role')
      .sort({ date: -1, checkInTime: -1 })
      .skip(skip)
      .limit(filters.limit),
    Attendance.countDocuments(query),
  ]);

  return {
    records,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit) || 1,
    },
  };
}

export async function getTodayAttendance(filters: {
  status?: AttendanceStatus;
  search?: string;
  page: number;
  limit: number;
}) {
  const todayKey = getTodayIstDateKey();
  const [listResult, inCount, outCount, totalActiveStudents] = await Promise.all([
    listAttendanceRecords({
      date: todayKey,
      status: filters.status,
      search: filters.search,
      page: filters.page,
      limit: filters.limit,
    }),
    Attendance.countDocuments({ date: todayKey, status: 'IN' }),
    Attendance.countDocuments({ date: todayKey, status: 'OUT' }),
    Student.countDocuments({ status: 'active' }),
  ]);

  return {
    date: todayKey,
    timezone: ATTENDANCE_TIMEZONE,
    summary: {
      totalActiveStudents,
      presentToday: inCount + outCount,
      checkedInOnly: inCount,
      checkedOut: outCount,
      absentToday: Math.max(0, totalActiveStudents - (inCount + outCount)),
    },
    ...listResult,
  };
}

/**
 * Admin-only manual attendance correction/override wrapped in a MongoDB transaction.
 */
export async function overrideAttendanceRecord(
  attendanceId: string,
  actorUserId: string,
  input: {
    status?: AttendanceStatus;
    markCheckOutNow?: boolean;
    notes?: string;
    reason: string;
  }
): Promise<IAttendance> {
  return runInTransaction(async (session) => {
    const record = await Attendance.findById(attendanceId).session(session);
    if (!record) {
      throw Errors.notFound('Attendance record not found', 'ATTENDANCE_NOT_FOUND');
    }

    const now = getIstTimestamp();
    const actorId = new mongoose.Types.ObjectId(actorUserId);

    if (input.markCheckOutNow || (input.status === 'OUT' && !record.checkOutTime)) {
      record.status = 'OUT';
      record.checkOutTime = now.utcDate;
      record.checkOutTimeIst = now.isoIst;
      record.checkOutBy = actorId;
      record.checkOutBarcodeRaw = 'ADMIN_MANUAL_OVERRIDE';
      record.checkOutBarcodeFormat = 'manual';
      record.durationMinutes = computeDurationMinutes(record.checkInTime, now.utcDate);
      record.scanCount = 2;
    } else if (input.status === 'IN') {
      record.status = 'IN';
      record.checkOutTime = null;
      record.checkOutTimeIst = null;
      record.checkOutBy = null;
      record.checkOutBarcodeRaw = null;
      record.checkOutBarcodeFormat = null;
      record.durationMinutes = null;
      record.scanCount = 1;
    }

    if (input.notes !== undefined) {
      record.notes = input.notes;
    }

    record.auditTrail.push({
      action: 'MANUAL_OVERRIDE',
      performedBy: actorId,
      timestamp: now.utcDate,
      timestampIst: now.isoIst,
      reason: input.reason,
    });

    await record.save({ session });

    const populated = await Attendance.findById(record._id)
      .session(session)
      .populate('student', 'studentId barcodeValue name department year section')
      .populate('checkInBy', 'name email role')
      .populate('checkOutBy', 'name email role');

    return populated as IAttendance;
  });
}

export async function exportAttendanceCsv(filters: {
  date?: string;
  startDate?: string;
  endDate?: string;
  status?: AttendanceStatus;
  department?: string;
}): Promise<string> {
  const { records } = await listAttendanceRecords({
    ...filters,
    page: 1,
    limit: 5000,
  });

  const escapeCsv = (val: unknown): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'Date (IST)',
    'Student ID',
    'Student Name',
    'Department',
    'Year',
    'Section',
    'Barcode Value',
    'Status',
    'Check-In (IST)',
    'Check-Out (IST)',
    'Duration (Minutes)',
    'Check-In By',
    'Check-Out By',
    'Notes',
  ];

  const rows = records.map((rec) => {
    const st = rec.student as unknown as {
      studentId?: string;
      name?: string;
      department?: string;
      year?: number;
      section?: string;
      barcodeValue?: string;
    } | null;
    const inBy = rec.checkInBy as unknown as { name?: string } | null;
    const outBy = rec.checkOutBy as unknown as { name?: string } | null;

    return [
      rec.date,
      st?.studentId ?? '',
      st?.name ?? '',
      st?.department ?? '',
      st?.year ?? '',
      st?.section ?? '',
      st?.barcodeValue ?? '',
      rec.status,
      rec.checkInTimeIst,
      rec.checkOutTimeIst ?? '',
      rec.durationMinutes ?? '',
      inBy?.name ?? '',
      outBy?.name ?? '',
      rec.notes ?? '',
    ]
      .map(escapeCsv)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

/**
 * Generates a formatted Excel (.xlsx) workbook of attendance records (Admin only).
 */
export async function exportAttendanceExcel(filters: {
  date?: string;
  startDate?: string;
  endDate?: string;
  status?: AttendanceStatus;
  department?: string;
}): Promise<Buffer> {
  const { records } = await listAttendanceRecords({
    ...filters,
    page: 1,
    limit: 10000,
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AttendSync Attendance System';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Attendance');
  sheet.columns = [
    { header: 'Date (IST)', key: 'date', width: 14 },
    { header: 'Roll No / ID', key: 'studentId', width: 16 },
    { header: 'Name', key: 'name', width: 24 },
    { header: 'Branch', key: 'branch', width: 18 },
    { header: 'Sem', key: 'sem', width: 12 },
    { header: 'Year of Study', key: 'yearOfStudy', width: 16 },
    { header: 'Role', key: 'memberRole', width: 14 },
    { header: 'Barcode Value', key: 'barcodeValue', width: 20 },
    { header: 'Status', key: 'status', width: 10 },
    { header: 'Check-In (IST)', key: 'checkInTimeIst', width: 26 },
    { header: 'Check-Out (IST)', key: 'checkOutTimeIst', width: 26 },
    { header: 'Duration (Min)', key: 'durationMinutes', width: 15 },
    { header: 'Check-In By', key: 'checkInBy', width: 20 },
    { header: 'Check-Out By', key: 'checkOutBy', width: 20 },
    { header: 'Notes', key: 'notes', width: 24 },
  ];

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF4F46E5' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };

  for (const rec of records) {
    const st = rec.student as unknown as {
      studentId?: string;
      name?: string;
      branch?: string;
      sem?: string;
      yearOfStudy?: string;
      memberRole?: string;
      barcodeValue?: string;
    } | null;
    const inBy = rec.checkInBy as unknown as { name?: string } | null;
    const outBy = rec.checkOutBy as unknown as { name?: string } | null;

    sheet.addRow({
      date: rec.date,
      studentId: st?.studentId ?? '',
      name: st?.name ?? '',
      branch: st?.branch ?? '',
      sem: st?.sem ?? '',
      yearOfStudy: st?.yearOfStudy ?? '',
      memberRole: st?.memberRole ?? 'Student',
      barcodeValue: st?.barcodeValue ?? '',
      status: rec.status,
      checkInTimeIst: rec.checkInTimeIst,
      checkOutTimeIst: rec.checkOutTimeIst ?? '',
      durationMinutes: rec.durationMinutes ?? '',
      checkInBy: inBy?.name ?? '',
      checkOutBy: outBy?.name ?? '',
      notes: rec.notes ?? '',
    });
  }

  // When exporting a specific date (or today if no range/status filter), also include
  // all permanently registered active members who have not scanned yet as ABSENT.
  const targetDate =
    filters.date || (!filters.startDate && !filters.endDate ? getTodayIstDateKey() : undefined);

  if (targetDate && (!filters.status || filters.status !== 'IN' && filters.status !== 'OUT')) {
    const presentStudentIds = new Set(
      records
        .filter((r) => r.date === targetDate && r.student)
        .map((r) => (r.student as unknown as { _id: mongoose.Types.ObjectId })._id.toString())
    );

    const activeQuery: Record<string, unknown> = { status: 'active' };
    if (filters.department) {
      activeQuery.department = filters.department;
    }

    const allActiveStudents = await Student.find(activeQuery).sort({ studentId: 1 }).lean();
    for (const st of allActiveStudents) {
      if (!presentStudentIds.has(st._id.toString())) {
        sheet.addRow({
          date: targetDate,
          studentId: st.studentId,
          name: st.name,
          branch: st.branch ?? '',
          sem: st.sem ?? '',
          yearOfStudy: st.yearOfStudy ?? '',
          memberRole: st.memberRole ?? 'Student',
          barcodeValue: st.barcodeValue,
          status: 'ABSENT',
          checkInTimeIst: '',
          checkOutTimeIst: '',
          durationMinutes: '',
          checkInBy: '',
          checkOutBy: '',
          notes: 'Not scanned',
        });
      }
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export interface DateWiseReportRow {
  date: string;
  studentId: string;
  name: string;
  branch: string;
  sem: string;
  yearOfStudy: string;
  memberRole: string;
  barcodeValue: string;
  status: 'IN' | 'OUT' | 'ABSENT';
  checkInTimeIst: string;
  checkOutTimeIst: string;
  durationMinutes: number | null;
  checkInBy: string;
  checkOutBy: string;
}

/**
 * Returns the exact date-wise attendance table (including ABSENT members)
 * for display inside the Admin mobile screen.
 */
export async function getDateWiseAttendanceReport(date?: string) {
  const targetDate = date || getTodayIstDateKey();

  const [records, allActiveStudents] = await Promise.all([
    Attendance.find({ date: targetDate })
      .populate('student', 'studentId barcodeValue name branch sem yearOfStudy memberRole')
      .populate('checkInBy', 'name')
      .populate('checkOutBy', 'name')
      .sort({ checkInTime: -1 })
      .lean(),
    Student.find({ status: 'active' }).sort({ studentId: 1 }).lean(),
  ]);

  const rows: DateWiseReportRow[] = [];
  const presentIds = new Set<string>();
  let inCount = 0;
  let outCount = 0;

  for (const rec of records) {
    const st = rec.student as unknown as {
      _id?: mongoose.Types.ObjectId;
      studentId?: string;
      name?: string;
      branch?: string;
      sem?: string;
      yearOfStudy?: string;
      memberRole?: string;
      barcodeValue?: string;
    } | null;

    if (st?._id) {
      presentIds.add(st._id.toString());
    }
    if (rec.status === 'IN') inCount += 1;
    if (rec.status === 'OUT') outCount += 1;

    const inBy = rec.checkInBy as unknown as { name?: string } | null;
    const outBy = rec.checkOutBy as unknown as { name?: string } | null;

    rows.push({
      date: rec.date,
      studentId: st?.studentId ?? '',
      name: st?.name ?? 'Unknown',
      branch: st?.branch ?? '',
      sem: st?.sem ?? '',
      yearOfStudy: st?.yearOfStudy ?? '',
      memberRole: st?.memberRole ?? 'Student',
      barcodeValue: st?.barcodeValue ?? '',
      status: rec.status,
      checkInTimeIst: rec.checkInTimeIst,
      checkOutTimeIst: rec.checkOutTimeIst ?? '',
      durationMinutes: rec.durationMinutes ?? null,
      checkInBy: inBy?.name ?? '',
      checkOutBy: outBy?.name ?? '',
    });
  }

  let absentCount = 0;
  for (const st of allActiveStudents) {
    if (!presentIds.has(st._id.toString())) {
      absentCount += 1;
      rows.push({
        date: targetDate,
        studentId: st.studentId,
        name: st.name,
        branch: st.branch ?? '',
        sem: st.sem ?? '',
        yearOfStudy: st.yearOfStudy ?? '',
        memberRole: st.memberRole ?? 'Student',
        barcodeValue: st.barcodeValue,
        status: 'ABSENT',
        checkInTimeIst: '',
        checkOutTimeIst: '',
        durationMinutes: null,
        checkInBy: '',
        checkOutBy: '',
      });
    }
  }

  return {
    date: targetDate,
    summary: {
      totalMembers: rows.length,
      present: inCount + outCount,
      checkedInOnly: inCount,
      checkedOut: outCount,
      absent: absentCount,
    },
    rows,
  };
}
