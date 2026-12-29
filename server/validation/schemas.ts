import 'server-only';
import { z } from 'zod';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { extractGoogleMapsEmbedUrl } from '@/lib/mapsEmbed';

export const localeCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z]{2,8}(?:-[a-z0-9]{2,8})?$/, 'Invalid locale code')
  .refine((v) => v !== '__proto__' && v !== 'constructor' && v !== 'prototype', 'Reserved key');

const localizedStringRecordBaseSchema = z.record(localeCodeSchema, z.string().max(4000));

export const localizedStringRecordSchema = localizedStringRecordBaseSchema.default({});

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
  '3d',
]);
export const editorEngineSchema = z.enum(['tiptap', 'tinymce']);

const requiredSafeAssetUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (val) =>
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      (val.startsWith('/') && !val.startsWith('//')),
    'Invalid media URL'
  );

export const productModel3DFormatSchema = z.enum(['glb', 'gltf']);

export const productModel3DSchema = z.object({
  url: requiredSafeAssetUrlSchema,
  format: productModel3DFormatSchema,
  posterUrl: requiredSafeAssetUrlSchema,
  usdzUrl: z
    .union([requiredSafeAssetUrlSchema, z.literal(''), z.null()])
    .optional()
    .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined)),
  assetId: z.string().trim().max(80).optional(),
  posterAssetId: z.string().trim().max(80).optional(),
  usdzAssetId: z.string().trim().max(80).optional(),
  autoRotate: z.boolean().optional().default(false),
  cameraControls: z.boolean().optional().default(true),
  autoPlayAnimation: z.boolean().optional().default(false),
  fileSizeBytes: z.number().int().min(0).max(500_000_000).optional(),
  checksum: z.string().trim().max(128).optional(),
});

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
  model3d: productModel3DSchema.nullable().optional(),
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
  seoTitle: localizedStringRecordSchema.optional().default({}),
  seoDescription: localizedStringRecordSchema.optional().default({}),
  seoKeywords: z.array(z.string().trim().max(80)).max(30).optional().default([]),
  status: postStatusSchema.default('draft'),
  editorPreference: editorEngineSchema.default('tiptap'),
  author: z.string().trim().min(1).max(120).optional().default('Minh Tuấn'),
});

export const updatePostSchema = createPostSchema.partial();

export const companyAddressMapEmbedSchema = z
  .union([z.string().trim().max(4000), z.null()])
  .optional()
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === '') return null;
    const extracted = extractGoogleMapsEmbedUrl(val);
    if (!extracted.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: extracted.reason || 'Invalid Google Maps embed URL',
      });
      return z.NEVER;
    }
    return extracted.url;
  });

export const companyAddressSchema = z.object({
  id: z.string().trim().min(1).max(80),
  label: localizedStringRecordSchema.optional().default({}),
  address: localizedStringRecordSchema.optional().default({}),
  fullAddress: localizedStringRecordSchema.optional().default({}),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  mapEmbed: companyAddressMapEmbedSchema,
  isDefault: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

export const updateCompanySchema = z.object({
  companyName: localizedStringRecordSchema,
  brandName: z.string().trim().min(1).max(180),
  taxCode: z.string().trim().max(64).default(''),
  email: z.string().trim().max(180).default(''),
  phone: z.string().trim().max(64).default(''),
  hotline: z.string().trim().max(64).optional().default(''),
  fax: z.string().trim().max(64).optional().default(''),
  website: z.string().trim().max(300).optional().default(''),
  logo: z.string().trim().max(1000).optional().default(''),
  favicon: z.string().trim().max(1000).optional().default(''),
  coverImage: z.string().trim().max(1000).optional().default(''),
  workingHours: z.string().trim().max(240).optional().default(''),
  businessLicense: z.string().trim().max(160).optional().default(''),
  bankInfo: z
    .object({
      bankName: z.string().trim().max(160).optional().default(''),
      accountNumber: z.string().trim().max(80).optional().default(''),
      accountHolder: z.string().trim().max(160).optional().default(''),
      branch: z.string().trim().max(160).optional().default(''),
    })
    .optional(),
  socialLinks: z
    .object({
      facebook: z.string().trim().max(300).optional().default(''),
      zalo: z.string().trim().max(300).optional().default(''),
      youtube: z.string().trim().max(300).optional().default(''),
      tiktok: z.string().trim().max(300).optional().default(''),
      instagram: z.string().trim().max(300).optional().default(''),
      linkedin: z.string().trim().max(300).optional().default(''),
    })
    .optional(),
  seoDefaults: z
    .object({
      metaTitle: z.string().trim().max(200).optional().default(''),
      metaDescription: z.string().trim().max(400).optional().default(''),
      ogImage: z.string().trim().max(1000).optional().default(''),
      googleAnalyticsId: z.string().trim().max(80).optional().default(''),
      facebookPixelId: z.string().trim().max(80).optional().default(''),
      footerNote: z.string().trim().max(400).optional().default(''),
    })
    .optional(),
  address: z.string().trim().max(400).default(''),
  addresses: z.array(companyAddressSchema).max(50).optional(),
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

export const inventoryConfigSchema = z.object({
  mode: z.enum(['off', 'simple', 'full']).default('full'),
  allowNegativeStock: z.boolean().default(false),
  autoOutOfStockStatus: z.boolean().default(true),
  requireVoucherForStockAdjustment: z.boolean().default(false),
  defaultLowStockThreshold: z.number().int().min(0).max(100000).default(10),
  defaultWarehouseId: z.string().trim().max(64).default(''),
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
  inventory: inventoryConfigSchema.optional(),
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
  description: localizedStringRecordSchema.optional().default({}),
  thumbnail: z.string().trim().max(2048).optional().default(''),
  type: categoryTypeSchema.default('product'),
  parentId: z.string().trim().nullable().optional().default(null),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  active: z.boolean().optional().default(true),
});

export const updateCategorySchema = z.object({
  name: localizedStringRecordBaseSchema.optional(),
  slug: localizedStringRecordBaseSchema.optional(),
  description: localizedStringRecordBaseSchema.optional(),
  thumbnail: z.string().trim().max(2048).optional(),
  type: categoryTypeSchema.optional(),
  parentId: z.string().trim().nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  active: z.boolean().optional(),
});

export const productStatusSchema = z.enum(['active', 'draft', 'out_of_stock']);
export const productTypeSchema = z.enum(['simple', 'variable']);

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      (val.startsWith('/') && !val.startsWith('//')),
    'Invalid image URL'
  );

export const productAttributeSchema = z.object({
  k: z.string().trim().min(1).max(80),
  v: z.string().trim().max(240),
  g: z.string().trim().max(80).optional().default(''),
});

export const productOptionSchema = z.object({
  title: z.string().trim().min(1).max(80),
  code: z.string().trim().min(1).max(60),
  values: z.array(z.string().trim().min(1).max(80)).max(60).default([]),
});

export const productVariantSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform((v) => v.toUpperCase()),
  barcode: z.string().trim().max(80).optional().default(''),
  label: z.string().trim().max(160).optional().default(''),
  attributes: z
    .array(
      z.object({
        k: z.string().trim().min(1).max(80),
        v: z.string().trim().max(120),
      })
    )
    .max(10)
    .optional()
    .default([]),
  price: z.number().int().min(0).max(9_999_999_999).default(0),
  compareAtPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  costPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  stock: z.number().int().min(0).max(9_999_999).optional().default(0),
  thumbnail: optionalSafeUrlSchema.optional().default(''),
});

export const productSeoSchema = z
  .object({
    metaTitle: localizedStringRecordSchema.optional().default({}),
    metaDescription: localizedStringRecordSchema.optional().default({}),
    keywords: z.array(z.string().trim().max(60)).max(25).optional().default([]),
  })
  .optional()
  .default({ metaTitle: {}, metaDescription: {}, keywords: [] });

export const productShippingSchema = z.object({
  weight: z.number().min(0).max(10_000_000).optional().default(0),
  length: z.number().min(0).max(100_000).optional().default(0),
  width: z.number().min(0).max(100_000).optional().default(0),
  height: z.number().min(0).max(100_000).optional().default(0),
});

export const createProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform((v) => v.toUpperCase()),
  barcode: z.string().trim().max(80).optional().default(''),
  uom: z.string().trim().max(40).optional().default(''),
  productType: productTypeSchema.optional().default('simple'),
  name: localizedStringRecordSchema,
  slug: localizedStringRecordSchema.optional().default({}),
  description: localizedHtmlRecordSchema.optional().default({}),
  categoryId: z.string().trim().max(64).optional().default(''),
  categoryName: z.string().trim().max(120).optional().default(''),
  price: z.number().int().min(0).max(9_999_999_999),
  compareAtPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  costPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  lastImportPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  stock: z.number().int().min(0).max(9_999_999).default(0),
  lowStockThreshold: z.number().int().min(0).max(999_999).optional().default(10),
  manageStock: z.boolean().optional().default(true),
  hasImei: z.boolean().optional().default(false),
  shipping: productShippingSchema.optional(),
  thumbnail: optionalSafeUrlSchema.optional().default(''),
  gallery: z.array(optionalSafeUrlSchema).max(20).optional().default([]),
  model3d: productModel3DSchema.nullable().optional(),
  tags: z.array(z.string().trim().max(50)).max(25).optional().default([]),
  attributes: z.array(productAttributeSchema).max(40).optional().default([]),
  options: z.array(productOptionSchema).max(12).optional().default([]),
  variants: z.array(productVariantSchema).max(250).optional().default([]),
  seo: productSeoSchema,
  status: productStatusSchema.default('active'),
  editorPreference: editorEngineSchema.optional().default('tiptap'),
});

