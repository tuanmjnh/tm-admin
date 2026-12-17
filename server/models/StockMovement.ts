import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type StockMovementType = 'import' | 'export' | 'transfer' | 'adjust';

export interface StockMovementDoc {
  movementCode: string;
  type: StockMovementType;
  productId: string;
  productSku: string;
  variantSku?: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  toWarehouseId: string;
  toWarehouseName: string;
  quantityDelta: number;
  balanceAfter: number;
  referenceCode: string;
  note: string;
  actor: string;
  createdAt: Date;
  updatedAt: Date;
}

const stockMovementSchema = new Schema<StockMovementDoc>(
  {
    movementCode: { type: String, required: true, trim: true, index: true },
    type: {
      type: String,
      enum: ['import', 'export', 'transfer', 'adjust'],
      required: true,
      index: true,
    },
    productId: { type: String, required: true, index: true },
    productSku: { type: String, default: '', trim: true },
    variantSku: { type: String, default: '', trim: true, uppercase: true },
    productName: { type: String, required: true, trim: true },
    warehouseId: { type: String, required: true, index: true },
    warehouseName: { type: String, required: true, trim: true },
    toWarehouseId: { type: String, default: '' },
    toWarehouseName: { type: String, default: '', trim: true },
    quantityDelta: { type: Number, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
    referenceCode: { type: String, default: '', trim: true },
    note: { type: String, default: '', trim: true },
    actor: { type: String, default: 'Minh Tuấn', trim: true },
  },
  {
    timestamps: true,
    collection: 'stock_movements',
  }
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ type: 1, createdAt: -1 });
stockMovementSchema.index({ warehouseId: 1, createdAt: -1 });
stockMovementSchema.index({ productId: 1, warehouseId: 1, createdAt: -1 });
stockMovementSchema.index({ productId: 1, variantSku: 1, warehouseId: 1, createdAt: -1 });
stockMovementSchema.index({ productSku: 1, createdAt: -1 });
stockMovementSchema.index({ referenceCode: 1 });

export function getStockMovementModel(conn: Connection): Model<StockMovementDoc> {
  return (
    (conn.models.StockMovement as Model<StockMovementDoc>) ||
    conn.model<StockMovementDoc>('StockMovement', stockMovementSchema)
  );
}

function formatDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function serializeStockMovement(
  doc: StockMovementDoc & { _id: { toString: () => string } }
) {
  return {
    id: doc._id.toString(),
    movementCode: doc.movementCode,
    type: doc.type,
    productId: doc.productId,
    productSku: doc.productSku ?? '',
    variantSku: doc.variantSku ?? '',
    productName: doc.productName,
    warehouseId: doc.warehouseId,
    warehouseName: doc.warehouseName,
    toWarehouseId: doc.toWarehouseId ?? '',
    toWarehouseName: doc.toWarehouseName ?? '',
    quantityDelta: doc.quantityDelta,
    balanceAfter: doc.balanceAfter,
    referenceCode: doc.referenceCode ?? '',
    note: doc.note ?? '',
    actor: doc.actor || 'Minh Tuấn',
    createdAt: doc.createdAt ? formatDateTime(new Date(doc.createdAt)) : '',
  };
}
