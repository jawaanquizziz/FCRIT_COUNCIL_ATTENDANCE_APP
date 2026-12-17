import mongoose, { Document, Model, Schema } from 'mongoose';

/**
 * Stores actual scanned raw barcode samples from physical student ID cards
 * so administrators can inspect exact raw payloads & symbologies before
 * configuring any custom barcode parsing rules (Rule #4).
 */
export interface IBarcodeSample extends Document {
  _id: mongoose.Types.ObjectId;
  rawValue: string;
  format: string;
  length: number;
  byteLength: number;
  hexPreview: string;
  printablePreview: string;
  hasLeadingWhitespace: boolean;
  hasTrailingWhitespace: boolean;
  hasControlChars: boolean;
  capturedBy: mongoose.Types.ObjectId;
  deviceInfo?: string;
  notes?: string;
  matchedStudent?: mongoose.Types.ObjectId | null;
  capturedAtIst: string;
  createdAt: Date;
  updatedAt: Date;
}

const barcodeSampleSchema = new Schema<IBarcodeSample>(
  {
    rawValue: {
      type: String,
      required: [true, 'Raw barcode value is required'],
      maxlength: 512,
    },
    format: {
      type: String,
      default: 'unknown',
      trim: true,
    },
    length: {
      type: Number,
      required: true,
    },
    byteLength: {
      type: Number,
      required: true,
    },
    hexPreview: {
      type: String,
      required: true,
    },
    printablePreview: {
      type: String,
      required: true,
    },
    hasLeadingWhitespace: {
      type: Boolean,
      default: false,
    },
    hasTrailingWhitespace: {
      type: Boolean,
      default: false,
    },
    hasControlChars: {
      type: Boolean,
      default: false,
    },
    capturedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    deviceInfo: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      default: '',
      maxlength: 500,
    },
    matchedStudent: {
      type: Schema.Types.ObjectId,
      ref: 'Student',
      default: null,
    },
    capturedAtIst: {
      type: String,
      required: true,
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

barcodeSampleSchema.index({ createdAt: -1 });
barcodeSampleSchema.index({ rawValue: 1 });

export const BarcodeSample: Model<IBarcodeSample> = mongoose.model<IBarcodeSample>(
  'BarcodeSample',
  barcodeSampleSchema
);
