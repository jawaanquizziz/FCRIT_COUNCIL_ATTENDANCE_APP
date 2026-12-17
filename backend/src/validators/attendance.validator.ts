import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Notice: rawBarcode is accepted EXACTLY as read from mobile_scanner (no .trim() or regex assumption)
 * so existing ID cards with any characters, spaces, or symbologies work faithfully.
 */
export const scanAttendanceSchema = z.object({
  body: z.object({
    rawBarcode: z.string().min(1, 'Scanned barcode value is required').max(512),
    barcodeFormat: z.string().trim().max(64).optional().default('unknown'),
    deviceInfo: z.string().trim().max(200).optional().default(''),
  }),
});

export const listAttendanceQuerySchema = z.object({
  query: z.object({
    date: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD').optional(),
    startDate: z.string().regex(dateRegex, 'startDate must be YYYY-MM-DD').optional(),
    endDate: z.string().regex(dateRegex, 'endDate must be YYYY-MM-DD').optional(),
    status: z.enum(['IN', 'OUT']).optional(),
    department: z.string().optional(),
    studentId: z.string().regex(objectIdRegex, 'Invalid student ObjectId').optional(),
    search: z.string().optional(),
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(200).optional().default(25),
  }),
});

export const manualOverrideAttendanceSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid attendance ID'),
  }),
  body: z.object({
    status: z.enum(['IN', 'OUT']).optional(),
    markCheckOutNow: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
    reason: z.string().trim().min(3, 'Override reason is required (min 3 chars)').max(300),
  }),
});

export const attendanceIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid attendance ID'),
  }),
});

export const analyticsQuerySchema = z.object({
  query: z.object({
    days: z.coerce.number().int().min(1).max(90).optional().default(14),
    date: z.string().regex(dateRegex, 'Date must be YYYY-MM-DD').optional(),
    department: z.string().optional(),
  }),
});
