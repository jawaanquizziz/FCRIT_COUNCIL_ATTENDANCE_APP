import mongoose, { Document, Model, Schema } from 'mongoose';
import { BarcodeParseMode } from '../utils/barcodeParser';

export interface IBarcodeConfig extends Document {
  _id: mongoose.Types.ObjectId;
  singletonKey: 'active_config';
  mode: BarcodeParseMode;
  prefix?: string;
  suffix?: string;
  regexPattern?: string;
  regexCaptureGroup?: number;
  delimiter?: string;
  delimiterIndex?: number;
  uppercase: boolean;
  lowercase: boolean;
  verifiedWithActualCards: boolean;
  notes?: string;
  updatedBy?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const barcodeConfigSchema = new Schema<IBarcodeConfig>(
  {
    singletonKey: {
      type: String,
      enum: ['active_config'],
      default: 'active_config',
      unique: true,
      required: true,
    },
    mode: {
      type: String,
      enum: ['raw_exact', 'trim', 'strip_prefix_suffix', 'regex', 'delimiter'],
      default: 'raw_exact',
      required: true,
    },
    prefix: {
      type: String,
      default: '',
    },
    suffix: {
      type: String,
      default: '',
    },
    regexPattern: {
      type: String,
      default: '',
    },
    regexCaptureGroup: {
      type: Number,
      default: 1,
      min: 0,
    },
    delimiter: {
      type: String,
      default: '|',
    },
    delimiterIndex: {
      type: Number,
      default: 0,
      min: 0,
    },
    uppercase: {
      type: Boolean,
      default: false,
    },
    lowercase: {
      type: Boolean,
      default: false,
    },
    verifiedWithActualCards: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      default: 'Default raw_exact mode — inspect actual ID card scans before enabling custom parsing.',
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const BarcodeConfig: Model<IBarcodeConfig> = mongoose.model<IBarcodeConfig>(
  'BarcodeConfig',
  barcodeConfigSchema
);
