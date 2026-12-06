import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type PurchaseOrderStatus = 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';

export interface PurchaseOrderLine {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  receivedQuantity: number;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrderDoc {
  _id: string;
  poCode: string;
  supplierId: string;
  supplierName: string;
  warehouseId: string;
  warehouseName: string;
  items: PurchaseOrderLine[];
  total: number;
  status: PurchaseOrderStatus;
  receivedAt: Date | null;
  note: string;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const poLineSchema = new Schema<PurchaseOrderLine>(
  {
    productId: { type: String, default: '' },
    sku: { type: String, default: '' },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const purchaseOrderSchema = new Schema<PurchaseOrderDoc>(
  {
    poCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    supplierId: { type: String, default: '' },
    supplierName: { type: String, required: true, trim: true },
    warehouseId: { type: String, default: '' },
    warehouseName: { type: String, default: '' },
    items: { type: [poLineSchema], default: [] },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'ordered', 'partial', 'received', 'cancelled'],
      default: 'ordered',
    },
    receivedAt: { type: Date, default: null },
    note: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'purchase_orders' }
);

purchaseOrderSchema.index({ status: 1, createdAt: -1 });
purchaseOrderSchema.index({ isDeleted: 1, createdAt: -1 });
purchaseOrderSchema.index({ isDeleted: 1, status: 1, createdAt: -1 });
purchaseOrderSchema.index({ supplierId: 1, createdAt: -1 });

export function getPurchaseOrderModel(conn: Connection): Model<PurchaseOrderDoc> {
  return (
    (conn.models.PurchaseOrder as Model<PurchaseOrderDoc> | undefined) ??
    conn.model<PurchaseOrderDoc>('PurchaseOrder', purchaseOrderSchema)
  );
}
