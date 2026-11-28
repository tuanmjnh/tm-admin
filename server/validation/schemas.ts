import 'server-only';
import { z } from 'zod';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';

export const localeCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2,8}(?:-[a-z0-9]{2,8})?$/, 'Invalid locale code')
  .refine((v) => v !== '__proto__' && v !== 'constructor' && v !== 'prototype', 'Reserved key');

export const localizedStringRecordSchema = z
  .record(localeCodeSchema, z.string().max(4000))
  .default({});

export const localizedHtmlRecordSchema = z
  .record(localeCodeSchema, z.string().max(200_000))
  .default({})
  .transform((record) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(record)) {
      out[k] = sanitizeRichHtml(v);
    }
    return out;
  });

export const postStatusSchema = z.enum(['published', 'draft', 'scheduled']);
export const postFormatSchema = z.enum([
  'standard',
  'gallery',
  'video',
  'audio',
  'quote',
  'link',
  'dynamic',
]);
export const editorEngineSchema = z.enum(['tiptap', 'tinymce']);

export const postMediaItemSchema = z.object({
  type: z.enum(['video', 'audio', 'iframe']),
  url: z.string().trim().max(1000),
  title: z.string().trim().max(200).optional().default(''),
});

export const createPostSchema = z.object({
  title: localizedStringRecordSchema,
  slug: localizedStringRecordSchema.optional().default({}),
  excerpt: localizedStringRecordSchema.optional().default({}),
  body: localizedHtmlRecordSchema.optional().default({}),
  category: z.string().trim().min(1).max(120).default('Tin tức'),
  format: postFormatSchema.optional().default('standard'),
  thumbnail: z.string().trim().max(1000).optional().default(''),
  gallery: z.array(z.string().trim().max(1000)).max(50).optional().default([]),
  media: z.array(postMediaItemSchema).max(20).optional().default([]),
  quote: z
    .object({
      text: localizedStringRecordSchema.optional().default({}),
      author: z.string().trim().max(160).optional().default(''),
    })
    .nullable()
    .optional()
    .default(null),
  linkUrl: z.string().trim().max(1000).optional().default(''),
  tags: z.array(z.string().trim().max(64)).max(30).optional().default([]),
  status: postStatusSchema.default('draft'),
  editorPreference: editorEngineSchema.default('tiptap'),
  author: z.string().trim().min(1).max(120).optional().default('Minh Tuấn'),
});

export const updatePostSchema = createPostSchema.partial();

export const updateCompanySchema = z.object({
  companyName: localizedStringRecordSchema,
  brandName: z.string().trim().min(1).max(180),
  taxCode: z.string().trim().max(64).default(''),
  email: z.string().trim().max(180).default(''),
  phone: z.string().trim().max(64).default(''),
  address: z.string().trim().max(400).default(''),
  about: localizedStringRecordSchema,
});

export const currencyRateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(6)
    .transform((v) => v.toUpperCase()),
  name: z.string().trim().min(1).max(80),
  symbol: z.string().trim().min(1).max(8),
  exchangeRate: z.number().positive().max(1_000_000_000),
  decimalPlaces: z.union([z.literal(0), z.literal(2)]).default(0),
  enabled: z.boolean().default(true),
});

export const localizationConfigSchema = z.object({
  defaultAdminLocale: z.enum(['vi', 'en']).default('vi'),
  defaultSiteLocale: localeCodeSchema.default('vi'),
  fallbackLocale: localeCodeSchema.default('vi'),
  autoDetectLocale: z.boolean().default(true),
  urlStrategy: z
    .enum(['prefix_except_default', 'prefix_all', 'query'])
    .default('prefix_except_default'),
  country: z.string().trim().min(2).max(4).default('VN'),
  measurementUnit: z.enum(['metric', 'imperial']).default('metric'),
});

