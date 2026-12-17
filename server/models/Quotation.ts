import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import { extractLocalizedString } from '@/server/db/legacyCompat';

export type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'converted';

export interface QuotationLineDoc {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  uom: string;
  thumbnail: string;
  costPrice: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  note: string;
}

export interface QuotationDoc {
  code: string;
  title: string;
  version: number;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  hubUserId: string;
  channel: 'admin' | 'portal';
  orderType?: 'retail' | 'wholesale' | 'project_tender';
  packageCode?: string;
  investorName?: string;
  receivingUnit?: string;
  vatRate?: number;
  status: QuotationStatus;
  validUntil: Date | null;
  warehouseId: string;
  convertedOrderId: string;
  convertedOrderCode: string;
  convertedAt: Date | null;
  items: QuotationLineDoc[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  estimatedCost: number;
  estimatedProfit: number;
  customerNote: string;
  adminNote: string;
  internalNote: string;
  createdBy: string;
  isDeleted: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const quotationLineSchema = new Schema<QuotationLineDoc>(
  {
    productId: { type: String, default: '' },
    sku: { type: String, default: '', trim: true },
    variantSku: { type: String, default: '', trim: true, uppercase: true },
    productName: { type: String, required: true, trim: true },
    uom: { type: String, default: '', trim: true },
    thumbnail: { type: String, default: '', trim: true },
    costPrice: { type: Number, min: 0, default: 0 },
    unitPrice: { type: Number, min: 0, default: 0 },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    lineTotal: { type: Number, min: 0, default: 0 },
    note: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const quotationSchema = new Schema<QuotationDoc>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, default: '', trim: true },
    version: { type: Number, default: 1, min: 1 },
    customerId: { type: String, default: '', index: true },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, default: '', trim: true },
    customerEmail: { type: String, default: '', trim: true, lowercase: true },
    hubUserId: { type: String, default: '', index: true },
    channel: { type: String, enum: ['admin', 'portal'], default: 'admin' },
    orderType: {
      type: String,
      enum: ['retail', 'wholesale', 'project_tender'],
      default: 'wholesale',
    },
    packageCode: { type: String, default: '', trim: true },
    investorName: { type: String, default: '', trim: true },
    receivingUnit: { type: String, default: '', trim: true },
    vatRate: { type: Number, min: 0, max: 100, default: 0 },
    status: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'],
      default: 'draft',
      index: true,
    },
    validUntil: { type: Date, default: null },
    warehouseId: { type: String, default: '' },
    convertedOrderId: { type: String, default: '' },
    convertedOrderCode: { type: String, default: '' },
    convertedAt: { type: Date, default: null },
    items: { type: [quotationLineSchema], default: [] },
    subtotal: { type: Number, min: 0, default: 0 },
    discount: { type: Number, min: 0, default: 0 },
    shippingFee: { type: Number, min: 0, default: 0 },
    total: { type: Number, min: 0, default: 0 },
    estimatedCost: { type: Number, min: 0, default: 0 },
    estimatedProfit: { type: Number, default: 0 },
    customerNote: { type: String, default: '' },
    adminNote: { type: String, default: '' },
    internalNote: { type: String, default: '' },
    createdBy: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  {
    timestamps: true,
    collection: 'quotations',
  }
);

quotationSchema.index({ isDeleted: 1, createdAt: -1 });
quotationSchema.index({ isDeleted: 1, status: 1, createdAt: -1 });
quotationSchema.index({ status: 1, createdAt: -1 });
quotationSchema.index({ customerEmail: 1, createdAt: -1 });
quotationSchema.index({ warehouseId: 1, createdAt: -1 });
quotationSchema.index({ validUntil: 1, status: 1 });
quotationSchema.index({ packageCode: 1 }, { sparse: true });

export function getQuotationModel(conn: Connection): Model<QuotationDoc> {
  return (
    (conn.models.Quotation as Model<QuotationDoc> | undefined) ??
    conn.model<QuotationDoc>('Quotation', quotationSchema)
  );
}

