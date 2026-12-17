import { Request, Response } from 'express';
import * as barcodeService from '../services/barcode.service';
import { asyncHandler } from '../utils/asyncHandler';

export const inspectBarcode = asyncHandler(async (req: Request, res: Response) => {
  const { rawValue, format, deviceInfo, notes, saveSample } = req.body;
  const result = await barcodeService.inspectAndRecordBarcode({
    rawValue,
    format,
    deviceInfo: deviceInfo || req.headers['user-agent'] || '',
    notes,
    saveSample,
    capturedByUserId: req.user!.id,
  });

  res.status(200).json({
    success: true,
    data: result,
  });
});

export const listSamples = asyncHandler(async (req: Request, res: Response) => {
  const limit = req.query.limit ? Number(req.query.limit) : 50;
  const samples = await barcodeService.listBarcodeSamples(limit);
  res.status(200).json({
    success: true,
    data: { samples },
  });
});

export const getConfig = asyncHandler(async (_req: Request, res: Response) => {
  const config = await barcodeService.getActiveBarcodeConfig();
  res.status(200).json({
    success: true,
    data: { config },
  });
});

export const updateConfig = asyncHandler(async (req: Request, res: Response) => {
  const config = await barcodeService.updateActiveBarcodeConfig(req.body, req.user!.id);
  res.status(200).json({
    success: true,
    data: { config },
  });
});

export const testRule = asyncHandler(async (req: Request, res: Response) => {
  const results = await barcodeService.testRuleAgainstSamples(req.body.rule, req.body.samples);
  res.status(200).json({
    success: true,
    data: { results },
  });
});
