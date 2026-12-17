import mongoose from 'mongoose';
import { runInTransaction } from '../config/database';
import { Attendance } from '../models/Attendance.model';
import { IStudent, Student, StudentStatus } from '../models/Student.model';
import { Errors } from '../utils/appError';

export interface CreateStudentInput {
  studentId: string;
  barcodeValue: string;
  barcodeFormat?: string;
  name: string;
  branch?: string;
  department?: string;
  sem?: string;
  yearOfStudy?: string;
  memberRole?: string;
  year?: number;
  section?: string;
  email?: string;
  phone?: string;
  status?: StudentStatus;
}

export async function createStudent(
  input: CreateStudentInput,
  createdByUserId: string
): Promise<IStudent> {
  const existing = await Student.findOne({
    $or: [{ studentId: input.studentId }, { barcodeValue: input.barcodeValue }],
  });

  if (existing) {
    if (existing.barcodeValue === input.barcodeValue) {
      throw Errors.conflict(
        'A student with this ID card barcode value already exists',
        'DUPLICATE_BARCODE'
      );
    }
    throw Errors.conflict('A student with this Student ID already exists', 'DUPLICATE_STUDENT_ID');
  }

  return Student.create({
    ...input,
    createdBy: new mongoose.Types.ObjectId(createdByUserId),
  });
}

export async function listStudents(filters: {
  search?: string;
  department?: string;
  year?: number;
  status?: StudentStatus;
  page: number;
  limit: number;
}) {
  const query: Record<string, unknown> = {};

  if (filters.department) {
    query.department = filters.department;
  }
  if (filters.year) {
    query.year = filters.year;
  }
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.search && filters.search.trim()) {
    const escaped = filters.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(escaped, 'i');
    query.$or = [
      { name: rx },
      { studentId: rx },
      { barcodeValue: rx },
      { department: rx },
      { email: rx },
    ];
  }

  const skip = (filters.page - 1) * filters.limit;

  const [students, total] = await Promise.all([
    Student.find(query).sort({ createdAt: -1 }).skip(skip).limit(filters.limit),
    Student.countDocuments(query),
  ]);

  return {
    students,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit) || 1,
    },
  };
}

export async function getStudentById(id: string) {
  const student = await Student.findById(id);
  if (!student) {
    throw Errors.notFound('Student not found', 'STUDENT_NOT_FOUND');
  }

  const recentAttendance = await Attendance.find({ student: student._id })
    .populate('checkInBy', 'name email role')
    .populate('checkOutBy', 'name email role')
    .sort({ date: -1 })
    .limit(30);

  const totalDaysPresent = await Attendance.countDocuments({ student: student._id });
  const completedDays = await Attendance.countDocuments({ student: student._id, status: 'OUT' });

  return {
    student,
    stats: {
      totalDaysPresent,
      completedDays,
      incompleteDays: totalDaysPresent - completedDays,
    },
    recentAttendance,
  };
}

export async function updateStudent(
  id: string,
  updates: Partial<CreateStudentInput>
): Promise<IStudent> {
  const student = await Student.findById(id);
  if (!student) {
    throw Errors.notFound('Student not found', 'STUDENT_NOT_FOUND');
  }

  if (updates.studentId && updates.studentId !== student.studentId) {
    const dup = await Student.findOne({ studentId: updates.studentId, _id: { $ne: student._id } });
    if (dup) {
      throw Errors.conflict('Student ID already in use', 'DUPLICATE_STUDENT_ID');
    }
  }

  if (updates.barcodeValue && updates.barcodeValue !== student.barcodeValue) {
    const dup = await Student.findOne({
      barcodeValue: updates.barcodeValue,
      _id: { $ne: student._id },
    });
    if (dup) {
      throw Errors.conflict('Barcode value already assigned to another student', 'DUPLICATE_BARCODE');
    }
  }

  Object.assign(student, updates);
  await student.save();
  return student;
}

export async function deleteStudent(id: string): Promise<void> {
  await runInTransaction(async (session) => {
    const student = await Student.findById(id).session(session);
    if (!student) {
      throw Errors.notFound('Student not found', 'STUDENT_NOT_FOUND');
    }

    await Attendance.deleteMany({ student: student._id }, { session });
    await Student.deleteOne({ _id: student._id }, { session });
  });
}

export async function bulkImportStudents(
  items: CreateStudentInput[],
  createdByUserId: string
) {
  return runInTransaction(async (session) => {
    const createdBy = new mongoose.Types.ObjectId(createdByUserId);
    const docs = items.map((item) => ({
      ...item,
      createdBy,
    }));

    const inserted = await Student.insertMany(docs, { session, ordered: true });
    return {
      importedCount: inserted.length,
      students: inserted,
    };
  });
}

export async function getDistinctDepartments(): Promise<string[]> {
  const departments = await Student.distinct('department');
  return departments.filter(Boolean).sort();
}
