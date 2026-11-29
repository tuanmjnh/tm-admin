import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type PayrollStatus = 'draft' | 'locked' | 'paid';

export interface PayrollDoc {
  _id: string;
  code: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  department: string;
  position: string;
  month: number;
  year: number;
  baseSalary: number;
  standardWorkDays: number;
  actualWorkDays: number;
  allowancesTotal: number;
  bonus: number;
  deduction: number;
  netSalary: number;
  status: PayrollStatus;
  paidAt: Date | null;
  financeTxId: string;
  financeTxCode: string;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const payrollSchema = new Schema<PayrollDoc>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    staffId: { type: String, required: true, index: true },
    staffCode: { type: String, default: '', trim: true },
    staffName: { type: String, required: true, trim: true },
    department: { type: String, default: '', trim: true },
    position: { type: String, default: '', trim: true },
    month: { type: Number, required: true, min: 1, max: 12 },
    year: { type: Number, required: true, min: 2020, max: 2100 },
    baseSalary: { type: Number, required: true, min: 0 },
    standardWorkDays: { type: Number, default: 26, min: 1, max: 31 },
    actualWorkDays: { type: Number, default: 0, min: 0, max: 62 },
    allowancesTotal: { type: Number, default: 0, min: 0 },
    bonus: { type: Number, default: 0, min: 0 },
    deduction: { type: Number, default: 0, min: 0 },
    netSalary: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['draft', 'locked', 'paid'], default: 'draft', index: true },
    paidAt: { type: Date, default: null },
    financeTxId: { type: String, default: '' },
    financeTxCode: { type: String, default: '' },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'payrolls' }
);

payrollSchema.index({ staffId: 1, year: 1, month: 1 }, { unique: true });
payrollSchema.index({ year: -1, month: -1, status: 1 });

export function getPayrollModel(conn: Connection): Model<PayrollDoc> {
  return (
    (conn.models.Payroll as Model<PayrollDoc> | undefined) ??
    conn.model<PayrollDoc>('Payroll', payrollSchema)
  );
}

export function computeNetSalary(params: {
  baseSalary: number;
  standardWorkDays: number;
  actualWorkDays: number;
  allowancesTotal: number;
  bonus: number;
  deduction: number;
}): number {
  const std = Math.max(1, params.standardWorkDays);
  const prorated = Math.round((params.baseSalary / std) * params.actualWorkDays);
  return Math.max(0, prorated + params.allowancesTotal + params.bonus - params.deduction);
}

export function serializePayroll(doc: PayrollDoc & { _id: { toString: () => string } }) {
  const paidDate = doc.paidAt ? new Date(doc.paidAt) : null;
  const paidAtStr = paidDate
    ? `${String(paidDate.getDate()).padStart(2, '0')}/${String(paidDate.getMonth() + 1).padStart(
        2,
        '0'
      )}/${paidDate.getFullYear()}`
    : '';
  return {
    id: doc._id.toString(),
    code: doc.code,
    staffId: doc.staffId,
    staffCode: doc.staffCode ?? '',
    staffName: doc.staffName,
    department: doc.department ?? '',
    position: doc.position ?? '',
    month: doc.month,
    year: doc.year,
    baseSalary: doc.baseSalary ?? 0,
    standardWorkDays: doc.standardWorkDays ?? 26,
    actualWorkDays: doc.actualWorkDays ?? 0,
    allowancesTotal: doc.allowancesTotal ?? 0,
    bonus: doc.bonus ?? 0,
    deduction: doc.deduction ?? 0,
    netSalary: doc.netSalary ?? 0,
    status: doc.status ?? 'draft',
    paidAt: paidAtStr,
    financeTxId: doc.financeTxId ?? '',
    financeTxCode: doc.financeTxCode ?? '',
    note: doc.note ?? '',
  };
}
