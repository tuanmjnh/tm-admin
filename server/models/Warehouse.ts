import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type WarehouseBranchType = 'main' | 'branch' | 'retail';

export interface WarehouseDoc {
  code: string;
  name: string;
  branchType: WarehouseBranchType;
  address: string;
  manager: string;
  phone: string;
  active: boolean;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const warehouseSchema = new Schema<WarehouseDoc>(
  {
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    name: { type: String, required: true, trim: true },
    branchType: {
      type: String,
      enum: ['main', 'branch', 'retail'],
      default: 'branch',
    },
    address: { type: String, default: '', trim: true },
    manager: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true, index: true },
    isDefault: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    collection: 'warehouses',
  }
);

export function getWarehouseModel(conn: Connection): Model<WarehouseDoc> {
  return (
    (conn.models.Warehouse as Model<WarehouseDoc>) ||
    conn.model<WarehouseDoc>('Warehouse', warehouseSchema)
  );
}

export function serializeWarehouse(
  doc: WarehouseDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    branchType: doc.branchType ?? 'branch',
    address: doc.address ?? '',
    manager: doc.manager ?? '',
    phone: doc.phone ?? '',
    active: doc.active !== false,
    isDefault: Boolean(doc.isDefault),
  };
}
