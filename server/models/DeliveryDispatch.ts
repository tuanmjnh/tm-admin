import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { DeliveryTimeSlot } from './DeliveryTrip';

export type DeliveryMode = 'internal' | 'hired_vehicle' | 'carrier';

export type DeliveryDispatchStatus =
  | 'unscheduled'
  | 'scheduled'
  | 'in_transit'
  | 'delivered'
  | 'rescheduled'
  | 'accepted'
  | 'cancelled';

export interface DeliveryDispatchLineDoc {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  spec: string;
  uom: string;
  quantity: number;
  deliveredQuantity: number;
}

export interface DeliveryDispatchActivityLogDoc {
  timestamp: Date;
  status: DeliveryDispatchStatus;
  actor: string;
  location: string;
  description: string;
}

export interface DeliveryDispatchDoc {
  _id: string;
  dispatchCode: string;
  orderId: string;
  orderCode: string;
  packageCode: string;
  investorName: string;
  tripId: string;
  tripCode: string;
  stopOrder: number;
  area: string;
  destinationName: string;
  deliveryAddress: string;
  recipientName: string;
  recipientPhone: string;
  installationNote: string;
  items: DeliveryDispatchLineDoc[];
  scheduledDate: string; // YYYY-MM-DD or ''
  timeSlot: DeliveryTimeSlot;
  deliveredAt: Date | null;
  driverStaffId: string;
  driverName: string;
  driverPhone: string;
  installerNames: string[];
  vehicleLabel: string;
  deliveryMode?: DeliveryMode;
  carrierCode?: string;
  carrierName?: string;
  trackingNumber?: string;
  shippingFee?: number;
  feePayer?: 'shop' | 'customer';
  feeNote?: string;
  status: DeliveryDispatchStatus;
  proofImages: string[];
  note: string;
  activityLogs: DeliveryDispatchActivityLogDoc[];
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const dispatchLineSchema = new Schema<DeliveryDispatchLineDoc>(
  {
    productId: { type: String, default: '', trim: true },
    sku: { type: String, default: '', trim: true, uppercase: true },
    variantSku: { type: String, default: '', trim: true, uppercase: true },
    productName: { type: String, required: true, trim: true },
    spec: { type: String, default: '', trim: true },
    uom: { type: String, default: '', trim: true },
    quantity: { type: Number, required: true, min: 1 },
    deliveredQuantity: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const dispatchActivityLogSchema = new Schema<DeliveryDispatchActivityLogDoc>(
  {
    timestamp: { type: Date, default: () => new Date() },
    status: {
      type: String,
      enum: [
        'unscheduled',
        'scheduled',
        'in_transit',
        'delivered',
        'rescheduled',
        'accepted',
        'cancelled',
      ],
      required: true,
    },
    actor: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const deliveryDispatchSchema = new Schema<DeliveryDispatchDoc>(
  {
    dispatchCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    orderId: { type: String, default: '', trim: true, index: true },
    orderCode: { type: String, default: '', trim: true, uppercase: true, index: true },
    packageCode: { type: String, default: '', trim: true },
    investorName: { type: String, default: '', trim: true },
    tripId: { type: String, default: '', trim: true, index: true },
    tripCode: { type: String, default: '', trim: true, uppercase: true },
    stopOrder: { type: Number, default: 0, min: 0 },
    area: { type: String, default: '', trim: true, index: true },
    destinationName: { type: String, required: true, trim: true },
    deliveryAddress: { type: String, default: '', trim: true },
    recipientName: { type: String, default: '', trim: true },
    recipientPhone: { type: String, default: '', trim: true },
    installationNote: { type: String, default: '', trim: true },
    items: { type: [dispatchLineSchema], default: [] },
    scheduledDate: { type: String, default: '', trim: true, index: true },
    timeSlot: {
      type: String,
      enum: ['morning', 'afternoon', 'evening', 'all_day'],
      default: 'all_day',
    },
    deliveredAt: { type: Date, default: null },
    driverStaffId: { type: String, default: '', trim: true, index: true },
    driverName: { type: String, default: '', trim: true },
    driverPhone: { type: String, default: '', trim: true },
    installerNames: { type: [String], default: [] },
    vehicleLabel: { type: String, default: '', trim: true },
    deliveryMode: {
      type: String,
      enum: ['internal', 'hired_vehicle', 'carrier'],
      default: 'internal',
    },
    carrierCode: { type: String, default: 'internal', trim: true, lowercase: true },
    carrierName: { type: String, default: '', trim: true },
    trackingNumber: { type: String, default: '', trim: true, index: true },
    shippingFee: { type: Number, default: 0, min: 0 },
    feePayer: { type: String, enum: ['shop', 'customer'], default: 'shop' },
    feeNote: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: [
        'unscheduled',
        'scheduled',
        'in_transit',
        'delivered',
        'rescheduled',
        'accepted',
        'cancelled',
      ],
      default: 'unscheduled',
      index: true,
    },
    proofImages: { type: [String], default: [] },
    note: { type: String, default: '', trim: true },
    activityLogs: { type: [dispatchActivityLogSchema], default: [] },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'delivery_dispatches' }
);

deliveryDispatchSchema.index({ orderId: 1, status: 1 });
deliveryDispatchSchema.index({ tripId: 1, stopOrder: 1 });
deliveryDispatchSchema.index({ scheduledDate: 1, status: 1 });
deliveryDispatchSchema.index({ area: 1, scheduledDate: 1 });
deliveryDispatchSchema.index({ packageCode: 1, scheduledDate: 1 });
deliveryDispatchSchema.index({ status: 1, createdAt: -1 });

export function getDeliveryDispatchModel(conn: Connection): Model<DeliveryDispatchDoc> {
  return (
    (conn.models.DeliveryDispatch as Model<DeliveryDispatchDoc> | undefined) ??
    conn.model<DeliveryDispatchDoc>('DeliveryDispatch', deliveryDispatchSchema)
  );
}

function formatDateTime(d: Date | string | undefined | null): string {
  if (!d) return '';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function serializeDeliveryDispatch(
  doc: DeliveryDispatchDoc & { _id: { toString: () => string } }
) {
  const items = Array.isArray(doc.items)
    ? doc.items.map((line) => ({
        productId: line.productId ?? '',
        sku: line.sku ?? '',
        variantSku: line.variantSku ?? '',
        productName: line.productName ?? '',
        spec: line.spec ?? '',
        uom: line.uom ?? '',
        quantity: Number(line.quantity ?? 0),
        deliveredQuantity: Number(line.deliveredQuantity ?? 0),
      }))
    : [];
  const totalQuantity = items.reduce((sum, l) => sum + l.quantity, 0);
  const totalDelivered = items.reduce((sum, l) => sum + l.deliveredQuantity, 0);

  return {
    id: doc._id.toString(),
    dispatchCode: doc.dispatchCode,
    orderId: doc.orderId ?? '',
    orderCode: doc.orderCode ?? '',
    packageCode: doc.packageCode ?? '',
    investorName: doc.investorName ?? '',
    tripId: doc.tripId ?? '',
    tripCode: doc.tripCode ?? '',
    stopOrder: Number(doc.stopOrder ?? 0),
    area: doc.area ?? '',
    destinationName: doc.destinationName ?? '',
    deliveryAddress: doc.deliveryAddress ?? '',
    recipientName: doc.recipientName ?? '',
    recipientPhone: doc.recipientPhone ?? '',
    installationNote: doc.installationNote ?? '',
    items,
    totalQuantity,
    totalDelivered,
    scheduledDate: doc.scheduledDate ?? '',
    timeSlot: (doc.timeSlot ?? 'all_day') as DeliveryTimeSlot,
    deliveredAt: doc.deliveredAt ? new Date(doc.deliveredAt).toISOString() : null,
    deliveredAtLabel: formatDateTime(doc.deliveredAt),
    driverStaffId: doc.driverStaffId ?? '',
    driverName: doc.driverName ?? '',
    driverPhone: doc.driverPhone ?? '',
    installerNames: Array.isArray(doc.installerNames) ? doc.installerNames : [],
    vehicleLabel: doc.vehicleLabel ?? '',
    deliveryMode: (doc.deliveryMode ?? 'internal') as DeliveryMode,
    carrierCode: doc.carrierCode ?? 'internal',
    carrierName: doc.carrierName ?? '',
    trackingNumber: doc.trackingNumber ?? '',
    shippingFee: Number(doc.shippingFee ?? 0),
    feePayer: (doc.feePayer ?? 'shop') as 'shop' | 'customer',
    feeNote: doc.feeNote ?? '',
    status: (doc.status ?? 'unscheduled') as DeliveryDispatchStatus,
    proofImages: Array.isArray(doc.proofImages) ? doc.proofImages : [],
    note: doc.note ?? '',
    activityLogs: (doc.activityLogs ?? []).map((l) => ({
      timestamp: l.timestamp ? new Date(l.timestamp).toISOString() : '',
      timeLabel: formatDateTime(l.timestamp),
      status: l.status,
      actor: l.actor ?? '',
      location: l.location ?? '',
      description: l.description ?? '',
    })),
    createdAt: formatDateTime(doc.createdAt),
    updatedAt: formatDateTime(doc.updatedAt),
  };
}