function formatDate(d: unknown): string {
  if (!d) return '';
  const date = typeof d === 'number' ? new Date(d) : new Date(String(d));
  if (Number.isNaN(date.getTime())) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatIsoDate(d: unknown): string {
  if (!d) return '';
  const date = typeof d === 'number' ? new Date(d) : new Date(String(d));
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function normalizeStatus(raw: unknown): QuotationStatus {
  const s = typeof raw === 'string' ? raw.toLowerCase().trim() : '';
  if (s === 'sent' || s === 'pending' || s === 'quoted') return 'sent';
  if (s === 'accepted' || s === 'approved') return 'accepted';
  if (s === 'rejected' || s === 'declined' || s === 'cancelled') return 'rejected';
  if (s === 'expired') return 'expired';
  if (s === 'converted' || s === 'ordered') return 'converted';
  return 'draft';
}

export function serializeQuotation(
  doc: Record<string, unknown> & { _id: { toString: () => string } },
  options?: { portalSafe?: boolean }
) {
  const rawItems = Array.isArray(doc.items) ? (doc.items as Array<Record<string, unknown>>) : [];
  const items = rawItems.map((it) => {
    const qty = Math.max(1, Number(it.quantity ?? 1) || 1);
    const unitPrice = Number(it.unitPrice ?? it.quotedPrice ?? it.basePrice ?? 0) || 0;
    const costPrice = Number(it.costPrice ?? it.importPrice ?? 0) || 0;
    const lineTotal = Number(it.lineTotal ?? 0) || qty * unitPrice;
    const base = {
      productId: String(it.productId ?? it.itemId ?? ''),
      sku: String(it.sku ?? ''),
      variantSku: String(it.variantSku ?? ''),
      productName: extractLocalizedString(it.productName ?? it.itemName ?? it.title, 'vi', 'Sản phẩm'),
      uom: String(it.uom ?? ''),
      thumbnail: String(it.thumbnail ?? ''),
      unitPrice,
      quantity: qty,
      lineTotal,
      note: String(it.note ?? ''),
    };
    if (options?.portalSafe) return base;
    return { ...base, costPrice };
  });

  const subtotal = Number(doc.subtotal ?? doc.itemsPrice ?? 0) || items.reduce((s, i) => s + i.lineTotal, 0);
  const discount = Number(doc.discount ?? doc.discountAmount ?? 0) || 0;
  const shippingFee = Number(doc.shippingFee ?? 0) || 0;
  const total = Number(doc.total ?? doc.totalAmount ?? 0) || Math.max(0, subtotal - discount + shippingFee);
  const estimatedCost = Number(doc.estimatedCost ?? 0) || 0;
  const estimatedProfit = Number(doc.estimatedProfit ?? total - estimatedCost) || 0;

  const shippingAddr =
    doc.shippingAddress && typeof doc.shippingAddress === 'object'
      ? (doc.shippingAddress as Record<string, unknown>)
      : {};

  const resolvedCode = String(doc.code ?? doc._id.toString().slice(-6).toUpperCase());
  const resolvedCustomerNote = String(doc.customerNote ?? doc.note ?? '');
  const resolvedValidUntil = formatIsoDate(doc.validUntil);
  const resolvedConvertedAt = formatDate(doc.convertedAt);

  const base = {
    id: doc._id.toString(),
    code: resolvedCode,
    quotationCode: resolvedCode,
    title: String(doc.title ?? '').trim(),
    version: Number(doc.version ?? 1) || 1,
    customerId: doc.customerId ? String(doc.customerId) : '',
    customerName:
      String(doc.customerName ?? '').trim() ||
      String(shippingAddr.fullName ?? '').trim() ||
      'Khách hàng',
    customerPhone: String(doc.customerPhone ?? shippingAddr.phone ?? ''),
    customerEmail: String(doc.customerEmail ?? ''),
    hubUserId: String(doc.hubUserId ?? ''),
    channel: doc.channel === 'portal' ? ('portal' as const) : ('admin' as const),
    orderType:
      doc.orderType === 'retail' || doc.orderType === 'project_tender'
        ? doc.orderType
        : ('wholesale' as const),
    packageCode: String(doc.packageCode ?? ''),
    investorName: String(doc.investorName ?? ''),
    receivingUnit: String(doc.receivingUnit ?? ''),
    vatRate:
      typeof doc.vatRate === 'number' && Number.isFinite(doc.vatRate)
        ? Math.min(100, Math.max(0, doc.vatRate))
        : 0,
    status: normalizeStatus(doc.status),
    validUntil: resolvedValidUntil || null,
    validUntilLabel: formatDate(doc.validUntil),
    warehouseId: doc.warehouseId ? String(doc.warehouseId) : '',
    convertedOrderId: doc.convertedOrderId ? String(doc.convertedOrderId) : '',
    convertedOrderCode: String(doc.convertedOrderCode ?? ''),
    convertedAt: resolvedConvertedAt || null,
    items,
    subtotal,
    discount,
    shippingFee,
    total,
    note: resolvedCustomerNote,
    customerNote: resolvedCustomerNote,
    adminNote: String(doc.adminNote ?? ''),
    createdBy: String(doc.createdBy ?? ''),
    createdAt: formatDate(doc.createdAt),
  };

  if (options?.portalSafe) {
    return base;
  }

  return {
    ...base,
    estimatedCost,
    estimatedProfit,
    internalNote: String(doc.internalNote ?? ''),
  };
}
