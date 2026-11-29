import { z } from 'zod'

export const createPurchaseOrderSchema = (t: any) => z.object({
  _id: z.string().optional(),
  supplierId: z.string().min(1, t('error.required')),
  warehouseId: z.string().min(1, t('error.required')),
  items: z.array(z.object({
    itemId: z.string().min(1),
    variantId: z.string().optional(),
    sku: z.string().optional(),
    quantity: z.coerce.number().min(1),
    purchasePrice: z.coerce.number().min(0)
  })).min(1, t('error.one_item_required')).default([]),
  reconcileNote: z.string().optional(),
  totalAmount: z.coerce.number().default(0),
  paidAmount: z.coerce.number().default(0),
  paymentMethod: z.string().optional(),
  bankingDetails: z.object({
    bankName: z.string().optional(),
    number: z.string().optional(),
    owner: z.string().optional(),
    qrCode: z.any().optional()
  }).optional(),
  status: z.enum(['draft', 'ordered', 'receiving', 'pending', 'completed', 'cancelled']).default('draft'),
  paymentStatus: z.enum(['unpaid', 'paid', 'partial', 'refunded']).default('unpaid'),
  expectedDeliveryDate: z.coerce.number().optional(),
  isDeleted: z.boolean().default(false)
})

export type PurchaseOrderInput = z.infer<ReturnType<typeof createPurchaseOrderSchema>>