export const updateProductSchema = z.object({
  sku: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .transform((v) => v.toUpperCase())
    .optional(),
  barcode: z.string().trim().max(80).optional(),
  uom: z.string().trim().max(40).optional(),
  productType: productTypeSchema.optional(),
  name: localizedStringRecordSchema.optional(),
  slug: localizedStringRecordSchema.optional(),
  description: localizedHtmlRecordSchema.optional(),
  categoryId: z.string().trim().max(64).optional(),
  categoryName: z.string().trim().max(120).optional(),
  price: z.number().int().min(0).max(9_999_999_999).optional(),
  compareAtPrice: z.number().int().min(0).max(9_999_999_999).optional(),
  costPrice: z.number().int().min(0).max(9_999_999_999).optional(),
  lastImportPrice: z.number().int().min(0).max(9_999_999_999).optional(),
  stock: z.number().int().min(0).max(9_999_999).optional(),
  lowStockThreshold: z.number().int().min(0).max(999_999).optional(),
  manageStock: z.boolean().optional(),
  hasImei: z.boolean().optional(),
  shipping: productShippingSchema.optional(),
  thumbnail: optionalSafeUrlSchema.optional(),
  gallery: z.array(optionalSafeUrlSchema).max(20).optional(),
  model3d: productModel3DSchema.nullable().optional(),
  tags: z.array(z.string().trim().max(50)).max(25).optional(),
  attributes: z.array(productAttributeSchema).max(40).optional(),
  options: z.array(productOptionSchema).max(12).optional(),
  variants: z.array(productVariantSchema).max(250).optional(),
  seo: z
    .object({
      metaTitle: localizedStringRecordSchema.optional().default({}),
      metaDescription: localizedStringRecordSchema.optional().default({}),
      keywords: z.array(z.string().trim().max(60)).max(25).optional().default([]),
    })
    .optional(),
  status: productStatusSchema.optional(),
  editorPreference: editorEngineSchema.optional(),
  stockDelta: z.number().int().min(-100_000).max(100_000).optional(),
});

export const orderChannelSchema = z.enum(['pos', 'website', 'wholesale']);
export const orderPaymentStatusSchema = z.enum(['unpaid', 'partial', 'paid', 'refunded']);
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
  variantSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(10_000),
  unitPrice: z.number().int().min(0).max(9_999_999_999),
});

export const orderTypeSchema = z.enum(['retail', 'wholesale', 'project_tender']);

const optionalIsoDateSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), {
    message: 'Invalid date format (expected YYYY-MM-DD)',
  });

export const orderDeliveryModeSchema = z.enum(['delivery', 'at_counter']);
export const orderPaymentMethodSchema = z.enum(['cash', 'bank_transfer', 'card', 'cod']);

export const orderShippingAddressSchema = z.object({
  recipientName: z.string().trim().max(180).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  street: z.string().trim().max(260).optional().default(''),
  ward: z.string().trim().max(120).optional().default(''),
  district: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().max(120).optional().default(''),
  country: z.string().trim().max(80).optional().default('Vietnam'),
});

