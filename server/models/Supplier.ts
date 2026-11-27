import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface SupplierDoc {
  _id: string;
  supplierCode: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  taxCode: string;
  address: string;
  debtBalance: number;
  note: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSchema = new Schema<SupplierDoc>(
  {
    supplierCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    contactName: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    taxCode: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    debtBalance: { type: Number, default: 0 },
    note: { type: String, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'suppliers' }
);

supplierSchema.index({ active: 1, name: 1 });

export function getSupplierModel(conn: Connection): Model<SupplierDoc> {
  return (
    (conn.models.Supplier as Model<SupplierDoc> | undefined) ??
    conn.model<SupplierDoc>('Supplier', supplierSchema)
  );
}
