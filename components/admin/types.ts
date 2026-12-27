import type { LocalizedText } from '@/lib/i18n/messages';
import type { EditorEngine } from '@/components/tm-ui/types';

export interface CategoryItem {
  id: string;
  name: LocalizedText;
  slug: LocalizedText;
  description?: LocalizedText;
  thumbnail?: string;
  type: 'post' | 'product';
  parentId: string | null;
  sortOrder: number;
  active: boolean;
  itemsCount?: number;
  updatedAt?: string;
}

export interface ProductAttributeItem {
  k: string;
  v: string;
  g?: string;
}

export interface ProductOptionItem {
  title: string;
  code: string;
  values: string[];
}

export interface ProductVariantItem {
  sku: string;
  barcode?: string;
  label: string;
  attributes: Array<{ k: string; v: string }>;
  price: number;
  compareAtPrice: number;
  costPrice: number;
  stock: number;
  thumbnail?: string;
}

export interface ProductSeoData {
  metaTitle: LocalizedText;
  metaDescription: LocalizedText;
  keywords: string[];
}

export interface ProductModel3DItem {
  url: string;
  format: 'glb' | 'gltf';
  posterUrl: string;
  usdzUrl?: string;
  assetId?: string;
  posterAssetId?: string;
  usdzAssetId?: string;
  autoRotate: boolean;
  cameraControls: boolean;
  autoPlayAnimation: boolean;
  fileSizeBytes?: number;
  checksum?: string;
}

export interface ProductShippingData {
  weight?: number;
  length?: number;
  width?: number;
  height?: number;
}

export interface ProductItem {
  id: string;
  sku: string;
  barcode?: string;
  uom?: string;
  productType?: 'simple' | 'variable';
  name: LocalizedText;
  slug: LocalizedText;
  description: LocalizedText;
  categoryId: string;
  categoryName: string;
  price: number;
  compareAtPrice: number;
  costPrice?: number;
  lastImportPrice?: number;
  stock: number;
  lowStockThreshold: number;
  manageStock?: boolean;
  hasImei?: boolean;
  shipping?: ProductShippingData;
  thumbnail?: string;
  gallery?: string[];
  prices?: Array<{ k: string; v: number }>;
  model3d?: ProductModel3DItem | null;
  tags?: string[];
  attributes?: ProductAttributeItem[];
  options?: ProductOptionItem[];
  variants?: ProductVariantItem[];
  seo?: ProductSeoData;
  status: 'active' | 'draft' | 'out_of_stock';
  editorPreference: EditorEngine;
  createdAt?: string;
  updatedAt: string;
}

