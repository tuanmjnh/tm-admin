import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type PromotionDiscountType = 'percent' | 'fixed' | 'free_shipping';
export type PromotionChannel = 'all' | 'pos' | 'website' | 'wholesale';
export type PromotionStatus = 'active' | 'scheduled' | 'paused' | 'expired';

export interface PromotionDoc {
  code: string;
  name: string;
  discountType: PromotionDiscountType;
  discountValue: number;
  maxDiscount: number;
  minOrderValue: number;
  channel: PromotionChannel;
  maxUses: number;
  usedCount: number;
  startsAt: string;
  endsAt: string;
  status: PromotionStatus;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const promotionSchema = new Schema<PromotionDoc>(
  {
    code: { type: String, required: true, trim: true, uppercase: true, unique: true },
    name: { type: String, required: true, trim: true },
    discountType: {
      type: String,
      enum: ['percent', 'fixed', 'free_shipping'],
      default: 'percent',
    },
    discountValue: { type: Number, default: 0, min: 0 },
    maxDiscount: { type: Number, default: 0, min: 0 },
    minOrderValue: { type: Number, default: 0, min: 0 },
    channel: {
      type: String,
      enum: ['all', 'pos', 'website', 'wholesale'],
      default: 'all',
    },
    maxUses: { type: Number, default: 100, min: 0 },
    usedCount: { type: Number, default: 0, min: 0 },
    startsAt: { type: String, default: '' },
    endsAt: { type: String, default: '' },
    status: {
      type: String,
      enum: ['active', 'scheduled', 'paused', 'expired'],
      default: 'active',
      index: true,
    },
    note: { type: String, default: '', trim: true },
  },
  {
    timestamps: true,
    collection: 'promotions',
  }
);

export function getPromotionModel(conn: Connection): Model<PromotionDoc> {
  return (
    (conn.models.Promotion as Model<PromotionDoc>) ||
    conn.model<PromotionDoc>('Promotion', promotionSchema)
  );
}

export function serializePromotion(
  doc: PromotionDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    code: doc.code,
    name: doc.name,
    discountType: doc.discountType ?? 'percent',
    discountValue: doc.discountValue ?? 0,
    maxDiscount: doc.maxDiscount ?? 0,
    minOrderValue: doc.minOrderValue ?? 0,
    channel: doc.channel ?? 'all',
    maxUses: doc.maxUses ?? 0,
    usedCount: doc.usedCount ?? 0,
    startsAt: doc.startsAt ?? '',
    endsAt: doc.endsAt ?? '',
    status: doc.status ?? 'active',
    note: doc.note ?? '',
  };
}
