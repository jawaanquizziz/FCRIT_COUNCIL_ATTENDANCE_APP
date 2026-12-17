import { Router } from 'express';
import * as barcodeController from '../controllers/barcode.controller';
import { authenticate } from '../middleware/auth.middleware';
import { authorize } from '../middleware/rbac.middleware';
import { validate } from '../middleware/validate.middleware';
import {
  inspectBarcodeSchema,
  testBarcodeRuleSchema,
  updateBarcodeConfigSchema,
} from '../validators/barcode.validator';

const router = Router();

router.use(authenticate);

// Staff & Admin can scan and inspect raw ID card barcodes (Rule #4)
router.post(
  '/inspect',
  authorize('admin', 'staff'),
  validate(inspectBarcodeSchema),
  barcodeController.inspectBarcode
);
router.get('/samples', authorize('admin', 'staff'), barcodeController.listSamples);
router.get('/config', authorize('admin', 'staff'), barcodeController.getConfig);

// Only Admin can test & change the active barcode parser configuration
router.post(
  '/test-rule',
  authorize('admin'),
  validate(testBarcodeRuleSchema),
  barcodeController.testRule
);
router.put(
  '/config',
  authorize('admin'),
  validate(updateBarcodeConfigSchema),
  barcodeController.updateConfig
);

export default router;
