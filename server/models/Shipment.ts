import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type ShipmentStatus =
  | 'draft'
  | 'ready_to_pick'
  | 'picking'
  | 'picked'
  | 'delivering'
  | 'delivered'
  | 'delivery_failed'
  | 'returning'
  | 'returned'
  | 'cancelled';

export interface ShipmentTrackingLog {
  timestamp: Date;
  status: ShipmentStatus;
  rawStatus: string;
  location: string;
  description: string;
  source: 'manual' | 'webhook';
}

export interface ShipmentLineDoc {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
}

export interface ShipmentDoc {
  _id: string;
  code: string;
  orderId: string;
  orderCode: string;
  carrierCode: string;
  carrierName: string;
  trackingNumber: string;
  status: ShipmentStatus;
  customerName: string;
  customerPhone: string;
  shippingAddress: string;
  weight: number;
  codAmount: number;
  shippingFee: number;
  payer: 'shop' | 'customer';
  note: string;
  items?: ShipmentLineDoc[];
  trackingLogs: ShipmentTrackingLog[];
  lastWebhookDigest: string;
  createdAt: Date;
  updatedAt: Date;
}

const trackingLogSchema = new Schema<ShipmentTrackingLog>(
  {
    timestamp: { type: Date, default: () => new Date() },
    status: {
      type: String,
      enum: [
        'draft',
        'ready_to_pick',
        'picking',
        'picked',
        'delivering',
        'delivered',
        'delivery_failed',
        'returning',
        'returned',
        'cancelled',
      ],
      required: true,
    },
    rawStatus: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    source: { type: String, enum: ['manual', 'webhook'], default: 'manual' },
  },
  { _id: false }
);

const shipmentSchema = new Schema<ShipmentDoc>(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    orderId: { type: String, default: '', index: true },
    orderCode: { type: String, required: true, trim: true, uppercase: true, index: true },
    carrierCode: { type: String, required: true, trim: true, lowercase: true, index: true },
    carrierName: { type: String, default: '', trim: true },
    trackingNumber: { type: String, default: '', trim: true, index: true },
    status: {
      type: String,
      enum: [
        'draft',
        'ready_to_pick',
        'picking',
        'picked',
        'delivering',
        'delivered',
        'delivery_failed',
        'returning',
        'returned',
        'cancelled',
      ],
      default: 'ready_to_pick',
      index: true,
    },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, default: '', trim: true },
    shippingAddress: { type: String, default: '', trim: true },
    weight: { type: Number, default: 500, min: 1 },
    codAmount: { type: Number, default: 0, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    payer: { type: String, enum: ['shop', 'customer'], default: 'shop' },
    note: { type: String, default: '', trim: true },
    items: {
      type: [
        new Schema<ShipmentLineDoc>(
          {
            productId: { type: String, default: '', trim: true },
            sku: { type: String, default: '', trim: true, uppercase: true },
            variantSku: { type: String, default: '', trim: true, uppercase: true },
            productName: { type: String, required: true, trim: true },
            quantity: { type: Number, required: true, min: 1 },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    trackingLogs: { type: [trackingLogSchema], default: [] },
    lastWebhookDigest: { type: String, default: '' },
  },
  { timestamps: true, collection: 'shipments' }
);

shipmentSchema.index({ carrierCode: 1, trackingNumber: 1 });
shipmentSchema.index({ status: 1, createdAt: -1 });

export function getShipmentModel(conn: Connection): Model<ShipmentDoc> {
  return (
    (conn.models.Shipment as Model<ShipmentDoc> | undefined) ??
    conn.model<ShipmentDoc>('Shipment', shipmentSchema)
  );
}

function formatDateTime(d: Date | string | undefined): string {
  const date = d ? new Date(d) : new Date();
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function serializeShipment(doc: ShipmentDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    code: doc.code,
    orderId: doc.orderId ?? '',
    orderCode: doc.orderCode,
    carrierCode: doc.carrierCode,
    carrierName: doc.carrierName || doc.carrierCode.toUpperCase(),
    trackingNumber: doc.trackingNumber ?? '',
    status: doc.status,
    customerName: doc.customerName,
    customerPhone: doc.customerPhone ?? '',
    shippingAddress: doc.shippingAddress ?? '',
    weight: doc.weight ?? 500,
    codAmount: doc.codAmount ?? 0,
    shippingFee: doc.shippingFee ?? 0,
    payer: doc.payer ?? 'shop',
    note: doc.note ?? '',
    items: Array.isArray(doc.items)
      ? doc.items.map((line) => ({
          productId: line.productId ?? '',
          sku: line.sku ?? '',
          variantSku: line.variantSku ?? '',
          productName: line.productName ?? '',
          quantity: Number(line.quantity ?? 0),
        }))
      : [],
    trackingLogs: (doc.trackingLogs ?? []).map((l) => ({
      timestamp: l.timestamp ? new Date(l.timestamp).toISOString() : '',
      timeLabel: formatDateTime(l.timestamp),
      status: l.status,
      rawStatus: l.rawStatus ?? '',
      location: l.location ?? '',
      description: l.description ?? '',
      source: l.source ?? 'manual',
    })),
    createdAt: formatDateTime(doc.createdAt),
    updatedAt: formatDateTime(doc.updatedAt),
  };
}