export const createOrderSchema = z.object({
  customerId: z.string().trim().max(64).optional().default(''),
  customerName: z.string().trim().min(1).max(180),
  customerPhone: z.string().trim().max(40).optional().default(''),
  customerEmail: z.string().trim().max(180).optional().default(''),
  channel: orderChannelSchema.default('pos'),
  orderType: orderTypeSchema.optional().default('retail'),
  packageCode: z.string().trim().max(80).optional().default(''),
  investorName: z.string().trim().max(180).optional().default(''),
  receivingUnit: z.string().trim().max(200).optional().default(''),
  dueDate: optionalIsoDateSchema.optional().default(''),
  vatRate: z.number().min(0).max(100).optional().default(0),
  linkedPurchaseOrderIds: z.array(z.string().trim().min(1).max(64)).max(50).optional().default([]),
  warehouseId: z.string().trim().max(64).optional().default(''),
  warehouseName: z.string().trim().max(160).optional().default(''),
  deliveryMode: orderDeliveryModeSchema.optional().default('delivery'),
  shippingFee: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  shippingAddress: orderShippingAddressSchema.optional(),
  paymentMethod: orderPaymentMethodSchema.optional().default('cash'),
  bankInfo: z.string().trim().max(300).optional().default(''),
  paidAmount: z.number().int().min(0).max(9_999_999_999).optional(),
  items: z.array(orderItemInputSchema).min(1).max(100),
  discount: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  redeemPoints: z.number().int().min(0).max(10_000_000).optional().default(0),
  paymentStatus: orderPaymentStatusSchema.optional().default('unpaid'),
  status: orderStatusSchema.optional().default('pending'),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updateOrderSchema = z.object({
  status: orderStatusSchema.optional(),
  paymentStatus: orderPaymentStatusSchema.optional(),
  orderType: orderTypeSchema.optional(),
  packageCode: z.string().trim().max(80).optional(),
  investorName: z.string().trim().max(180).optional(),
  receivingUnit: z.string().trim().max(200).optional(),
  dueDate: optionalIsoDateSchema.optional(),
  vatRate: z.number().min(0).max(100).optional(),
  linkedPurchaseOrderIds: z.array(z.string().trim().min(1).max(64)).max(50).optional(),
  deliveryMode: orderDeliveryModeSchema.optional(),
  shippingFee: z.number().int().min(0).max(9_999_999_999).optional(),
  shippingAddress: orderShippingAddressSchema.optional(),
  paymentMethod: orderPaymentMethodSchema.optional(),
  bankInfo: z.string().trim().max(300).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const customerSegmentSchema = z.enum(['retail', 'vip', 'wholesale']);
export const customerGenderSchema = z.enum(['male', 'female', 'other', '']);

export const customerAddressInputSchema = z.object({
  id: z.string().trim().max(64).optional().default(''),
  label: z.string().trim().max(80).optional().default(''),
  recipientName: z.string().trim().max(180).optional().default(''),
  phone: z.string().trim().max(40).optional().default(''),
  street: z.string().trim().max(260).optional().default(''),
  ward: z.string().trim().max(120).optional().default(''),
  district: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().max(120).optional().default(''),
  country: z.string().trim().max(80).optional().default('Vietnam'),
  isDefault: z.boolean().optional().default(false),
});

export const customerBankAccountInputSchema = z.object({
  bankName: z.string().trim().max(120).optional().default(''),
  accountNumber: z.string().trim().max(60).optional().default(''),
  accountHolder: z.string().trim().max(160).optional().default(''),
  branch: z.string().trim().max(160).optional().default(''),
  isDefault: z.boolean().optional().default(false),
});

export const customerSocialLinksInputSchema = z.object({
  facebook: z.string().trim().max(300).optional().default(''),
  zalo: z.string().trim().max(300).optional().default(''),
  instagram: z.string().trim().max(300).optional().default(''),
  linkedin: z.string().trim().max(300).optional().default(''),
  website: z.string().trim().max(300).optional().default(''),
});

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1).max(180),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(180).optional().default(''),
  avatar: optionalSafeUrlSchema.optional().default(''),
  gender: customerGenderSchema.optional().default(''),
  birthday: optionalIsoDateSchema.optional().default(''),
  segment: customerSegmentSchema.optional().default('retail'),
  segmentCode: z.string().trim().max(40).optional().default(''),
  hubUserId: z.string().trim().max(120).optional().default(''),
  loyaltyPoints: z.number().int().min(0).max(100_000_000).optional().default(0),
  address: z.string().trim().max(400).optional().default(''),
  addresses: z.array(customerAddressInputSchema).max(20).optional().default([]),
  bankAccounts: z.array(customerBankAccountInputSchema).max(10).optional().default([]),
  socialLinks: customerSocialLinksInputSchema.optional(),
  note: z.string().trim().max(1000).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const updateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(180).optional(),
  phone: z.string().trim().max(40).optional(),
  email: z.string().trim().max(180).optional(),
  avatar: optionalSafeUrlSchema.optional(),
  gender: customerGenderSchema.optional(),
  birthday: optionalIsoDateSchema.optional(),
  segment: customerSegmentSchema.optional(),
  segmentCode: z.string().trim().max(40).optional(),
  hubUserId: z.string().trim().max(120).optional(),
  loyaltyPoints: z.number().int().min(0).max(100_000_000).optional(),
  address: z.string().trim().max(400).optional(),
  addresses: z.array(customerAddressInputSchema).max(20).optional(),
  bankAccounts: z.array(customerBankAccountInputSchema).max(10).optional(),
  socialLinks: customerSocialLinksInputSchema.optional(),
  note: z.string().trim().max(1000).optional(),
  active: z.boolean().optional(),
});

export const createCustomerSegmentSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid segment code')
    .transform((v) => v.toUpperCase()),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().default(''),
  defaultDiscountPercent: z.number().min(0).max(100).optional().default(0),
  freeShipping: z.boolean().optional().default(false),
  autoJoinCriteria: z
    .object({
      minSpent: z.number().int().min(0).max(9_999_999_999).optional().default(0),
      minOrders: z.number().int().min(0).max(100_000).optional().default(0),
    })
    .optional(),
  minSpent: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  minOrders: z.number().int().min(0).max(100_000).optional().default(0),
  sort: z.number().int().min(0).max(9999).optional().default(0),
  active: z.boolean().optional().default(true),
});

