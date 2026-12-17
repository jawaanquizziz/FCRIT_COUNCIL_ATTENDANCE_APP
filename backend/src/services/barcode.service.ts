import mongoose from 'mongoose';
import { BarcodeConfig, IBarcodeConfig } from '../models/BarcodeConfig.model';
import { BarcodeSample, IBarcodeSample } from '../models/BarcodeSample.model';
import { Student } from '../models/Student.model';
import {
  applyBarcodeRule,
  BarcodeParserRule,
  inspectRawBarcode,
} from '../utils/barcodeParser';
import { getIstTimestamp } from '../utils/timezone';

export async function getActiveBarcodeConfig(): Promise<IBarcodeConfig> {
  const existing = await BarcodeConfig.findOne({ singletonKey: 'active_config' });
  if (existing) {
    return existing;
  }

  try {
    const config = await BarcodeConfig.findOneAndUpdate(
      { singletonKey: 'active_config' },
      {
        $setOnInsert: {
          singletonKey: 'active_config',
          mode: 'raw_exact',
          verifiedWithActualCards: false,
          notes:
            'Default raw_exact mode — inspect actual scanned student ID cards before configuring any custom parser.',
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return config;
  } catch (err: unknown) {
    if ((err as { code?: number }).code === 11000) {
      const retry = await BarcodeConfig.findOne({ singletonKey: 'active_config' });
      if (retry) return retry;
    }
    throw err;
  }
}

export async function updateActiveBarcodeConfig(
  input: BarcodeParserRule & { verifiedWithActualCards?: boolean; notes?: string },
  updatedByUserId: string
): Promise<IBarcodeConfig> {
  const config = await BarcodeConfig.findOneAndUpdate(
    { singletonKey: 'active_config' },
    {
      $set: {
        mode: input.mode,
        prefix: input.prefix ?? '',
        suffix: input.suffix ?? '',
        regexPattern: input.regexPattern ?? '',
        regexCaptureGroup: input.regexCaptureGroup ?? 1,
        delimiter: input.delimiter ?? '|',
        delimiterIndex: input.delimiterIndex ?? 0,
        uppercase: input.uppercase ?? false,
        lowercase: input.lowercase ?? false,
        verifiedWithActualCards: input.verifiedWithActualCards ?? false,
        notes: input.notes ?? '',
        updatedBy: new mongoose.Types.ObjectId(updatedByUserId),
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  return config;
}

/**
 * Resolves a raw scanned barcode into a matched Student using the active parser configuration.
 * Always prioritizes exact raw barcodeValue match first, then falls back to the parsed value
 * (so previously enrolled raw barcodes never break).
 */
export async function resolveStudentFromBarcode(rawBarcode: string) {
  const config = await getActiveBarcodeConfig();
  const parseResult = applyBarcodeRule(rawBarcode, {
    mode: config.mode,
    prefix: config.prefix,
    suffix: config.suffix,
    regexPattern: config.regexPattern,
    regexCaptureGroup: config.regexCaptureGroup,
    delimiter: config.delimiter,
    delimiterIndex: config.delimiterIndex,
    uppercase: config.uppercase,
    lowercase: config.lowercase,
  });

  // Candidate values: exact raw payload, trimmed payload, and parsed extracted payload (deduplicated)
  const trimmedRaw = rawBarcode.trim();
  const candidates = Array.from(
    new Set([rawBarcode, trimmedRaw, parseResult.extractedValue].filter(Boolean))
  );

  // Match against either explicit barcodeValue OR studentId (Roll No)
  const student = await Student.findOne({
    $or: [{ barcodeValue: { $in: candidates } }, { studentId: { $in: candidates } }],
  });

  return { student, parseResult, config };
}

/**
 * Inspects an actual scanned barcode without assuming any format, optionally persisting the
 * raw sample for administrator review before configuring parsing rules.
 */
export async function inspectAndRecordBarcode(input: {
  rawValue: string;
  format: string;
  deviceInfo?: string;
  notes?: string;
  saveSample?: boolean;
  capturedByUserId: string;
}) {
  const inspection = inspectRawBarcode(input.rawValue);
  const { student, parseResult, config } = await resolveStudentFromBarcode(input.rawValue);
  const nowIst = getIstTimestamp();

  let sample: IBarcodeSample | null = null;
  if (input.saveSample !== false) {
    sample = await BarcodeSample.create({
      rawValue: input.rawValue,
      format: input.format || 'unknown',
      length: inspection.length,
      byteLength: inspection.byteLength,
      hexPreview: inspection.hexPreview,
      printablePreview: inspection.printablePreview,
      hasLeadingWhitespace: inspection.hasLeadingWhitespace,
      hasTrailingWhitespace: inspection.hasTrailingWhitespace,
      hasControlChars: inspection.hasControlChars,
      capturedBy: new mongoose.Types.ObjectId(input.capturedByUserId),
      deviceInfo: input.deviceInfo ?? '',
      notes: input.notes ?? '',
      matchedStudent: student ? student._id : null,
      capturedAtIst: nowIst.isoIst,
    });
  }

  return {
    inspection,
    parseResult,
    activeConfig: {
      mode: config.mode,
      verifiedWithActualCards: config.verifiedWithActualCards,
    },
    matchedStudent: student
      ? {
          id: student._id.toString(),
          studentId: student.studentId,
          name: student.name,
          department: student.department,
          barcodeValue: student.barcodeValue,
          status: student.status,
        }
      : null,
    sample,
  };
}

export async function listBarcodeSamples(limit = 50): Promise<IBarcodeSample[]> {
  return BarcodeSample.find()
    .populate('capturedBy', 'name email role')
    .populate('matchedStudent', 'studentId name department barcodeValue')
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 200));
}

export async function testRuleAgainstSamples(
  rule: BarcodeParserRule,
  samples: string[]
) {
  return samples.map((raw) => ({
    inspection: inspectRawBarcode(raw),
    result: applyBarcodeRule(raw, rule),
  }));
}
