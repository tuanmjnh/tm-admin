import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { extractLocalizedString } from '@/server/db/legacyCompat';

export interface CustomerSegmentDoc {
  code: string;
  title: string;
  description: string;
  defaultDiscountPercent: number;
  freeShipping: boolean;
  autoJoinCriteria: {
    minSpent: number;
    minOrders: number;
  };
  sort: number;
  active: boolean;
  isDeleted: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const customerSegmentSchema = new Schema<CustomerSegmentDoc>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    defaultDiscountPercent: { type: Number, min: 0, max: 100, default: 0 },
    freeShipping: { type: Boolean, default: false },
    autoJoinCriteria: {
      minSpent: { type: Number, min: 0, default: 0 },
      minOrders: { type: Number, min: 0, default: 0 },
    },
    sort: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'customer_segments',
  }
);

customerSegmentSchema.index({ sort: 1, createdAt: -1 });

export function getCustomerSegmentModel(conn: Connection): Model<CustomerSegmentDoc> {
  return (
    (conn.models.CustomerSegment as Model<CustomerSegmentDoc> | undefined) ??
    conn.model<CustomerSegmentDoc>('CustomerSegment', customerSegmentSchema)
  );
}

export function serializeCustomerSegment(
  doc: Record<string, unknown> & { _id: { toString: () => string } }
) {
  const criteria =
    doc.autoJoinCriteria && typeof doc.autoJoinCriteria === 'object'
      ? (doc.autoJoinCriteria as Record<string, unknown>)
      : {};
  const minSpent = Math.max(0, Number(criteria.minSpent ?? doc.minSpent ?? 0) || 0);
  const minOrders = Math.max(0, Number(criteria.minOrders ?? doc.minOrders ?? 0) || 0);
  return {
    id: doc._id.toString(),
    code: String(doc.code ?? doc._id.toString().slice(-6).toUpperCase()),
    title: extractLocalizedString(doc.title ?? doc.name, 'vi', String(doc.code ?? 'Segment')),
    description: extractLocalizedString(doc.description, 'vi', ''),
    defaultDiscountPercent: Math.min(100, Math.max(0, Number(doc.defaultDiscountPercent ?? 0) || 0)),
    freeShipping: Boolean(doc.freeShipping),
    autoJoinCriteria: {
      minSpent,
      minOrders,
    },
    minSpent,
    minOrders,
    sort: Number(doc.sort ?? 0) || 0,
    active: typeof doc.active === 'boolean' ? doc.active : true,
  };
}