export const updateCustomerSegmentSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[A-Za-z0-9_-]+$/, 'Invalid segment code')
    .transform((v) => v.toUpperCase())
    .optional(),
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  defaultDiscountPercent: z.number().min(0).max(100).optional(),
  freeShipping: z.boolean().optional(),
  autoJoinCriteria: z
    .object({
      minSpent: z.number().int().min(0).max(9_999_999_999).optional(),
      minOrders: z.number().int().min(0).max(100_000).optional(),
    })
    .optional(),
  minSpent: z.number().int().min(0).max(9_999_999_999).optional(),
  minOrders: z.number().int().min(0).max(100_000).optional(),
  sort: z.number().int().min(0).max(9999).optional(),
  active: z.boolean().optional(),
});

export const attributeTypeSchema = z.enum(['item', 'content', 'category']);

export const createAttributeSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug: z.string().trim().max(160).optional().default(''),
  type: attributeTypeSchema.optional().default('item'),
  values: z.array(z.string().trim().min(1).max(160)).max(200).optional().default([]),
  sort: z.number().int().min(0).max(9999).optional().default(0),
});

export const updateAttributeSchema = createAttributeSchema.partial();

export const optionUiTypeSchema = z.enum(['text', 'color', 'image', 'dropdown', 'radio', 'checkbox']);

export const optionValueSchema = z.object({
  label: z.string().trim().min(1).max(100),
  value: z.string().trim().max(100).optional().default(''),
  meta: z.string().trim().max(500).optional().default(''),
});

export const createOptionSchema = z.object({
  title: z.string().trim().min(1).max(100),
  code: z.string().trim().max(50).optional().default(''),
  uiType: optionUiTypeSchema.optional().default('text'),
  values: z.array(optionValueSchema).max(200).optional().default([]),
});

export const updateOptionSchema = createOptionSchema.partial().extend({
  isDeleted: z.boolean().optional(),
});

export const dataFormatSchema = z.enum([
  'csv',
  'tsv',
  'json',
  'jsonl',
  'xml',
  'xlsx',
  'zip',
]);

export const dataEntitySchema = z.object({
  entity: z.string().trim().min(1).max(60),
});

export const dataExportSchema = dataEntitySchema.extend({
  format: dataFormatSchema,
});

export const dataImportPreviewSchema = dataEntitySchema.extend({
  format: dataFormatSchema,
  text: z.string().min(1).max(12_000_000),
  sheetName: z.string().trim().max(120).optional(),
});

export const dataImportCommitSchema = dataImportPreviewSchema.extend({
  mode: z.enum(['skip', 'update', 'fail']).default('skip'),
});

export const quotationStatusSchema = z.enum([
  'draft',
  'sent',
  'accepted',
  'rejected',
  'expired',
  'converted',
]);

export const quotationItemInputSchema = z.object({
  productId: z.string().trim().max(64).optional().default(''),
  sku: z.string().trim().max(64).optional().default(''),
  variantSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  uom: z.string().trim().max(40).optional().default(''),
  thumbnail: optionalSafeUrlSchema.optional().default(''),
  costPrice: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  unitPrice: z.number().int().min(0).max(9_999_999_999),
  quantity: z.number().int().min(1).max(100_000),
  note: z.string().trim().max(300).optional().default(''),
});

export const createQuotationSchema = z.object({
  title: z.string().trim().max(200).optional().default(''),
  customerId: z.string().trim().max(64).optional().default(''),
  customerName: z.string().trim().min(1).max(180),
  customerPhone: z.string().trim().max(40).optional().default(''),
  customerEmail: z.string().trim().max(180).optional().default(''),
  hubUserId: z.string().trim().max(120).optional().default(''),
  channel: z.enum(['admin', 'portal']).optional().default('admin'),
  orderType: orderTypeSchema.optional().default('wholesale'),
  packageCode: z.string().trim().max(80).optional().default(''),
  investorName: z.string().trim().max(180).optional().default(''),
  receivingUnit: z.string().trim().max(200).optional().default(''),
  vatRate: z.number().min(0).max(100).optional().default(0),
  status: z.enum(['draft', 'sent', 'accepted', 'rejected', 'expired']).optional().default('draft'),
  validUntil: z.union([z.string().trim().max(40), z.null()]).optional().default(''),
  warehouseId: z.string().trim().max(64).optional().default(''),
  items: z.array(quotationItemInputSchema).min(1).max(100),
  discount: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  shippingFee: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  note: z.string().trim().max(1000).optional().default(''),
  customerNote: z.string().trim().max(1000).optional().default(''),
  adminNote: z.string().trim().max(1000).optional().default(''),
  internalNote: z.string().trim().max(1000).optional().default(''),
});

export const updateQuotationSchema = z.object({
  title: z.string().trim().max(200).optional(),
  customerId: z.string().trim().max(64).optional(),
  customerName: z.string().trim().min(1).max(180).optional(),
  customerPhone: z.string().trim().max(40).optional(),
  customerEmail: z.string().trim().max(180).optional(),
  hubUserId: z.string().trim().max(120).optional(),
  orderType: orderTypeSchema.optional(),
  packageCode: z.string().trim().max(80).optional(),
  investorName: z.string().trim().max(180).optional(),
  receivingUnit: z.string().trim().max(200).optional(),
  vatRate: z.number().min(0).max(100).optional(),
  status: z.enum(['draft', 'sent', 'accepted', 'rejected', 'expired']).optional(),
  validUntil: z.union([z.string().trim().max(40), z.null()]).optional(),
  warehouseId: z.string().trim().max(64).optional(),
  items: z.array(quotationItemInputSchema).min(1).max(100).optional(),
  discount: z.number().int().min(0).max(9_999_999_999).optional(),
  shippingFee: z.number().int().min(0).max(9_999_999_999).optional(),
  note: z.string().trim().max(1000).optional(),
  customerNote: z.string().trim().max(1000).optional(),
  adminNote: z.string().trim().max(1000).optional(),
  internalNote: z.string().trim().max(1000).optional(),
});

export const portalQuotationActionSchema = z.object({
  quotationId: z.string().trim().min(1).max(64),
  action: z.enum(['accept', 'reject']),
  customerNote: z.string().trim().max(600).optional(),
});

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

export const purchaseOrderStatusSchema = z.enum([
  'draft',
  'ordered',
  'partial',
  'received',
  'cancelled',
]);

