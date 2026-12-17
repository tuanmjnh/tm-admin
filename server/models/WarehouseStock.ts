import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface WarehouseStockDoc {
  _id: string;
  productId: string;
  variantSku: string;
  sku: string;
  warehouseId: string;
  warehouseName: string;
  onHand: number;
  reserved: number;
  lowStockThreshold: number;
  createdAt: Date;
  updatedAt: Date;
}

const warehouseStockSchema = new Schema<WarehouseStockDoc>(
  {
    productId: { type: String, required: true, trim: true, index: true },
    variantSku: { type: String, default: '', trim: true, uppercase: true },
    sku: { type: String, default: '', trim: true, uppercase: true, index: true },
    warehouseId: { type: String, required: true, trim: true, index: true },
    warehouseName: { type: String, default: '', trim: true },
    onHand: { type: Number, required: true, default: 0, min: 0 },
    reserved: { type: Number, required: true, default: 0, min: 0 },
    lowStockThreshold: { type: Number, default: 10, min: 0 },
  },
  {
    timestamps: true,
    collection: 'warehouse_stocks',
  }
);

warehouseStockSchema.index(
  { productId: 1, variantSku: 1, warehouseId: 1 },
  { unique: true }
);
warehouseStockSchema.index({ warehouseId: 1, onHand: 1 });
warehouseStockSchema.index({ productId: 1, warehouseId: 1 });

export function getWarehouseStockModel(conn: Connection): Model<WarehouseStockDoc> {
  return (
    (conn.models.WarehouseStock as Model<WarehouseStockDoc> | undefined) ??
    conn.model<WarehouseStockDoc>('WarehouseStock', warehouseStockSchema)
  );
}
