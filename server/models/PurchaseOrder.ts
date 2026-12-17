import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type PurchaseOrderStatus = 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';

export interface PurchaseOrderLine {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  receivedQuantity: number;
  rejectedQuantity?: number;
  rejectNote?: string;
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
  linkedOrderId?: string;
  linkedOrderCode?: string;
  packageCode?: string;
  orderedDate?: string;
  expectedDeliveryDate?: string;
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
    variantSku: { type: String, default: '', trim: true, uppercase: true },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    rejectedQuantity: { type: Number, default: 0, min: 0 },
    rejectNote: { type: String, default: '', trim: true },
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
    linkedOrderId: { type: String, default: '', trim: true },
    linkedOrderCode: { type: String, default: '', trim: true, uppercase: true },
    packageCode: { type: String, default: '', trim: true },
    orderedDate: { type: String, default: '', trim: true },
    expectedDeliveryDate: { type: String, default: '', trim: true },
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
purchaseOrderSchema.index({ warehouseId: 1, createdAt: -1 });
purchaseOrderSchema.index({ packageCode: 1, createdAt: -1 }, { sparse: true });
purchaseOrderSchema.index({ linkedOrderId: 1, createdAt: -1 }, { sparse: true });

export function getPurchaseOrderModel(conn: Connection): Model<PurchaseOrderDoc> {
  return (
    (conn.models.PurchaseOrder as Model<PurchaseOrderDoc> | undefined) ??
    conn.model<PurchaseOrderDoc>('PurchaseOrder', purchaseOrderSchema)
  );
}