export const purchaseOrderItemInputSchema = z.object({
  productId: z.string().trim().max(64).optional().default(''),
  sku: z.string().trim().max(64).optional().default(''),
  variantSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(100_000),
  unitCost: z.number().int().min(0).max(9_999_999_999),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().trim().max(64).optional().default(''),
  supplierName: z.string().trim().min(1).max(180),
  warehouseId: z.string().trim().max(64).optional().default(''),
  warehouseName: z.string().trim().max(160).optional().default(''),
  linkedOrderId: z.string().trim().max(64).optional().default(''),
  linkedOrderCode: z.string().trim().max(40).optional().default(''),
  packageCode: z.string().trim().max(80).optional().default(''),
  orderedDate: optionalIsoDateSchema.optional().default(''),
  expectedDeliveryDate: optionalIsoDateSchema.optional().default(''),
  items: z.array(purchaseOrderItemInputSchema).min(1).max(100),
  status: z.enum(['draft', 'ordered', 'received', 'cancelled']).optional().default('ordered'),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updatePurchaseOrderSchema = z.object({
  status: purchaseOrderStatusSchema.optional(),
  warehouseId: z.string().trim().max(64).optional(),
  warehouseName: z.string().trim().max(160).optional(),
  linkedOrderId: z.string().trim().max(64).optional(),
  linkedOrderCode: z.string().trim().max(40).optional(),
  packageCode: z.string().trim().max(80).optional(),
  orderedDate: optionalIsoDateSchema.optional(),
  expectedDeliveryDate: optionalIsoDateSchema.optional(),
  note: z.string().trim().max(1000).optional(),
});

export const receivePurchaseOrderSchema = z.object({
  warehouseId: z.string().trim().max(64).optional().default(''),
  warehouseName: z.string().trim().max(160).optional().default(''),
  note: z.string().trim().max(600).optional().default(''),
  items: z
    .array(
      z
        .object({
          index: z.number().int().min(0).max(200).optional(),
          lineIndex: z.number().int().min(0).max(200).optional(),
          receiveQty: z.number().int().min(0).max(100_000).default(0),
          rejectQty: z.number().int().min(0).max(100_000).optional().default(0),
          rejectNote: z.string().trim().max(300).optional().default(''),
        })
        .refine((v) => v.index !== undefined || v.lineIndex !== undefined, {
          message: 'Line index is required',
        })
        .refine((v) => v.receiveQty + (v.rejectQty ?? 0) >= 1, {
          message: 'Receive or reject quantity must be at least 1',
        })
    )
    .min(1)
    .max(100),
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

export const staffWorkStatusSchema = z.enum(['probation', 'official', 'resigned']);

export const staffAllowanceItemSchema = z.object({
  title: z.string().trim().min(1).max(120),
  amount: z.number().int().min(0).max(9_999_999_999),
});

export const createStaffSchema = z.object({
  fullName: z.string().trim().min(1).max(180),
  department: z.string().trim().min(1).max(120),
  position: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().trim().max(180).optional().default(''),
  hubUserId: z.string().trim().max(120).optional().default(''),
  workStatus: staffWorkStatusSchema.optional().default('official'),
  jobDescription: z.string().trim().max(2000).optional().default(''),
  baseSalary: z.number().int().min(0).max(9_999_999_999),
  allowance: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  allowances: z.array(staffAllowanceItemSchema).max(20).optional().default([]),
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

export const mediaFolderSchema = z.enum([
  'products',
  'posts',
  'branding',
  'banners',
  'documents',
  'general',
]);

export const mediaProviderSchema = z.enum([
  'local',
  'link',
  'cloudinary',
  's3',
  'external',
]);

export const mediaResourceTypeSchema = z.enum([
  'image',
  'video',
  'audio',
  'document',
  'model3d',
  'other',
]);

export const mediaStatusSchema = z.enum([
  'uploading',
  'processing',
  'ready',
  'failed',
  'archived',
]);

const safeMediaUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine(
    (val) =>
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      (val.startsWith('/') && !val.startsWith('//')),
    'Invalid media URL'
  );

export const createMediaSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  url: safeMediaUrlSchema,
  provider: mediaProviderSchema.optional(),
  folder: mediaFolderSchema.optional().default('general'),
  resourceType: mediaResourceTypeSchema.optional(),
  mimeType: z.string().trim().max(80).optional(),
  sizeKb: z.number().int().min(0).max(500_000).optional().default(0),
  width: z.number().int().min(0).max(20_000).optional().default(0),
  height: z.number().int().min(0).max(20_000).optional().default(0),
  alt: localizedStringRecordSchema.optional().default({}),
  tags: z.array(z.string().trim().max(40)).max(25).optional().default([]),
  sourceNote: z.string().trim().max(300).optional().default(''),
  isFavorite: z.boolean().optional().default(false),
  uploadedBy: z.string().trim().max(120).optional(),
});

export const bulkMediaLinksSchema = z.object({
  urls: z.array(safeMediaUrlSchema).min(1).max(30),
  folder: mediaFolderSchema.optional().default('general'),
  tags: z.array(z.string().trim().max(40)).max(25).optional().default([]),
  sourceNote: z.string().trim().max(300).optional().default(''),
});

export const updateMediaSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  url: safeMediaUrlSchema.optional(),
  folder: mediaFolderSchema.optional(),
  alt: localizedStringRecordSchema.optional(),
  tags: z.array(z.string().trim().max(40)).max(25).optional(),
  sourceNote: z.string().trim().max(300).optional(),
  isFavorite: z.boolean().optional(),
  width: z.number().int().min(0).max(20_000).optional(),
  height: z.number().int().min(0).max(20_000).optional(),
  sizeKb: z.number().int().min(0).max(500_000).optional(),
  status: mediaStatusSchema.optional(),
  isDeleted: z.boolean().optional(),
  trackUsage: z.boolean().optional(),
});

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
  'data',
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
  staffIds: z.array(z.string().trim().min(1).max(64)).max(100).optional().default([]),
  staffNames: z.array(z.string().trim().min(1).max(160)).max(100).optional().default([]),
  active: z.boolean().optional().default(true),
  isDefault: z.boolean().optional().default(false),
});

export const updateWarehouseSchema = createWarehouseSchema.partial();

export const stockMovementTypeSchema = z.enum(['import', 'export', 'transfer', 'adjust']);

