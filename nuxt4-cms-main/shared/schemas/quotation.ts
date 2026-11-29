import { z } from 'zod'

export const quotationItemInputSchema = (t: any) => z.object({
  _id: z.string().optional(),
  itemId: z.string().min(1, t('error.required', 'Item is required')),
  variantId: z.string().nullable().optional(),
  supplierId: z.string().nullable().optional(),
  itemName: z.string().nullish(),
  sku: z.string().nullish(),
  attributes: z.union([z.record(z.string(), z.any()), z.array(z.any())]).nullish(),
  thumbnail: z.preprocess((value) => {
    if (value === null || value === undefined) return undefined
    if (typeof value === 'string') return value
    if (typeof value === 'object') return (value as any).url || (value as any).secure_url || undefined
    return undefined
  }, z.string().optional()),
  uom: z.string().nullish(),
  importPrice: z.coerce.number().min(0).optional(),
  basePrice: z.coerce.number().min(0).optional(),
  quotedPrice: z.coerce.number().min(0).optional(),
  requestedPrice: z.coerce.number().min(0).nullable().optional(),
  quantity: z.coerce.number().min(1, t('error.min_quantity', 'Quantity must be at least 1')).default(1),
  note: z.string().nullish()
})

export const quotationAddressSchema = () => z.object({
  fullName: z.string().default(''),
  phone: z.string().default(''),
  street: z.string().default(''),
  ward: z.string().default(''),
  district: z.string().default(''),
  city: z.string().default(''),
  country: z.string().default('Vietnam')
}).optional()

export const createAdminQuotationSchema = (t: any) => z.object({
  customerId: z.string().min(1, t('error.required', 'Customer is required')),
  assignedStaffId: z.string().nullable().optional(),
  warehouseId: z.string().nullable().optional(),
  validUntil: z.coerce.number().nullable().optional(),
  items: z.array(quotationItemInputSchema(t)).min(1, t('error.one_item_required', 'At least one item is required')),
  discountAmount: z.coerce.number().min(0).default(0),
  shippingFee: z.coerce.number().min(0).default(0),
  shippingAddress: quotationAddressSchema(),
  customerNote: z.string().optional().default(''),
  adminNote: z.string().optional().default(''),
  internalNote: z.string().optional().default(''),
  action: z.enum(['draft', 'send_quote', 'confirm']).optional().default('draft')
})

export const updateAdminQuotationSchema = (t: any) => z.object({
  customerId: z.string().optional(),
  assignedStaffId: z.string().nullable().optional(),
  warehouseId: z.string().nullable().optional(),
  validUntil: z.coerce.number().nullable().optional(),
  items: z.array(quotationItemInputSchema(t)).optional(),
  discountAmount: z.coerce.number().min(0).optional(),
  shippingFee: z.coerce.number().min(0).optional(),
  shippingAddress: quotationAddressSchema(),
  customerNote: z.string().optional(),
  adminNote: z.string().optional(),
  internalNote: z.string().optional(),
  action: z.enum(['save', 'send_quote', 'confirm', 'reject', 'cancel']).optional()
})

export const createCustomerQuotationSchema = (t: any) => z.object({
  warehouseId: z.string().nullable().optional(),
  items: z.array(z.object({
    itemId: z.string().min(1, t('error.required', 'Item is required')),
    variantId: z.string().nullable().optional(),
    quantity: z.coerce.number().min(1).default(1),
    requestedPrice: z.coerce.number().min(0).nullable().optional(),
    note: z.string().optional()
  })).min(1, t('error.one_item_required', 'At least one item is required')),
  shippingAddress: quotationAddressSchema(),
  customerNote: z.string().optional().default(''),
  action: z.enum(['draft', 'submit']).optional().default('submit')
})

export const updateCustomerQuotationSchema = (t: any) => z.object({
  items: z.array(z.object({
    _id: z.string().optional(),
    itemId: z.string().min(1),
    variantId: z.string().nullable().optional(),
    quantity: z.coerce.number().min(1).default(1),
    requestedPrice: z.coerce.number().min(0).nullable().optional(),
    note: z.string().optional()
  })).optional(),
  shippingAddress: quotationAddressSchema(),
  customerNote: z.string().optional(),
  action: z.enum(['draft', 'submit', 'request_revision', 'confirm', 'cancel']).optional()
})