export const dateTimeConfigSchema = z.object({
  timezone: z.string().trim().min(2).max(80).default('Asia/Ho_Chi_Minh'),
  dateFormat: z
    .enum(['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY', 'DD MMM YYYY'])
    .default('DD/MM/YYYY'),
  timeFormat: z.enum(['24h', '12h']).default('24h'),
  firstDayOfWeek: z.enum(['monday', 'sunday']).default('monday'),
  numberFormat: z.enum(['vi-VN', 'en-US', 'de-DE', 'ja-JP']).default('vi-VN'),
  relativeTime: z.boolean().default(true),
});

export const financeConfigSchema = z.object({
  baseCurrency: z
    .string()
    .trim()
    .min(2)
    .max(6)
    .transform((v) => v.toUpperCase())
    .default('VND'),
  currencyPosition: z.enum(['suffix', 'prefix']).default('suffix'),
  currencySpace: z.boolean().default(true),
  decimalPlaces: z.union([z.literal(0), z.literal(2)]).default(0),
  roundingMode: z.enum(['round', 'ceil', 'floor']).default('round'),
  taxEnabled: z.boolean().default(true),
  taxRate: z.number().min(0).max(100).default(8),
  taxInclusive: z.boolean().default(true),
  fiscalYearStartMonth: z.number().int().min(1).max(12).default(1),
  orderPrefix: z.string().trim().min(1).max(12).default('DH-'),
  purchasePrefix: z.string().trim().min(1).max(12).default('PO-'),
  financePrefix: z.string().trim().min(1).max(12).default('TC-'),
  currencies: z.array(currencyRateSchema).max(30).default([]),
});

export const updateConfigSchema = z.object({
  defaultEditor: editorEngineSchema,
  allowEditorSwitch: z.boolean(),
  publishToWebsite: z.boolean(),
  seoTitleTemplate: z.string().trim().max(200),
  siteShortName: z.string().trim().max(80),
  timezone: z.string().trim().max(100),
  localization: localizationConfigSchema.optional(),
  dateTime: dateTimeConfigSchema.optional(),
  finance: financeConfigSchema.optional(),
});

export const updateSettingsSchema = z.object({
  company: updateCompanySchema.optional(),
  config: updateConfigSchema.optional(),
});

export const createLanguageSchema = z.object({
  code: localeCodeSchema,
  name: z.string().trim().min(1).max(80),
  nativeName: z.string().trim().min(1).max(80),
});

export const updateLanguageSchema = z.object({
  enabled: z.boolean().optional(),
  isDefault: z.boolean().optional(),
});

export const categoryTypeSchema = z.enum(['post', 'product']);

export const createCategorySchema = z.object({
  name: localizedStringRecordSchema,
  slug: localizedStringRecordSchema.optional().default({}),
  type: categoryTypeSchema.default('product'),
  parentId: z.string().trim().nullable().optional().default(null),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  active: z.boolean().optional().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const productStatusSchema = z.enum(['active', 'draft', 'out_of_stock']);

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform((v) => v.toUpperCase()),
  name: localizedStringRecordSchema,
  slug: localizedStringRecordSchema.optional().default({}),
  description: localizedHtmlRecordSchema.optional().default({}),
  categoryId: z.string().trim().max(64).optional().default(''),
  categoryName: z.string().trim().max(120).optional().default(''),
  price: z.number().int().min(0).max(9_999_999_999),
  compareAtPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  stock: z.number().int().min(0).max(9_999_999).default(0),
  lowStockThreshold: z.number().int().min(0).max(999_999).optional().default(10),
  status: productStatusSchema.default('active'),
  editorPreference: editorEngineSchema.optional().default('tiptap'),
});

export const updateProductSchema = createProductSchema.partial().extend({
  stockDelta: z.number().int().min(-100_000).max(100_000).optional(),
});

export const orderChannelSchema = z.enum(['pos', 'website', 'wholesale']);
export const orderPaymentStatusSchema = z.enum(['unpaid', 'paid', 'refunded']);
export const orderStatusSchema = z.enum([
  'pending',
  'confirmed',
  'shipping',
  'completed',
  'cancelled',
]);