export const createStockMovementSchema = z.object({
  type: stockMovementTypeSchema,
  productId: z.string().trim().min(1).max(64),
  productSku: z.string().trim().max(64).optional().default(''),
  variantSku: z.string().trim().max(64).optional().default(''),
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

export const createStockMovementBatchLineSchema = z.object({
  productId: z.string().trim().min(1).max(64),
  productSku: z.string().trim().max(64).optional().default(''),
  variantSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1).max(1_000_000),
  note: z.string().trim().max(400).optional().default(''),
});

export const createStockMovementBatchSchema = z.object({
  type: stockMovementTypeSchema,
  direction: z.enum(['in', 'out']).optional().default('in'),
  warehouseId: z.string().trim().min(1).max(64),
  warehouseName: z.string().trim().min(1).max(160),
  toWarehouseId: z.string().trim().max(64).optional().default(''),
  toWarehouseName: z.string().trim().max(160).optional().default(''),
  referenceCode: z.string().trim().max(64).optional().default(''),
  note: z.string().trim().max(600).optional().default(''),
  actor: z.string().trim().max(120).optional().default(''),
  items: z.array(createStockMovementBatchLineSchema).min(1).max(100),
});

export const staticPageTemplateSchema = z.enum(['standard', 'landing', 'policy', 'contact']);
export const staticPageStatusSchema = z.enum(['published', 'draft']);

export const createStaticPageSchema = z.object({
  title: localizedStringRecordSchema,
  slug: localizedStringRecordSchema.optional().default({}),
  body: localizedHtmlRecordSchema.optional().default({}),
  seoTitle: localizedStringRecordSchema.optional().default({}),
  seoDescription: localizedStringRecordSchema.optional().default({}),
  seoKeywords: z.array(z.string().trim().max(80)).max(30).optional().default([]),
  model3d: productModel3DSchema.nullable().optional(),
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

// --- Phase 5: Shipping, Finance Debts/Payments, HR Attendance & Payroll ---

export const shippingEnvironmentSchema = z.enum(['sandbox', 'production']);
export const shippingPayerSchema = z.enum(['shop', 'customer']);
export const shipmentStatusSchema = z.enum([
  'draft',
  'ready_to_pick',
  'picking',
  'picked',
  'delivering',
  'delivered',
  'delivery_failed',
  'returning',
  'returned',
  'cancelled',
]);

export const shippingRateCardSchema = z.object({
  baseFee: z.number().int().min(0).max(99_999_999).optional().default(30000),
  perKgFee: z.number().int().min(0).max(99_999_999).optional().default(5000),
  codFeePercent: z.number().min(0).max(20).optional().default(1),
  freeShipThreshold: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  estimatedDaysMin: z.number().int().min(1).max(30).optional().default(1),
  estimatedDaysMax: z.number().int().min(1).max(45).optional().default(3),
});

export const shippingCarrierSettingsSchema = z.object({
  defaultServiceCode: z.string().trim().max(64).optional().default('STANDARD'),
  payer: shippingPayerSchema.optional().default('shop'),
  autoCompleteOrderOnDelivered: z.boolean().optional().default(true),
  defaultNote: z.string().trim().max(400).optional().default(''),
});

export const shippingCarrierCredentialsSchema = z.object({
  username: z.string().trim().max(180).optional(),
  password: z.string().max(400).optional(),
  appId: z.string().trim().max(180).optional(),
  appSecret: z.string().max(400).optional(),
  customerCode: z.string().trim().max(120).optional(),
  accessToken: z.string().max(1000).optional(),
  webhookSecret: z.string().max(400).optional(),
});

export const createShippingCarrierSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid carrier code')
    .transform((v) => v.toLowerCase()),
  title: z.string().trim().min(1).max(160),
  logo: optionalSafeUrlSchema.optional().default(''),
  environment: shippingEnvironmentSchema.optional().default('sandbox'),
  isConnected: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
  isDefault: z.boolean().optional().default(false),
  rateCard: shippingRateCardSchema.optional().default({
    baseFee: 30000,
    perKgFee: 5000,
    codFeePercent: 1,
    freeShipThreshold: 0,
    estimatedDaysMin: 1,
    estimatedDaysMax: 3,
  }),
  settings: shippingCarrierSettingsSchema.optional().default({
    defaultServiceCode: 'STANDARD',
    payer: 'shop',
    autoCompleteOrderOnDelivered: true,
    defaultNote: '',
  }),
  credentials: shippingCarrierCredentialsSchema.optional(),
});

export const updateShippingCarrierSchema = createShippingCarrierSchema.partial().omit({ code: true });

export const calculateShippingFeeSchema = z.object({
  carrierCode: z.string().trim().max(40).optional(),
  weightGrams: z.number().int().min(1).max(500_000).default(500),
  orderValue: z.number().int().min(0).max(9_999_999_999).default(0),
  codAmount: z.number().int().min(0).max(9_999_999_999).default(0),
  zone: z.enum(['inner_city', 'provincial', 'remote']).optional().default('inner_city'),
  serviceTier: z.enum(['standard', 'express']).optional().default('standard'),
});

export const shipmentLineSchema = z.object({
  productId: z.string().trim().max(64).optional().default(''),
  sku: z.string().trim().max(64).optional().default(''),
  variantSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(240),
  quantity: z.number().int().min(1).max(1_000_000),
});

export const createShipmentSchema = z.object({
  orderId: z.string().trim().max(64).optional().default(''),
  orderCode: z.string().trim().min(1).max(64),
  carrierCode: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .transform((v) => v.toLowerCase()),
  carrierName: z.string().trim().max(160).optional().default(''),
  trackingNumber: z.string().trim().max(120).optional().default(''),
  status: shipmentStatusSchema.optional().default('ready_to_pick'),
  customerName: z.string().trim().min(1).max(180),
  customerPhone: z.string().trim().max(40).optional().default(''),
  shippingAddress: z.string().trim().max(400).optional().default(''),
  weight: z.number().int().min(1).max(500_000).optional().default(500),
  codAmount: z.number().int().min(0).max(9_999_999_999).optional().default(0),
  shippingFee: z.number().int().min(0).max(99_999_999).optional().default(0),
  payer: shippingPayerSchema.optional().default('shop'),
  note: z.string().trim().max(600).optional().default(''),
  items: z.array(shipmentLineSchema).max(100).optional().default([]),
});

export const updateShipmentSchema = z.object({
  status: shipmentStatusSchema.optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  location: z.string().trim().max(240).optional().default(''),
  description: z.string().trim().max(500).optional().default(''),
  shippingFee: z.number().int().min(0).max(99_999_999).optional(),
  codAmount: z.number().int().min(0).max(9_999_999_999).optional(),
  note: z.string().trim().max(600).optional(),
  items: z.array(shipmentLineSchema).max(100).optional(),
});

export const recordFinancePaymentSchema = z.object({
  targetType: z.enum(['order', 'supplier']),
  targetId: z.string().trim().min(1).max(64),
  amount: z.number().int().min(1).max(9_999_999_999),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'card']).optional().default('bank_transfer'),
  note: z.string().trim().max(600).optional().default(''),
});

