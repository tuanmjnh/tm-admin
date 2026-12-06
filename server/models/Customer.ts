import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type CustomerSegment = 'retail' | 'vip' | 'wholesale';

export interface CustomerDoc {
  _id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  segment: CustomerSegment;
  segmentCode: string;
  hubUserId: string;
  loyaltyPoints: number;
  address: string;
  totalOrders: number;
  totalSpent: number;
  note: string;
  active: boolean;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const customerSchema = new Schema<CustomerDoc>(
  {
    customerCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    segment: { type: String, enum: ['retail', 'vip', 'wholesale'], default: 'retail' },
    segmentCode: { type: String, default: '', trim: true, uppercase: true },
    hubUserId: { type: String, default: '', trim: true, index: true },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    address: { type: String, default: '', trim: true },
    totalOrders: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
    note: { type: String, default: '' },
    active: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'customers' }
);

customerSchema.index({ createdAt: -1 });
customerSchema.index({ isDeleted: 1, createdAt: -1 });
customerSchema.index({ segment: 1, totalSpent: -1 });
customerSchema.index({ phone: 1 });
customerSchema.index({ email: 1 });

export function getCustomerModel(conn: Connection): Model<CustomerDoc> {
  return (
    (conn.models.Customer as Model<CustomerDoc> | undefined) ??
    conn.model<CustomerDoc>('Customer', customerSchema)
  );
}
