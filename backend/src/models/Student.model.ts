import mongoose, { Document, Model, Schema } from 'mongoose';

export type StudentStatus = 'active' | 'inactive' | 'graduated';

export interface IStudent extends Document {
  _id: mongoose.Types.ObjectId;
  studentId: string;
  /**
   * Exact barcode payload from the student's existing physical ID card.
   * Defaults to studentId (rollNo) if not separately specified.
   */
  barcodeValue: string;
  barcodeFormat?: string;
  name: string;
  branch: string;
  department?: string;
  sem: string;
  yearOfStudy: string;
  memberRole: string;
  year: number;
  section?: string;
  email?: string;
  phone?: string;
  status: StudentStatus;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const studentSchema = new Schema<IStudent>(
  {
    studentId: {
      type: String,
      required: [true, 'Student ID / Roll number is required'],
      unique: true,
      trim: true,
      maxlength: [64, 'Student ID cannot exceed 64 characters'],
    },
    barcodeValue: {
      type: String,
      required: [true, 'ID card barcode value is required'],
      unique: true,
      maxlength: [256, 'Barcode value cannot exceed 256 characters'],
    },
    barcodeFormat: {
      type: String,
      trim: true,
      default: 'unknown',
    },
    name: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [120, 'Name cannot exceed 120 characters'],
    },
    branch: {
      type: String,
      trim: true,
      maxlength: [100, 'Branch cannot exceed 100 characters'],
      default: '',
    },
    department: {
      type: String,
      trim: true,
      maxlength: [100, 'Department cannot exceed 100 characters'],
      default: '',
    },
    sem: {
      type: String,
      trim: true,
      maxlength: [50, 'Sem cannot exceed 50 characters'],
      default: '',
    },
    yearOfStudy: {
      type: String,
      trim: true,
      maxlength: [50, 'Year of study cannot exceed 50 characters'],
      default: '',
    },
    memberRole: {
      type: String,
      trim: true,
      maxlength: [50, 'Member role cannot exceed 50 characters'],
      default: 'Student',
    },
    year: {
      type: Number,
      required: [true, 'Academic year is required'],
      min: [1, 'Year must be at least 1'],
      max: [6, 'Year cannot exceed 6'],
    },
    section: {
      type: String,
      trim: true,
      maxlength: [20, 'Section cannot exceed 20 characters'],
      default: '',
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      match: [/^$|^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [25, 'Phone cannot exceed 25 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'graduated'],
      default: 'active',
    },
    createdBy: {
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

studentSchema.index({ department: 1, year: 1, status: 1 });
studentSchema.index({ name: 'text', studentId: 'text', barcodeValue: 'text', department: 'text' });

export const Student: Model<IStudent> = mongoose.model<IStudent>('Student', studentSchema);