export const attendanceShiftSchema = z.enum(['morning', 'afternoon', 'full']);
export const attendanceStatusSchema = z.enum([
  'present',
  'late',
  'half_day',
  'leave_paid',
  'leave_unpaid',
  'absent',
]);

export const upsertAttendanceSchema = z.object({
  staffId: z.string().trim().min(1).max(64),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)'),
  shift: attendanceShiftSchema.optional().default('full'),
  warehouseId: z.string().trim().max(64).optional().default(''),
  warehouseName: z.string().trim().max(160).optional().default(''),
  checkIn: z.string().trim().max(16).optional().default(''),
  checkOut: z.string().trim().max(16).optional().default(''),
  status: attendanceStatusSchema.optional().default('present'),
  workUnits: z.number().min(0).max(2).optional(),
  note: z.string().trim().max(500).optional().default(''),
});

export const generatePayrollSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2100),
  standardWorkDays: z.number().int().min(1).max(31).optional().default(26),
});

export const updatePayrollSchema = z.object({
  actualWorkDays: z.number().min(0).max(62).optional(),
  standardWorkDays: z.number().int().min(1).max(31).optional(),
  allowancesTotal: z.number().int().min(0).max(9_999_999_999).optional(),
  bonus: z.number().int().min(0).max(9_999_999_999).optional(),
  deduction: z.number().int().min(0).max(9_999_999_999).optional(),
  status: z.enum(['draft', 'locked', 'paid']).optional(),
  paymentMethod: z.enum(['cash', 'bank_transfer', 'card']).optional().default('bank_transfer'),
  note: z.string().trim().max(600).optional(),
});

// --- Phase 6: SEO Content Redirects (content_redirects) ---

const safeRedirectFromPathSchema = z
  .string()
  .trim()
  .min(1, 'Source path is required')
  .max(512)
  .refine(
    (val) =>
      val.startsWith('/') &&
      !val.startsWith('//') &&
      !/[\r\n\0]/.test(val) &&
      !/^(javascript|data|vbscript):/i.test(val),
    'Source path must start with "/" and contain no control characters'
  );

