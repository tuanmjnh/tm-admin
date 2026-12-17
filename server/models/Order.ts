import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface OrderItemDoc {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type OrderType = 'retail' | 'wholesale' | 'project_tender';
export type OrderDeliveryMode = 'delivery' | 'at_counter';
export type OrderPaymentMethod = 'cash' | 'bank_transfer' | 'card' | 'cod';

export interface OrderShippingAddressDoc {
  recipientName?: string;
  phone?: string;
  street?: string;
  ward?: string;
  district?: string;
  city?: string;
  country?: string;
}

export interface OrderDoc {
  orderCode: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  channel: 'pos' | 'website' | 'wholesale';
  orderType?: OrderType;
  packageCode?: string;
  investorName?: string;
  receivingUnit?: string;
  dueDate?: string;
  vatRate?: number;
  linkedPurchaseOrderIds?: string[];
  warehouseId?: string;
  warehouseName?: string;
  deliveryMode?: OrderDeliveryMode;
  shippingFee?: number;
  shippingAddress?: OrderShippingAddressDoc;
  paymentMethod?: OrderPaymentMethod;
  bankInfo?: string;
  items: OrderItemDoc[];
  subtotal: number;
  discount: number;
  loyaltyPointsUsed?: number;
  loyaltyPointsEarned?: number;
  total: number;
  paidAmount: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  status: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
  note: string;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<OrderItemDoc>(
  {
    productId: { type: String, default: '' },
    sku: { type: String, default: '' },
    variantSku: { type: String, default: '', trim: true, uppercase: true },
    productName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderShippingAddressSchema = new Schema<OrderShippingAddressDoc>(
  {
    recipientName: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    street: { type: String, default: '', trim: true },
    ward: { type: String, default: '', trim: true },
    district: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    country: { type: String, default: 'Vietnam', trim: true },
  },
  { _id: false }
);

const orderSchema = new Schema<OrderDoc>(
  {
    orderCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    customerId: { type: String, default: '', trim: true, index: true },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, default: '', trim: true },
    customerEmail: { type: String, default: '', trim: true },
    channel: { type: String, enum: ['pos', 'website', 'wholesale'], default: 'pos' },
    orderType: {
      type: String,
      enum: ['retail', 'wholesale', 'project_tender'],
      default: 'retail',
      index: true,
    },
    packageCode: { type: String, default: '', trim: true },
    investorName: { type: String, default: '', trim: true },
    receivingUnit: { type: String, default: '', trim: true },
    dueDate: { type: String, default: '', trim: true },
    vatRate: { type: Number, min: 0, max: 100, default: 0 },
    linkedPurchaseOrderIds: { type: [String], default: [] },
    warehouseId: { type: String, default: '', trim: true },
    warehouseName: { type: String, default: '', trim: true },
    deliveryMode: {
      type: String,
      enum: ['delivery', 'at_counter'],
      default: 'delivery',
    },
    shippingFee: { type: Number, min: 0, default: 0 },
    shippingAddress: { type: orderShippingAddressSchema, default: undefined },
    paymentMethod: {
      type: String,
      enum: ['cash', 'bank_transfer', 'card', 'cod'],
      default: 'cash',
    },
    bankInfo: { type: String, default: '', trim: true },
    items: { type: [orderItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0, default: 0 },
    discount: { type: Number, min: 0, default: 0 },
    loyaltyPointsUsed: { type: Number, min: 0, default: 0 },
    loyaltyPointsEarned: { type: Number, min: 0, default: 0 },
    total: { type: Number, required: true, min: 0, default: 0 },
    paidAmount: { type: Number, min: 0, default: 0 },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'partial', 'paid', 'refunded'],
      default: 'unpaid',
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'shipping', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    note: { type: String, default: '' },
    idempotencyKey: { type: String, trim: true, default: undefined },
  },
  {
    timestamps: true,
    collection: 'orders',
  }
);

orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ channel: 1, createdAt: -1 });
orderSchema.index({ orderType: 1, createdAt: -1 });
orderSchema.index({ warehouseId: 1, createdAt: -1 });
orderSchema.index({ packageCode: 1 }, { sparse: true });
orderSchema.index({ customerEmail: 1, createdAt: -1 });
orderSchema.index({ 'items.productId': 1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ customerPhone: 1 }, { sparse: true });
orderSchema.index({ total: -1 });
orderSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

export function getOrderModel(conn: Connection): Model<OrderDoc> {
  return (conn.models.Order as Model<OrderDoc>) || conn.model<OrderDoc>('Order', orderSchema);
}
