import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type AttendanceShift = 'morning' | 'afternoon' | 'full';
export type AttendanceStatus =
  | 'present'
  | 'late'
  | 'half_day'
  | 'leave_paid'
  | 'leave_unpaid'
  | 'absent';

export interface AttendanceDoc {
  _id: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  department: string;
  warehouseId: string;
  warehouseName: string;
  date: string; // YYYY-MM-DD
  shift: AttendanceShift;
  checkIn: string;
  checkOut: string;
  status: AttendanceStatus;
  workUnits: number;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<AttendanceDoc>(
  {
    staffId: { type: String, required: true, index: true },
    staffCode: { type: String, default: '', trim: true },
    staffName: { type: String, required: true, trim: true },
    department: { type: String, default: '', trim: true },
    warehouseId: { type: String, default: '', trim: true },
    warehouseName: { type: String, default: '', trim: true },
    date: { type: String, required: true, trim: true, index: true },
    shift: { type: String, enum: ['morning', 'afternoon', 'full'], default: 'full' },
    checkIn: { type: String, default: '', trim: true },
    checkOut: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['present', 'late', 'half_day', 'leave_paid', 'leave_unpaid', 'absent'],
      default: 'present',
    },
    workUnits: { type: Number, default: 1, min: 0, max: 2 },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'attendances' }
);

attendanceSchema.index({ staffId: 1, date: 1, shift: 1 }, { unique: true });

export function getAttendanceModel(conn: Connection): Model<AttendanceDoc> {
  return (
    (conn.models.Attendance as Model<AttendanceDoc> | undefined) ??
    conn.model<AttendanceDoc>('Attendance', attendanceSchema)
  );
}

export function defaultWorkUnitsForStatus(status: AttendanceStatus, shift: AttendanceShift): number {
  if (status === 'absent' || status === 'leave_unpaid') return 0;
  if (status === 'half_day') return 0.5;
  if (shift === 'morning' || shift === 'afternoon') return 0.5;
  return 1;
}

export function serializeAttendance(doc: AttendanceDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    staffId: doc.staffId,
    staffCode: doc.staffCode ?? '',
    staffName: doc.staffName,
    department: doc.department ?? '',
    warehouseId: doc.warehouseId ?? '',
    warehouseName: doc.warehouseName ?? '',
    date: doc.date,
    shift: doc.shift ?? 'full',
    checkIn: doc.checkIn ?? '',
    checkOut: doc.checkOut ?? '',
    status: doc.status ?? 'present',
    workUnits: typeof doc.workUnits === 'number' ? doc.workUnits : 1,
    note: doc.note ?? '',
  };
}