const safeRedirectToPathSchema = z
  .string()
  .trim()
  .min(1, 'Target path or URL is required')
  .max(1024)
  .refine((val) => {
    if (/[\r\n\0]/.test(val)) return false;
    if (/^(javascript|data|vbscript):/i.test(val)) return false;
    if (val.startsWith('/') && !val.startsWith('//')) return true;
    if (/^https?:\/\//i.test(val)) {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    }
    return false;
  }, 'Target must be a relative path starting with "/" or a valid http(s) URL');

export const redirectStatusCodeSchema = z.union([
  z.literal(301),
  z.literal(302),
  z.literal(307),
  z.literal(308),
]);

export const redirectMatchTypeSchema = z.enum(['exact', 'prefix']);

export const createContentRedirectSchema = z.object({
  fromPath: safeRedirectFromPathSchema,
  toPath: safeRedirectToPathSchema,
  statusCode: redirectStatusCodeSchema.optional().default(301),
  matchType: redirectMatchTypeSchema.optional().default('exact'),
  active: z.boolean().optional().default(true),
  note: z.string().trim().max(400).optional().default(''),
});

export const updateContentRedirectSchema = createContentRedirectSchema.partial();

// --- Priority 2.6: Async Exports & Scheduled Backups ---

export const backgroundJobTypeSchema = z.enum([
  'export_orders',
  'export_finance',
  'export_inventory',
  'export_stock_movements',
  'snapshot_backup',
]);

export const createBackgroundJobSchema = z.object({
  type: backgroundJobTypeSchema,
  filters: z
    .object({
      status: z.string().trim().max(40).optional(),
      channel: z.string().trim().max(40).optional(),
      txType: z.enum(['income', 'expense']).optional(),
      movementType: z.enum(['import', 'export', 'transfer', 'adjust']).optional(),
      dateFrom: z.string().trim().max(40).optional(),
      dateTo: z.string().trim().max(40).optional(),
    })
    .optional()
    .default({}),
});

export const triggerScheduledBackupSchema = z.object({
  minIntervalHours: z.number().int().min(1).max(720).optional().default(12),
  retentionDays: z.number().int().min(1).max(365).optional().default(14),
  force: z.boolean().optional().default(false),
  sync: z.boolean().optional().default(false),
});

// --- In-House Multi-Stop Delivery Dispatch & Scheduling ---

export const deliveryTimeSlotSchema = z.enum(['morning', 'afternoon', 'evening', 'all_day']);

export const deliveryDispatchStatusSchema = z.enum([
  'unscheduled',
  'scheduled',
  'in_transit',
  'delivered',
  'rescheduled',
  'accepted',
  'cancelled',
]);

export const deliveryTripStatusSchema = z.enum([
  'planned',
  'dispatched',
  'in_progress',
  'completed',
  'cancelled',
]);

const isoDateOptionalSchema = z
  .string()
  .trim()
  .max(20)
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Date must be YYYY-MM-DD');

export const deliveryDispatchLineSchema = z.object({
  productId: z.string().trim().max(64).optional().default(''),
  sku: z.string().trim().max(64).optional().default(''),
  variantSku: z.string().trim().max(64).optional().default(''),
  productName: z.string().trim().min(1).max(240),
  spec: z.string().trim().max(600).optional().default(''),
  uom: z.string().trim().max(40).optional().default(''),
  quantity: z.number().int().min(1).max(1_000_000),
  deliveredQuantity: z.number().int().min(0).max(1_000_000).optional().default(0),
});

export const createDeliveryDispatchSchema = z.object({
  orderId: z.string().trim().max(64).optional().default(''),
  orderCode: z.string().trim().max(64).optional().default(''),
  packageCode: z.string().trim().max(120).optional().default(''),
  investorName: z.string().trim().max(200).optional().default(''),
  tripId: z.string().trim().max(64).optional().default(''),
  stopOrder: z.number().int().min(0).max(999).optional().default(0),
  area: z.string().trim().max(160).optional().default(''),
  destinationName: z.string().trim().min(1).max(200),
  deliveryAddress: z.string().trim().max(400).optional().default(''),
  recipientName: z.string().trim().max(160).optional().default(''),
  recipientPhone: z.string().trim().max(40).optional().default(''),
  installationNote: z.string().trim().max(500).optional().default(''),
  items: z.array(deliveryDispatchLineSchema).min(1).max(100),
  scheduledDate: isoDateOptionalSchema.optional().default(''),
  timeSlot: deliveryTimeSlotSchema.optional().default('all_day'),
  driverStaffId: z.string().trim().max(64).optional().default(''),
  driverName: z.string().trim().max(160).optional().default(''),
  driverPhone: z.string().trim().max(40).optional().default(''),
  installerNames: z.array(z.string().trim().max(120)).max(15).optional().default([]),
  vehicleLabel: z.string().trim().max(120).optional().default(''),
  deliveryMode: z.enum(['internal', 'hired_vehicle', 'carrier']).optional().default('internal'),
  carrierCode: z.string().trim().toLowerCase().max(64).optional().default('internal'),
  carrierName: z.string().trim().max(160).optional().default(''),
  trackingNumber: z.string().trim().max(120).optional().default(''),
  shippingFee: z.number().finite().min(0).max(1_000_000_000).optional().default(0),
  feePayer: z.enum(['shop', 'customer']).optional().default('shop'),
  feeNote: z.string().trim().max(500).optional().default(''),
  status: deliveryDispatchStatusSchema.optional(),
  proofImages: z.array(optionalSafeUrlSchema).max(12).optional().default([]),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updateDeliveryDispatchSchema = z.object({
  packageCode: z.string().trim().max(120).optional(),
  investorName: z.string().trim().max(200).optional(),
  tripId: z.string().trim().max(64).optional(),
  stopOrder: z.number().int().min(0).max(999).optional(),
  area: z.string().trim().max(160).optional(),
  destinationName: z.string().trim().min(1).max(200).optional(),
  deliveryAddress: z.string().trim().max(400).optional(),
  recipientName: z.string().trim().max(160).optional(),
  recipientPhone: z.string().trim().max(40).optional(),
  installationNote: z.string().trim().max(500).optional(),
  items: z.array(deliveryDispatchLineSchema).min(1).max(100).optional(),
  scheduledDate: isoDateOptionalSchema.optional(),
  timeSlot: deliveryTimeSlotSchema.optional(),
  driverStaffId: z.string().trim().max(64).optional(),
  driverName: z.string().trim().max(160).optional(),
  driverPhone: z.string().trim().max(40).optional(),
  installerNames: z.array(z.string().trim().max(120)).max(15).optional(),
  vehicleLabel: z.string().trim().max(120).optional(),
  deliveryMode: z.enum(['internal', 'hired_vehicle', 'carrier']).optional(),
  carrierCode: z.string().trim().toLowerCase().max(64).optional(),
  carrierName: z.string().trim().max(160).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  shippingFee: z.number().finite().min(0).max(1_000_000_000).optional(),
  feePayer: z.enum(['shop', 'customer']).optional(),
  feeNote: z.string().trim().max(500).optional(),
  status: deliveryDispatchStatusSchema.optional(),
  proofImages: z.array(optionalSafeUrlSchema).max(12).optional(),
  note: z.string().trim().max(1000).optional(),
  logLocation: z.string().trim().max(200).optional(),
  logDescription: z.string().trim().max(400).optional(),
});

export const createDeliveryTripSchema = z.object({
  title: z.string().trim().min(1).max(200),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Scheduled date must be YYYY-MM-DD'),
  timeSlot: deliveryTimeSlotSchema.optional().default('all_day'),
  area: z.string().trim().max(160).optional().default(''),
  driverStaffId: z.string().trim().max(64).optional().default(''),
  driverName: z.string().trim().max(160).optional().default(''),
  driverPhone: z.string().trim().max(40).optional().default(''),
  installerStaffIds: z.array(z.string().trim().max(64)).max(15).optional().default([]),
  installerNames: z.array(z.string().trim().max(120)).max(15).optional().default([]),
  vehicleLabel: z.string().trim().max(120).optional().default(''),
  status: deliveryTripStatusSchema.optional().default('planned'),
  dispatchIds: z.array(z.string().trim().min(1).max(64)).max(100).optional().default([]),
  note: z.string().trim().max(1000).optional().default(''),
});

export const updateDeliveryTripSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  scheduledDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Scheduled date must be YYYY-MM-DD')
    .optional(),
  timeSlot: deliveryTimeSlotSchema.optional(),
  area: z.string().trim().max(160).optional(),
  driverStaffId: z.string().trim().max(64).optional(),
  driverName: z.string().trim().max(160).optional(),
  driverPhone: z.string().trim().max(40).optional(),
  installerStaffIds: z.array(z.string().trim().max(64)).max(15).optional(),
  installerNames: z.array(z.string().trim().max(120)).max(15).optional(),
  vehicleLabel: z.string().trim().max(120).optional(),
  status: deliveryTripStatusSchema.optional(),
  dispatchIds: z.array(z.string().trim().min(1).max(64)).max(100).optional(),
  syncStopsToTrip: z.boolean().optional().default(true),
  note: z.string().trim().max(1000).optional(),
});

export const pricingColumnKeySchema = z.enum([
  'barcode',
  'basePrice',
  'salePrice',
  'lastImportPrice',
  'stock',
  'status',
  'type',
  'isActive',
  'views',
  'sales',
  'createdAt',
  'sku',
]);

export const pricingConfigSchema = z.object({
  titleVi: z.string().trim().min(1).max(100),
  titleEn: z.string().trim().max(100).optional().default(''),
  group: z.enum(['default', 'prices']).default('default'),
  columns: z.array(pricingColumnKeySchema).max(30).default([]),
  priceColumns: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
  statuses: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  sort: z.number().int().min(0).max(9999).optional(),
});

export const updatePricingConfigSchema = pricingConfigSchema.partial();