export const orderItemInputSchema = z.object({
  productId: z.string().trim().max(64).optional().default(''),
  sku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(10_000),
  unitPrice: z.number().int().min(0).max(9_999_999_999),
});

export const createOrderSchema = z.object({
  customerName: z.string().trim().min(1).max(180),
  customerPhone: z.string().trim().max(40).optional().default(''),
  customerEmail: z.string().trim().max(180).optional().default(''),
  channel: orderChannelSchema.default('pos'),
  items: z.array(orderItemInputSchema).min(1).max(100),
  discount: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  paymentStatus: orderPaymentStatusSchema.optional().default('unpaid'),
  status: orderStatusSchema.optional().default('pending'),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updateOrderSchema = z.object({
  status: orderStatusSchema.optional(),
  paymentStatus: orderPaymentStatusSchema.optional(),
  note: z.string().trim().max(1000).optional(),
});

export const customerSegmentSchema = z.enum(['retail', 'vip', 'wholesale']);

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1).max(180),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(180).optional().default(''),
  segment: customerSegmentSchema.optional().default('retail'),
  address: z.string().trim().max(400).optional().default(''),
  note: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const createSupplierSchema = z.object({
  name: z.string().trim().min(1).max(180),
  contactName: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(180).optional().default(''),
  taxCode: z.string().trim().max(64).optional().default(''),
  address: z.string().trim().max(400).optional().default(''),
  debtBalance: z.number().int().min(-9_999_999_999).max(9_999_999_999).optional().default(0),
  note: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const updateSupplierSchema = createSupplierSchema.partial();

export const purchaseOrderStatusSchema = z.enum(['draft', 'ordered', 'received', 'cancelled']);

export const purchaseOrderItemInputSchema = z.object({
  productId: z.string().trim().max(64).optional().default(''),
  sku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(100_000),
  unitCost: z.number().int().min(0).max(9_999_999_999),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().trim().max(64).optional().default(''),
  supplierName: z.string().trim().min(1).max(180),
  items: z.array(purchaseOrderItemInputSchema).min(1).max(100),
  status: purchaseOrderStatusSchema.optional().default('ordered'),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updatePurchaseOrderSchema = z.object({
  status: purchaseOrderStatusSchema.optional(),
  note: z.string().trim().max(1000).optional(),
});

export const financeTxTypeSchema = z.enum(['income', 'expense']);
export const financePaymentMethodSchema = z.enum(['cash', 'bank_transfer', 'card']);
export const financeTxStatusSchema = z.enum(['completed', 'pending']);

export const createFinanceTxSchema = z.object({
  type: financeTxTypeSchema,
  category: z.string().trim().min(1).max(120),
  amount: z.number().int().min(1).max(9_999_999_999),
  paymentMethod: financePaymentMethodSchema.optional().default('bank_transfer'),
  referenceCode: z.string().trim().max(64).optional().default(''),
  counterparty: z.string().trim().max(180).optional().default(''),
  status: financeTxStatusSchema.optional().default('completed'),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updateFinanceTxSchema = createFinanceTxSchema.partial();

export const staffStatusSchema = z.enum(['active', 'on_leave', 'inactive']);

export const createStaffSchema = z.object({
  fullName: z.string().trim().min(1).max(180),
  department: z.string().trim().min(1).max(120),
  position: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(180).optional().default(''),
  baseSalary: z.number().int().min(0).max(9_999_999_999),
  allowance: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  workDays: z.number().int().min(0).max(31).optional().default(26),
  status: staffStatusSchema.optional().default('active'),
  joinedAt: z.string().trim().max(32).optional().default(''),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updateStaffSchema = createStaffSchema.partial();

export const notificationCategorySchema = z.enum(['order', 'inventory', 'finance', 'system']);
export const notificationSeveritySchema = z.enum(['info', 'warning', 'success']);

export const createNotificationSchema = z.object({
  title: z.string().trim().min(1).max(200),
  message: z.string().trim().max(1000).optional().default(''),
  category: notificationCategorySchema.optional().default('system'),
  severity: notificationSeveritySchema.optional().default('info'),
  actor: z.string().trim().max(120).optional().default('Minh Tuấn'),
});

export const updateNotificationSchema = z.object({
  read: z.boolean(),
});

export const mediaFolderSchema = z.enum(['products', 'posts', 'branding', 'general']);

const safeMediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2_000_000)
  .refine(
    (val) =>
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      val.startsWith('/') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val),
    'Invalid image URL'
  );

export const createMediaSchema = z.object({
  name: z.string().trim().min(1).max(200),
  url: safeMediaUrlSchema,
  folder: mediaFolderSchema.optional().default('general'),
  mimeType: z.string().trim().max(64).optional().default('image/jpeg'),
  sizeKb: z.number().int().min(0).max(500_000).optional().default(120),
  width: z.number().int().min(0).max(20_000).optional().default(1200),
  height: z.number().int().min(0).max(20_000).optional().default(800),
  alt: localizedStringRecordSchema.optional().default({}),
  tags: z.array(z.string().trim().max(40)).max(20).optional().default([]),
  uploadedBy: z.string().trim().max(120).optional().default('Minh Tuấn'),
});

export const updateMediaSchema = createMediaSchema.partial();

export const menuLocationSchema = z.enum(['header', 'footer', 'quick']);
export const menuLinkTypeSchema = z.enum(['internal', 'category', 'external']);

const safeMenuHrefSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (val) =>
      val === '' ||
      /^https?:\/\//i.test(val) ||
      (val.startsWith('/') && !val.startsWith('//')) ||
      val.startsWith('#'),
    'Unsafe navigation URL scheme'
  );

export const localizedMenuHrefRecordSchema = z
  .record(localeCodeSchema, safeMenuHrefSchema)
  .default({});

export const createMenuItemSchema = z.object({
  menuId: z.string().trim().nullable().optional().default(null),
  location: menuLocationSchema.default('header'),
  label: localizedStringRecordSchema,
  href: localizedMenuHrefRecordSchema.optional().default({}),
  linkType: menuLinkTypeSchema.optional().default('internal'),
  parentId: z.string().trim().nullable().optional().default(null),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  openInNewTab: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
});

export const updateMenuItemSchema = createMenuItemSchema.partial();

export const auditModuleSchema = z.enum([
  'orders',
  'products',
  'finance',
  'content',
  'menus',
  'staff',
  'settings',
]);
export const auditSeveritySchema = z.enum(['info', 'warning', 'critical']);

export const createAuditLogSchema = z.object({
  module: auditModuleSchema,
  action: z.string().trim().min(1).max(80),
  summary: z.string().trim().min(1).max(600),
  actor: z.string().trim().max(120).optional().default('Minh Tuấn'),
  targetCode: z.string().trim().max(80).optional().default(''),
  severity: auditSeveritySchema.optional().default('info'),
});

export const warehouseBranchTypeSchema = z.enum(['main', 'branch', 'retail']);

export const createWarehouseSchema = z.object({
  code: z.string().trim().min(2).max(24),
  name: z.string().trim().min(1).max(160),
  branchType: warehouseBranchTypeSchema.optional().default('branch'),
  address: z.string().trim().max(300).optional().default(''),
  manager: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  active: z.boolean().optional().default(true),
  isDefault: z.boolean().optional().default(false),
});

export const updateWarehouseSchema = createWarehouseSchema.partial();

export const stockMovementTypeSchema = z.enum(['import', 'export', 'transfer', 'adjust']);

export const createStockMovementSchema = z.object({
  type: stockMovementTypeSchema,
  productId: z.string().trim().min(1).max(64),
  productSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  warehouseId: z.string().trim().min(1).max(64),
  warehouseName: z.string().trim().min(1).max(160),
  toWarehouseId: z.string().trim().max(64).optional().default(''),
  toWarehouseName: z.string().trim().max(160).optional().default(''),
  quantity: z.number().int().min(1).max(1_000_000),
  direction: z.enum(['in', 'out']).optional().default('in'),
  referenceCode: z.string().trim().max(64).optional().default(''),
  note: z.string().trim().max(600).optional().default(''),
  actor: z.string().trim().max(120).optional().default('Minh Tuấn'),
});

export const staticPageTemplateSchema = z.enum(['standard', 'landing', 'policy', 'contact']);
export const staticPageStatusSchema = z.enum(['published', 'draft']);

export const createStaticPageSchema = z.object({
  title: localizedStringRecordSchema,
  slug: localizedStringRecordSchema.optional().default({}),
  body: localizedHtmlRecordSchema.optional().default({}),
  seoTitle: localizedStringRecordSchema.optional().default({}),
  seoDescription: localizedStringRecordSchema.optional().default({}),
  template: staticPageTemplateSchema.optional().default('standard'),
  status: staticPageStatusSchema.optional().default('draft'),
  editorPreference: z.enum(['tiptap', 'tinymce']).optional().default('tiptap'),
  showInSitemap: z.boolean().optional().default(true),
  author: z.string().trim().max(120).optional().default('Minh Tuấn'),
});

export const updateStaticPageSchema = createStaticPageSchema.partial();

export const promotionDiscountTypeSchema = z.enum(['percent', 'fixed', 'free_shipping']);
export const promotionChannelSchema = z.enum(['all', 'pos', 'website', 'wholesale']);
export const promotionStatusSchema = z.enum(['active', 'scheduled', 'paused', 'expired']);

export const createPromotionSchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(1).max(180),
  discountType: promotionDiscountTypeSchema.optional().default('percent'),
  discountValue: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  maxDiscount: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  minOrderValue: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  channel: promotionChannelSchema.optional().default('all'),
  maxUses: z.number().int().min(0).max(1_000_000).optional().default(100),
  usedCount: z.number().int().min(0).max(1_000_000).optional().default(0),
  startsAt: z.string().trim().max(32).optional().default(''),
  endsAt: z.string().trim().max(32).optional().default(''),
  status: promotionStatusSchema.optional().default('active'),
  note: z.string().trim().max(600).optional().default(''),
});

export const updatePromotionSchema = createPromotionSchema.partial();

export const permissionActionSchema = z.enum(['view', 'create', 'edit', 'delete', 'export']);

export const createRoleSchema = z.object({
  code: z.string().trim().min(2).max(40),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional().default(''),
  isSystem: z.boolean().optional().default(false),
  memberCount: z.number().int().min(0).max(10_000).optional().default(0),
  permissions: z.record(z.string().trim().min(1).max(40), z.array(permissionActionSchema)).default({}),
});

export const updateRoleSchema = createRoleSchema.partial();

export const inquiryTypeSchema = z.enum(['contact', 'wholesale', 'warranty', 'support']);
export const inquiryPrioritySchema = z.enum(['normal', 'high', 'urgent']);
export const inquiryStatusSchema = z.enum(['new', 'in_progress', 'resolved', 'archived']);
export const inquirySourceSchema = z.enum(['website', 'portal', 'hotline']);

export const createInquirySchema = z.object({
  type: inquiryTypeSchema.optional().default('contact'),
  customerName: z.string().trim().min(1).max(160),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(180).optional().default(''),
  company: z.string().trim().max(180).optional().default(''),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(2000),
  priority: inquiryPrioritySchema.optional().default('normal'),
  status: inquiryStatusSchema.optional().default('new'),
  assignee: z.string().trim().max(120).optional().default(''),
  internalNote: z.string().trim().max(1000).optional().default(''),
  source: inquirySourceSchema.optional().default('website'),
});

export const updateInquirySchema = createInquirySchema.partial();






