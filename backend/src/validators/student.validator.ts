import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

/**
 * Notice: barcodeValue accepts ANY non-empty string up to 256 characters
 * without assuming any format or stripping characters (Rule #3 & #4).
 */
export const createStudentSchema = z.object({
  body: z
    .object({
      studentId: z.string().trim().min(1).max(64).optional(),
      rollNo: z.string().trim().min(1).max(64).optional(),
      barcodeValue: z.string().min(1).max(256).optional(),
      barcodeFormat: z.string().trim().max(64).optional(),
      name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
      branch: z.string().trim().max(100).optional().default(''),
      department: z.string().trim().max(100).optional().default(''),
      sem: z.string().trim().max(50).optional().default(''),
      yearOfStudy: z.string().trim().max(50).optional().default(''),
      memberRole: z.string().trim().max(50).optional(),
      role: z.string().trim().max(50).optional(),
      year: z.coerce.number().int().min(1).max(6).optional().default(1),
      section: z.string().trim().max(20).optional().default(''),
      email: z.string().trim().email().or(z.literal('')).optional().default(''),
      phone: z.string().trim().max(25).optional().default(''),
      status: z.enum(['active', 'inactive', 'graduated']).optional().default('active'),
    })
    .transform((data, ctx) => {
      const resolvedId = data.studentId || data.rollNo;
      if (!resolvedId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Roll No / Student ID is required',
          path: ['studentId'],
        });
        return z.NEVER;
      }
      return {
        studentId: resolvedId,
        barcodeValue: data.barcodeValue || resolvedId,
        barcodeFormat: data.barcodeFormat,
        name: data.name,
        branch: data.branch || '',
        department: data.department || '',
        sem: data.sem || '',
        yearOfStudy: data.yearOfStudy || '',
        memberRole: data.memberRole || data.role || 'Student',
        year: data.year ?? 1,
        section: data.section ?? '',
        email: data.email ?? '',
        phone: data.phone ?? '',
        status: data.status ?? 'active',
      };
    }),
});

export const updateStudentSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid student ID'),
  }),
  body: z.object({
    studentId: z.string().trim().min(1).max(64).optional(),
    barcodeValue: z.string().min(1).max(256).optional(),
    barcodeFormat: z.string().trim().max(64).optional(),
    name: z.string().trim().min(2).max(120).optional(),
    branch: z.string().trim().max(100).optional(),
    department: z.string().trim().max(100).optional(),
    sem: z.string().trim().max(50).optional(),
    yearOfStudy: z.string().trim().max(50).optional(),
    memberRole: z.string().trim().max(50).optional(),
    year: z.coerce.number().int().min(1).max(6).optional(),
    section: z.string().trim().max(20).optional(),
    email: z.string().trim().email().or(z.literal('')).optional(),
    phone: z.string().trim().max(25).optional(),
    status: z.enum(['active', 'inactive', 'graduated']).optional(),
  }),
});

export const bulkImportStudentsSchema = z.object({
  body: z.object({
    students: z
      .array(
        z.object({
          studentId: z.string().trim().min(1).max(64),
          barcodeValue: z.string().min(1).max(256),
          barcodeFormat: z.string().trim().max(64).optional(),
          name: z.string().trim().min(2).max(120),
          department: z.string().trim().min(1).max(100),
          year: z.coerce.number().int().min(1).max(6),
          section: z.string().trim().max(20).optional().default(''),
          email: z.string().trim().email().or(z.literal('')).optional().default(''),
          phone: z.string().trim().max(25).optional().default(''),
          status: z.enum(['active', 'inactive', 'graduated']).optional().default('active'),
        })
      )
      .min(1, 'At least one student is required')
      .max(500, 'Maximum 500 students per bulk import'),
  }),
});

export const listStudentsQuerySchema = z.object({
  query: z.object({
    search: z.string().optional(),
    department: z.string().optional(),
    year: z.coerce.number().int().min(1).max(6).optional(),
    status: z.enum(['active', 'inactive', 'graduated']).optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  }),
});

export const studentIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid student ID'),
  }),
});
