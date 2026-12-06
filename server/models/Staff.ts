import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type StaffStatus = 'active' | 'on_leave' | 'inactive';
export type StaffWorkStatus = 'probation' | 'official' | 'resigned';

export interface StaffAllowanceItem {
  title: string;
  amount: number;
}

export interface StaffDoc {
  _id: string;
  staffCode: string;
  fullName: string;
  department: string;
  position: string;
  phone: string;
  email: string;
  hubUserId: string;
  workStatus: StaffWorkStatus;
  jobDescription: string;
  baseSalary: number;
  allowance: number;
  allowances: StaffAllowanceItem[];
  workDays: number;
  status: StaffStatus;
  joinedAt: string;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const staffAllowanceSchema = new Schema<StaffAllowanceItem>(
  {
    title: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const staffSchema = new Schema<StaffDoc>(
  {
    staffCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    fullName: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    position: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    hubUserId: { type: String, default: '', trim: true },
    workStatus: {
      type: String,
      enum: ['probation', 'official', 'resigned'],
      default: 'official',
    },
    jobDescription: { type: String, default: '', trim: true },
    baseSalary: { type: Number, required: true, min: 0 },
    allowance: { type: Number, default: 0, min: 0 },
    allowances: { type: [staffAllowanceSchema], default: [] },
    workDays: { type: Number, default: 26, min: 0, max: 31 },
    status: { type: String, enum: ['active', 'on_leave', 'inactive'], default: 'active' },
    joinedAt: { type: String, default: '' },
    note: { type: String, default: '' },
  },
  { timestamps: true, collection: 'staff' }
);

staffSchema.index({ createdAt: -1 });
staffSchema.index({ status: 1, department: 1 });
staffSchema.index({ department: 1, createdAt: -1 });
staffSchema.index({ hubUserId: 1 }, { sparse: true });

export function getStaffModel(conn: Connection): Model<StaffDoc> {
  return (
    (conn.models.Staff as Model<StaffDoc> | undefined) ??
    conn.model<StaffDoc>('Staff', staffSchema)
  );
}
