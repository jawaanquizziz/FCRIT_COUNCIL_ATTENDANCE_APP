import { Router } from 'express';
import * as userController from '../controllers/user.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  createUserSchema,
  updateUserSchema,
  userIdParamSchema,
} from '../validators/user.validator';

const router = Router();

// All user management routes require admin role
router.use(authenticate, authorize('admin'));

router.get('/', userController.listUsers);
router.post('/', validate(createUserSchema), userController.createUser);
router.post('/:id/totp-reset', validate(userIdParamSchema), userController.resetUserTotp);
router.patch('/:id', validate(updateUserSchema), userController.updateUser);
router.delete('/:id', validate(userIdParamSchema), userController.deleteUser);

export default router;