export interface OrderLineItem {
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

export interface OrderShippingAddress {
  recipientName: string;
  phone: string;
  street: string;
  ward: string;
  district: string;
  city: string;
  country: string;
}

export interface OrderItem {
  id: string;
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
  shippingAddress?: OrderShippingAddress;
  paymentMethod?: OrderPaymentMethod;
  bankInfo?: string;
  items: OrderLineItem[];
  subtotal: number;
  discount: number;
  loyaltyPointsUsed?: number;
  loyaltyPointsEarned?: number;
  total: number;
  paidAmount?: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  status: 'pending' | 'confirmed' | 'shipping' | 'completed' | 'cancelled';
  note: string;
  createdAt: string;
}

export interface QuotationLineItem {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  uom?: string;
  thumbnail?: string;
  quantity: number;
  unitPrice: number;
  costPrice?: number;
  lineTotal: number;
}

export type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired'
  | 'converted';

export interface QuotationItem {
  id: string;
  quotationCode: string;
  title: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  hubUserId?: string;
  orderType?: OrderType;
  packageCode?: string;
  investorName?: string;
  receivingUnit?: string;
  vatRate?: number;
  warehouseId?: string;
  items: QuotationLineItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  estimatedCost?: number;
  estimatedProfit?: number;
  status: QuotationStatus;
  validUntil: string | null;
  convertedOrderId: string;
  convertedOrderCode: string;
  convertedAt: string | null;
  note: string;
  internalNote?: string;
  version: number;
  createdBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CustomerSegmentItem {
  id: string;
  code: string;
  title: string;
  description: string;
  defaultDiscountPercent: number;
  freeShipping: boolean;
  autoJoinCriteria: {
    minSpent: number;
    minOrders: number;
  };
  sort: number;
  active: boolean;
  createdAt?: string;
}

export type CustomerGender = 'male' | 'female' | 'other' | '';

export interface CustomerAddressItem {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  street: string;
  ward: string;
  district: string;
  city: string;
  country: string;
  isDefault: boolean;
}

export interface CustomerBankAccountItem {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  branch: string;
  isDefault: boolean;
}

export interface CustomerSocialLinks {
  facebook?: string;
  zalo?: string;
  instagram?: string;
  linkedin?: string;
  website?: string;
}

export interface CustomerItem {
  id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  avatar?: string;
  gender?: CustomerGender;
  birthday?: string;
  segment: 'retail' | 'vip' | 'wholesale';
  segmentCode?: string;
  hubUserId?: string;
  loyaltyPoints?: number;
  address: string;
  addresses?: CustomerAddressItem[];
  bankAccounts?: CustomerBankAccountItem[];
  socialLinks?: CustomerSocialLinks;
  totalOrders: number;
  totalSpent: number;
  note: string;
  active: boolean;
  createdAt: string;
}

export interface SupplierItem {
  id: string;
  supplierCode: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  taxCode: string;
  address: string;
  debtBalance: number;
  note: string;
  active: boolean;
}

export interface PurchaseOrderLineItem {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  receivedQuantity?: number;
  rejectedQuantity?: number;
  rejectNote?: string;
  unitCost: number;
  lineTotal: number;
}

export interface PurchaseOrderItem {
  id: string;
  poCode: string;
  supplierId: string;
  supplierName: string;
  warehouseId?: string;
  warehouseName?: string;
  linkedOrderId?: string;
  linkedOrderCode?: string;
  packageCode?: string;
  orderedDate?: string;
  expectedDeliveryDate?: string;
  items: PurchaseOrderLineItem[];
  total: number;
  status: 'draft' | 'ordered' | 'partial' | 'received' | 'cancelled';
  receivedAt: string | null;
  note: string;
  createdAt: string;
}

export interface PurchaseOrderReceiptBatchLineItem {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
  movementCode: string;
}

export interface PurchaseOrderReceiptBatchItem {
  batchKey: string;
  warehouseName: string;
  actor: string;
  note: string;
  createdAt: string;
  totalQty: number;
  lines: PurchaseOrderReceiptBatchLineItem[];
}

export interface WarehouseSummaryItem {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  isDefault: boolean;
  skuCount: number;
  totalUnits: number;
  lowStockCount: number;
}

export interface WarehouseProductBalanceItem {
  productId: string;
  sku: string;
  productName: string;
  totalStock: number;
  lowStockThreshold: number;
  status: 'active' | 'draft' | 'out_of_stock';
  byWarehouse: Record<string, number>;
  byVariantWarehouse?: Record<string, Record<string, number>>;
}

export interface FinanceTxItem {
  id: string;
  txCode: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  referenceCode: string;
  counterparty: string;
  status: 'completed' | 'pending';
  note: string;
  txDate: string;
}

export interface StaffAllowanceItem {
  title: string;
  amount: number;
}

export interface StaffItem {
  id: string;
  staffCode: string;
  fullName: string;
  department: string;
  position: string;
  phone: string;
  email: string;
  hubUserId?: string;
  workStatus?: 'probation' | 'official' | 'resigned';
  jobDescription?: string;
  baseSalary: number;
  allowance: number;
  allowances?: StaffAllowanceItem[];
  workDays: number;
  status: 'active' | 'on_leave' | 'inactive';
  joinedAt: string;
  note: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'order' | 'inventory' | 'finance' | 'system';
  severity: 'info' | 'warning' | 'success';
  read: boolean;
  actor: string;
  createdAt: string;
}

/**
 * Deterministic integer payroll calculation (standard 26 workdays/month)
 */
export function computeMonthlyPayroll(staff: Pick<StaffItem, 'baseSalary' | 'allowance' | 'workDays'>): number {
  const prorated = Math.round((staff.baseSalary * Math.min(31, Math.max(0, staff.workDays))) / 26);
  return prorated + Math.max(0, staff.allowance);
}

export function slugifyText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function formatVnd(amount: number, locale: 'vi' | 'en' = 'vi'): string {
  return `${amount.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} ₫`;
}

export type MediaFolderKey =
  | 'products'
  | 'posts'
  | 'branding'
  | 'banners'
  | 'documents'
  | 'general';

export type MediaProviderKey = 'local' | 'link' | 'cloudinary' | 's3' | 'external';

export type MediaResourceTypeKey = 'image' | 'video' | 'audio' | 'document' | 'model3d' | 'other';

export type MediaAssetStatusKey = 'uploading' | 'processing' | 'ready' | 'failed' | 'archived';

export interface MediaAssetUsageItem {
  id: string;
  assetId: string;
  ownerCollection: 'products' | 'posts' | 'static_pages' | 'companies' | 'banners';
  ownerId: string;
  ownerLabel: string;
  fieldPath: string;
  role: 'primary' | 'gallery' | 'poster' | 'ar' | 'inline';
  updatedAt?: string;
}

export interface MediaProviderStatusDTO {
  key: MediaProviderKey;
  label: string;
  labelVi: string;
  configured: boolean;
  canUpload: boolean;
  detail: string;
  providerSettingsKey?: string;
}

export interface MediaAssetItem {
  id: string;
  /** Mongo id when the remote object also exists in the media library. */
  libraryId?: string;
  name: string;
  url: string;
  provider?: MediaProviderKey;
  storageKey?: string;
  folder: MediaFolderKey;
  resourceType?: MediaResourceTypeKey;
  mimeType: string;
  sizeKb: number;
  sizeBytes?: number;
  extension?: string;
  format?: string;
  width: number;
  height: number;
  checksum?: string;
  originHost?: string;
  sourceNote?: string;
  isFavorite?: boolean;
  usageCount?: number;
  usageRefCount?: number;
  lastUsedAt?: string | null;
  status?: MediaAssetStatusKey;
  version?: number;
  parentAssetId?: string | null;
  isDeleted?: boolean;
  deletedAt?: string | null;
  deletedBy?: string;
  aiMeta?: {
    sourceAssetId?: string;
    provider?: string;
    model?: string;
    promptSummary?: string;
    approvedAt?: string;
    approvedBy?: string;
  };
  alt: LocalizedText;
  tags: string[];
  uploadedBy: string;
  createdAt: string;
}

export interface MenuGroupItem {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
  position: string;
  sort: number;
  active: boolean;
}

export interface MenuNavItem {
  id: string;
  menuId?: string | null;
  location: 'header' | 'footer' | 'quick';
  label: LocalizedText;
  href: LocalizedText;
  linkType: 'internal' | 'category' | 'external';
  parentId: string | null;
  sortOrder: number;
  openInNewTab: boolean;
  active: boolean;
}

export interface AuditLogItem {
  id: string;
  module:
    | 'orders'
    | 'products'
    | 'finance'
    | 'content'
    | 'menus'
    | 'staff'
    | 'accounts'
    | 'inquiries'
    | 'settings'
    | 'data';
  action: string;
  summary: string;
  actor: string;
  targetCode: string;
  severity: 'info' | 'warning' | 'critical';
  createdAt: string;
}

export interface WarehouseItem {
  id: string;
  code: string;
  name: string;
  branchType: 'main' | 'branch' | 'retail';
  address: string;
  manager: string;
  phone: string;
  staffIds?: string[];
  staffNames?: string[];
  active: boolean;
  isDefault: boolean;
}

export interface StockMovementItem {
  id: string;
  movementCode: string;
  type: 'import' | 'export' | 'transfer' | 'adjust';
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
  createdAt: string;
}

export interface StaticPageItem {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
  body: LocalizedText;
  seoTitle: LocalizedText;
  seoDescription: LocalizedText;
  seoKeywords?: string[];
  template: 'standard' | 'landing' | 'policy' | 'contact';
  status: 'published' | 'draft';
  editorPreference: 'tiptap' | 'tinymce';
  model3d?: ProductModel3DItem | null;
  showInSitemap: boolean;
  author: string;
  updatedAt: string;
}

export interface ContentRedirectItem {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302 | 307 | 308;
  matchType: 'exact' | 'prefix';
  active: boolean;
  hits: number;
  note: string;
  legacySource?: boolean;
  updatedAt: string;
  createdAt?: string;
}

export interface PromotionItem {
  id: string;
  code: string;
  name: string;
  discountType: 'percent' | 'fixed' | 'free_shipping';
  discountValue: number;
  maxDiscount: number;
  minOrderValue: number;
  channel: 'all' | 'pos' | 'website' | 'wholesale';
  maxUses: number;
  usedCount: number;
  startsAt: string;
  endsAt: string;
  status: 'active' | 'scheduled' | 'paused' | 'expired';
  note: string;
}

export function computeVoucherDiscount(promo: PromotionItem, subtotal: number): number {
  if (promo.status !== 'active') return 0;
  if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return 0;
  if (subtotal < promo.minOrderValue) return 0;
  if (promo.discountType === 'free_shipping') return 0;
  if (promo.discountType === 'fixed') {
    return Math.min(subtotal, Math.max(0, promo.discountValue));
  }
  const raw = Math.round((subtotal * promo.discountValue) / 100);
  if (promo.maxDiscount > 0) {
    return Math.min(subtotal, Math.min(raw, promo.maxDiscount));
  }
  return Math.min(subtotal, raw);
}

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export';

export const PERMISSION_MODULES = [
  'orders',
  'shipping',
  'pos',
  'products',
  'inventory',
  'customers',
  'promotions',
  'purchasing',
  'finance',
  'staff',
  'content',
  'data',
  'settings',
] as const;

export type PermissionModuleKey = (typeof PERMISSION_MODULES)[number];

export interface RoleItem {
  id: string;
  code: string;
  name: string;
  description: string;
  isSystem: boolean;
  memberCount: number;
  permissions: Record<string, PermissionAction[]>;
}

export interface InquiryItem {
  id: string;
  ticketCode: string;
  type: 'contact' | 'wholesale' | 'warranty' | 'support';
  customerName: string;
  phone: string;
  email: string;
  company: string;
  subject: string;
  message: string;
  priority: 'normal' | 'high' | 'urgent';
  status: 'new' | 'in_progress' | 'resolved' | 'archived';
  assignee: string;
  internalNote: string;
  source: 'website' | 'portal' | 'hotline';
  replies?: Array<{
    id: string;
    subject: string;
    body: string;
    sentBy: string;
    sentAt: string;
    channel: 'email' | 'note';
    deliveryStatus?: 'sent' | 'logged';
  }>;
  createdAt: string;
}

// --- Phase 5: Shipping, Dashboard Analytics, Finance Debts & HR Attendance/Payroll ---

export interface ShippingCarrierItem {
  id: string;
  code: string;
  title: string;
  logo: string;
  environment: 'sandbox' | 'production';
  isConnected: boolean;
  isActive: boolean;
  isDefault: boolean;
  rateCard: {
    baseFee: number;
    perKgFee: number;
    codFeePercent: number;
    freeShipThreshold: number;
    estimatedDaysMin: number;
    estimatedDaysMax: number;
  };
  settings: {
    defaultServiceCode: string;
    payer: 'shop' | 'customer';
    autoCompleteOrderOnDelivered: boolean;
    defaultNote: string;
  };
  credentialsMeta: {
    username: string;
    appId: string;
    customerCode: string;
    hasPassword: boolean;
    hasAppSecret: boolean;
    hasAccessToken: boolean;
    hasWebhookSecret: boolean;
    accessTokenMasked: string;
    webhookSecretMasked: string;
  };
  webhookUrlPath: string;
  updatedAt: string;
}

export interface ShippingFeeQuoteItem {
  carrierId: string;
  carrierCode: string;
  carrierTitle: string;
  isDefault: boolean;
  freightFee: number;
  codFee: number;
  totalFee: number;
  freeShipApplied: boolean;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
}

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

export interface ShipmentTrackingLogItem {
  timestamp: string;
  timeLabel: string;
  status: ShipmentStatus;
  rawStatus: string;
  location: string;
  description: string;
  source: 'manual' | 'webhook';
}

export interface ShipmentLineItem {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  quantity: number;
}

export interface ShipmentItem {
  id: string;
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
  items?: ShipmentLineItem[];
  trackingLogs: ShipmentTrackingLogItem[];
  createdAt: string;
  updatedAt: string;
}

export type DeliveryTimeSlot = 'morning' | 'afternoon' | 'evening' | 'all_day';

export type DeliveryTripStatus =
  | 'planned'
  | 'dispatched'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type DeliveryDispatchStatus =
  | 'unscheduled'
  | 'scheduled'
  | 'in_transit'
  | 'delivered'
  | 'rescheduled'
  | 'accepted'
  | 'cancelled';

export interface DeliveryDispatchLineItem {
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  spec: string;
  uom: string;
  quantity: number;
  deliveredQuantity: number;
}

export interface DeliveryDispatchActivityLogItem {
  timestamp: string;
  timeLabel: string;
  status: DeliveryDispatchStatus;
  actor: string;
  location: string;
  description: string;
}

export interface DeliveryDispatchItem {
  id: string;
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
  items: DeliveryDispatchLineItem[];
  totalQuantity: number;
  totalDelivered: number;
  scheduledDate: string;
  timeSlot: DeliveryTimeSlot;
  deliveredAt: string | null;
  deliveredAtLabel: string;
  driverStaffId: string;
  driverName: string;
  driverPhone: string;
  installerNames: string[];
  vehicleLabel: string;
  deliveryMode?: 'internal' | 'hired_vehicle' | 'carrier';
  carrierCode?: string;
  carrierName?: string;
  trackingNumber?: string;
  shippingFee?: number;
  feePayer?: 'shop' | 'customer';
  feeNote?: string;
  status: DeliveryDispatchStatus;
  proofImages: string[];
  note: string;
  activityLogs: DeliveryDispatchActivityLogItem[];
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryTripItem {
  id: string;
  tripCode: string;
  title: string;
  scheduledDate: string;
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
  stopCount: number;
  completedStopCount: number;
  totalUnits: number;
  createdAt: string;
  updatedAt: string;
}

export interface OrderLineAllocationItem {
  key: string;
  productId: string;
  sku: string;
  variantSku?: string;
  productName: string;
  orderedQty: number;
  allocatedQty: number;
  deliveredQty: number;
  remainingQty: number;
  undeliveredQty?: number;
}

export interface OrderFulfillmentTotals {
  totalOrderedQty: number;
  totalPurchasedQty: number;
  totalReceivedQty: number;
  totalAllocatedQty: number;
  totalDeliveredQty: number;
  procurementPct: number;
  dispatchPct: number;
  deliveryPct: number;
  estimatedCost: number;
  estimatedGrossMargin: number;
  totalShippingCost?: number;
  stopCount: number;
  completedStopCount: number;
  poCount: number;
  shipmentCount?: number;
}

export interface OrderFulfillmentReport {
  connected: boolean;
  order: OrderItem;
  allocation: OrderLineAllocationItem[];
  dispatches: DeliveryDispatchItem[];
  purchaseOrders: PurchaseOrderItem[];
  shipments?: ShipmentItem[];
  totals: OrderFulfillmentTotals;
}

export interface DashboardAnalyticsSeriesPoint {
  label: string;
  revenue: number;
  revenueMillions: number;
  orders: number;
}

export interface DashboardAnalyticsData {
  connected: boolean;
  series7d: DashboardAnalyticsSeriesPoint[];
  series30d: DashboardAnalyticsSeriesPoint[];
  summary: {
    revenue7d: number;
    revenue30d: number;
    orders7d: number;
    orders30d: number;
    income30d: number;
    expense30d: number;
    netCashflow30d: number;
    receivablesTotal: number;
    payablesTotal: number;
    activeShipments: number;
  };
}

export type ReportsRangeKey = '7d' | '30d' | '90d' | 'this_month' | 'all';

export interface ReportsAnalyticsData {
  connected: boolean;
  range: ReportsRangeKey;
  fromIso: string | null;
  toIso: string;
  sales: {
    grossRevenue: number;
    discounts: number;
    netRevenue: number;
    ordersCount: number;
    completedOrdersCount: number;
    avgOrderValue: number;
    estimatedCogs: number;
    estimatedGrossProfit: number;
    grossMarginPct: number;
    byChannel: Array<{
      channel: 'pos' | 'website' | 'wholesale';
      count: number;
      amount: number;
      pct: number;
    }>;
    byOrderType: Array<{
      orderType: 'retail' | 'wholesale' | 'project_tender';
      count: number;
      amount: number;
      pct: number;
    }>;
  };
  cashflow: {
    totalIncome: number;
    totalExpense: number;
    netCashflow: number;
    pendingIncome: number;
    pendingExpense: number;
    txCount: number;
    byMethod: Array<{
      method: 'cash' | 'bank_transfer' | 'card';
      income: number;
      expense: number;
      count: number;
    }>;
  };
  debts: {
    receivablesTotal: number;
    receivablesCount: number;
    payablesTotal: number;
    payablesCount: number;
    netDebtPosition: number;
    topReceivables: Array<{
      id: string;
      orderCode: string;
      customerName: string;
      remaining: number;
      createdAt: string;
    }>;
    pendingExpenses: Array<{
      id: string;
      txCode: string;
      category: string;
      counterparty: string;
      amount: number;
      txDate: string;
    }>;
  };
  inventory: {
    totalSkus: number;
    totalUnits: number;
    retailValuation: number;
    costValuation: number;
    potentialProfit: number;
    lowStockCount: number;
    outOfStockCount: number;
    byWarehouse: Array<{
      warehouseId: string;
      warehouseCode: string;
      warehouseName: string;
      isDefault: boolean;
      skuCount: number;
      totalUnits: number;
      costValuation: number;
      retailValuation: number;
    }>;
    topValuationProducts: Array<{
      productId: string;
      sku: string;
      name: string;
      stock: number;
      lowStockThreshold: number;
      price: number;
      costPrice: number;
      retailValuation: number;
      costValuation: number;
    }>;
  };
  purchasing: {
    poCount: number;
    totalOrderedValue: number;
    receivedPoCount: number;
    partialPoCount: number;
    openPoCount: number;
  };
  payroll: {
    activeStaffCount: number;
    estimatedMonthlyPayroll: number;
  };
  counts: {
    customersTotal: number;
    stockMovementsInRange: number;
  };
}

export interface FinanceReceivableItem {
  id: string;
  orderCode: string;
  customerName: string;
  customerPhone: string;
  total: number;
  paidAmount: number;
  remaining: number;
  paymentStatus: 'unpaid' | 'partial' | 'paid' | 'refunded';
  status: string;
  createdAt: string;
}

export interface FinancePayableItem {
  id: string;
  supplierCode: string;
  name: string;
  contactName: string;
  phone: string;
  debtBalance: number;
}

export interface FinanceDebtsData {
  connected: boolean;
  receivables: FinanceReceivableItem[];
  payables: FinancePayableItem[];
  summary: {
    totalReceivables: number;
    totalPayables: number;
    netPosition: number;
    receivableCount: number;
    payableCount: number;
  };
}

export interface AttendanceItem {
  id: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  department: string;
  warehouseId: string;
  warehouseName: string;
  date: string;
  shift: 'morning' | 'afternoon' | 'full';
  checkIn: string;
  checkOut: string;
  status: 'present' | 'late' | 'half_day' | 'leave_paid' | 'leave_unpaid' | 'absent';
  workUnits: number;
  note: string;
}

export interface PayrollItem {
  id: string;
  code: string;
  staffId: string;
  staffCode: string;
  staffName: string;
  department: string;
  position: string;
  month: number;
  year: number;
  baseSalary: number;
  standardWorkDays: number;
  actualWorkDays: number;
  allowancesTotal: number;
  bonus: number;
  deduction: number;
  netSalary: number;
  status: 'draft' | 'locked' | 'paid';
  paidAt: string;
  financeTxId: string;
  financeTxCode: string;
  note: string;
}
