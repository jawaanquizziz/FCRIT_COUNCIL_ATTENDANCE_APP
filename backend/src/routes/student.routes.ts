import { Router } from 'express';
import * as studentController from '../controllers/student.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  bulkImportStudentsSchema,
  createStudentSchema,
  listStudentsQuerySchema,
  studentIdParamSchema,
  updateStudentSchema,
} from '../validators/student.validator';

const router = Router();

router.use(authenticate);

// Both admin and staff can list/search/view students and register new members
router.get('/departments', authorize('admin', 'staff'), studentController.getDepartments);
router.get('/', authorize('admin', 'staff'), validate(listStudentsQuerySchema), studentController.listStudents);
router.get('/:id', authorize('admin', 'staff'), validate(studentIdParamSchema), studentController.getStudentById);
router.post('/', authorize('admin', 'staff'), validate(createStudentSchema), studentController.createStudent);
router.delete('/:id', authorize('admin', 'staff'), validate(studentIdParamSchema), studentController.deleteStudent);

// Only admin can bulk import or edit students
router.post(
  '/bulk',
  authorize('admin'),
  validate(bulkImportStudentsSchema),
  studentController.bulkImportStudents
);
router.patch('/:id', authorize('admin'), validate(updateStudentSchema), studentController.updateStudent);

export default router;
