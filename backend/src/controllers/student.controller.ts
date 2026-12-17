import { Request, Response } from 'express';
import { StudentStatus } from '../models/Student.model';
import * as studentService from '../services/student.service';
import { asyncHandler } from '../utils/asyncHandler';

export const createStudent = asyncHandler(async (req: Request, res: Response) => {
  const student = await studentService.createStudent(req.body, req.user!.id);
  res.status(201).json({
    success: true,
    data: { student },
  });
});

export const listStudents = asyncHandler(async (req: Request, res: Response) => {
  const { search, department, year, status, page, limit } = req.query as unknown as {
    search?: string;
    department?: string;
    year?: number;
    status?: StudentStatus;
    page: number;
    limit: number;
  };

  const result = await studentService.listStudents({
    search,
    department,
    year,
    status,
    page: Number(page) || 1,
    limit: Number(limit) || 20,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const getStudentById = asyncHandler(async (req: Request, res: Response) => {
  const result = await studentService.getStudentById(String(req.params.id));
  res.status(200).json({
    success: true,
    data: result,
  });
});

export const updateStudent = asyncHandler(async (req: Request, res: Response) => {
  const student = await studentService.updateStudent(String(req.params.id), req.body);
  res.status(200).json({
    success: true,
    data: { student },
  });
});

export const deleteStudent = asyncHandler(async (req: Request, res: Response) => {
  await studentService.deleteStudent(String(req.params.id));
  res.status(200).json({
    success: true,
    message: 'Student and associated attendance records deleted successfully',
  });
});

export const bulkImportStudents = asyncHandler(async (req: Request, res: Response) => {
  const result = await studentService.bulkImportStudents(req.body.students, req.user!.id);
  res.status(201).json({
    success: true,
    data: result,
  });
});

export const getDepartments = asyncHandler(async (_req: Request, res: Response) => {
  const departments = await studentService.getDistinctDepartments();
  res.status(200).json({
    success: true,
    data: { departments },
  });
});
