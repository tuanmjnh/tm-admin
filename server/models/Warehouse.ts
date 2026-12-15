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
  staffIds?: string[];
  staffNames?: string[];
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
    staffIds: { type: [String], default: [] },
    staffNames: { type: [String], default: [] },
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

function extractLocStr(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const candidate = obj.vi ?? obj.en ?? Object.values(obj)[0];
    if (typeof candidate === 'string') return candidate.trim();
  }
  return '';
}

export function serializeWarehouse(
  doc: WarehouseDoc & { _id: { toString: () => string } }
) {
  const raw = doc as unknown as Record<string, unknown>;
  const code = String(raw.code ?? doc._id.toString().slice(-6).toUpperCase());
  const name =
    (typeof raw.name === 'string' && raw.name.trim()) ||
    extractLocStr(raw.title) ||
    code;
  const active =
    typeof raw.active === 'boolean'
      ? raw.active
      : typeof raw.status === 'string'
        ? raw.status.toLowerCase() === 'active'
        : true;
  const staffIds = Array.isArray(raw.staffIds)
    ? raw.staffIds.map((v) => String(v).trim()).filter(Boolean)
    : [];
  const staffNames = Array.isArray(raw.staffNames)
    ? raw.staffNames.map((v) => String(v).trim()).filter(Boolean)
    : [];

  return {
    id: doc._id.toString(),
    code,
    name,
    branchType: doc.branchType ?? 'branch',
    address: String(raw.address ?? ''),
    manager: String(raw.manager ?? ''),
    phone: String(raw.phone ?? ''),
    staffIds,
    staffNames,
    active,
    isDefault: Boolean(raw.isDefault ?? code === 'WH001'),
  };
}
