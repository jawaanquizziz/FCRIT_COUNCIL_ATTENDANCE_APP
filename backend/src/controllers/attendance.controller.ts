import { Request, Response } from 'express';
import { AttendanceStatus } from '../models/Attendance.model';
import * as attendanceService from '../services/attendance.service';
import { asyncHandler } from '../utils/asyncHandler';

export const scanBarcode = asyncHandler(async (req: Request, res: Response) => {
  const { rawBarcode, barcodeFormat, deviceInfo } = req.body;
  const result = await attendanceService.processBarcodeScan({
    rawBarcode,
    barcodeFormat,
    deviceInfo: deviceInfo || req.headers['user-agent'] || '',
    scannedByUserId: req.user!.id,
  });

  const statusCode = result.action === 'CHECK_IN' ? 201 : 200;
  res.status(statusCode).json({
    success: true,
    data: result,
  });
});

export const listAttendance = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    date?: string;
    startDate?: string;
    endDate?: string;
    status?: AttendanceStatus;
    department?: string;
    studentId?: string;
    search?: string;
    page?: number;
    limit?: number;
  };

  const result = await attendanceService.listAttendanceRecords({
    date: query.date,
    startDate: query.startDate,
    endDate: query.endDate,
    status: query.status,
    department: query.department,
    studentId: query.studentId,
    search: query.search,
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 25,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getTodayAttendance = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    status?: AttendanceStatus;
    search?: string;
    page?: number;
    limit?: number;
  };

  const result = await attendanceService.getTodayAttendance({
    status: query.status,
    search: query.search,
    page: Number(query.page) || 1,
    limit: Number(query.limit) || 50,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const overrideAttendance = asyncHandler(async (req: Request, res: Response) => {
  const updated = await attendanceService.overrideAttendanceRecord(
    String(req.params.id),
    req.user!.id,
    req.body
  );

  res.status(200).json({
    success: true,
    data: { attendance: updated },
  });
});

export const exportCsv = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    date?: string;
    startDate?: string;
    endDate?: string;
    status?: AttendanceStatus;
    department?: string;
  };

  const csv = await attendanceService.exportAttendanceCsv(query);
  const filename = `attendance-${query.date || 'export'}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
});

export const exportExcel = asyncHandler(async (req: Request, res: Response) => {
  const query = req.query as unknown as {
    date?: string;
    startDate?: string;
    endDate?: string;
    status?: AttendanceStatus;
    department?: string;
  };

  const buffer = await attendanceService.exportAttendanceExcel(query);
  const filename = `attendance-${query.date || 'export'}.xlsx`;

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(buffer);
});

export const getDateWiseReport = asyncHandler(async (req: Request, res: Response) => {
  const date = typeof req.query.date === 'string' ? req.query.date : undefined;
  const report = await attendanceService.getDateWiseAttendanceReport(date);
  res.status(200).json({
    success: true,
    data: report,
  });
});
