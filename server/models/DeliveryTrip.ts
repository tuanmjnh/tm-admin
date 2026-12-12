import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type DeliveryTimeSlot = 'morning' | 'afternoon' | 'evening' | 'all_day';

export type DeliveryTripStatus =
  | 'planned'
  | 'dispatched'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export interface DeliveryTripDoc {
  _id: string;
  tripCode: string;
  title: string;
  scheduledDate: string; // YYYY-MM-DD
  timeSlot: DeliveryTimeSlot;
  area: string;
  driverStaffId: string;
  driverName: string;
  driverPhone: string;
  installerStaffIds: string[];
  installerNames: string[];
  vehicleLabel: string;
  status: DeliveryTripStatus;
  note: string;
  createdAt: Date;
  updatedAt: Date;
}

const deliveryTripSchema = new Schema<DeliveryTripDoc>(
  {
    tripCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    title: { type: String, required: true, trim: true },
    scheduledDate: { type: String, required: true, trim: true, index: true },
    timeSlot: {
      type: String,
      enum: ['morning', 'afternoon', 'evening', 'all_day'],
      default: 'all_day',
    },
    area: { type: String, default: '', trim: true, index: true },
    driverStaffId: { type: String, default: '', trim: true, index: true },
    driverName: { type: String, default: '', trim: true },
    driverPhone: { type: String, default: '', trim: true },
    installerStaffIds: { type: [String], default: [] },
    installerNames: { type: [String], default: [] },
    vehicleLabel: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['planned', 'dispatched', 'in_progress', 'completed', 'cancelled'],
      default: 'planned',
      index: true,
    },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'delivery_trips' }
);

deliveryTripSchema.index({ scheduledDate: -1, status: 1 });
deliveryTripSchema.index({ driverStaffId: 1, scheduledDate: -1 });
deliveryTripSchema.index({ status: 1, createdAt: -1 });

export function getDeliveryTripModel(conn: Connection): Model<DeliveryTripDoc> {
  return (
    (conn.models.DeliveryTrip as Model<DeliveryTripDoc> | undefined) ??
    conn.model<DeliveryTripDoc>('DeliveryTrip', deliveryTripSchema)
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

export interface DeliveryTripStopSummary {
  totalStops: number;
  completedStops: number;
  totalUnits: number;
}

export function serializeDeliveryTrip(
  doc: DeliveryTripDoc & { _id: { toString: () => string } },
  summary?: DeliveryTripStopSummary
) {
  return {
    id: doc._id.toString(),
    tripCode: doc.tripCode,
    title: doc.title,
    scheduledDate: doc.scheduledDate ?? '',
    timeSlot: (doc.timeSlot ?? 'all_day') as DeliveryTimeSlot,
    area: doc.area ?? '',
    driverStaffId: doc.driverStaffId ?? '',
    driverName: doc.driverName ?? '',
    driverPhone: doc.driverPhone ?? '',
    installerStaffIds: Array.isArray(doc.installerStaffIds) ? doc.installerStaffIds : [],
    installerNames: Array.isArray(doc.installerNames) ? doc.installerNames : [],
    vehicleLabel: doc.vehicleLabel ?? '',
    status: (doc.status ?? 'planned') as DeliveryTripStatus,
    note: doc.note ?? '',
    stopCount: summary?.totalStops ?? 0,
    completedStopCount: summary?.completedStops ?? 0,
    totalUnits: summary?.totalUnits ?? 0,
    createdAt: formatDateTime(doc.createdAt),
    updatedAt: formatDateTime(doc.updatedAt),
  };
}
