import { z } from 'zod'

export const createInventorySchema = (t: any) => z.object({
  _id: z.string().optional(),
  itemId: z.string().min(1, t('error.required')),
  variantId: z.string().optional(),
  warehouseId: z.string().min(1, t('error.required')),
  sku: z.string().optional(),
  quantityOnHand: z.coerce.number().default(0),
  quantityReserved: z.coerce.number().default(0),
  binLocation: z.string().max(50, t('error.max_chars', { max: 50 })).optional().or(z.literal('')),
  lowStockThreshold: z.coerce.number().default(0)
})

export type InventoryInput = z.infer<ReturnType<typeof createInventorySchema>>

/**
 * Schema for Stock Adjustment/Movement (Import, Export, Transfer)
 */
export const stockAdjustmentSchema = (t: any) => z.object({
  type: z.enum(['import', 'export', 'transfer', 'adjustment', 'damaged', 'return_order']).optional(),
  warehouse: z.string().min(1, t('error.required')),
  toWarehouse: z.string().optional(),
  items: z.array(z.object({
    item: z.string().min(1, t('error.required')),
    variant: z.string().optional().nullable(),
    quantity: z.coerce.number(t('error.invalid_number')).min(1, t('error.required')),
    unitCost: z.coerce.number(t('error.invalid_number')).min(0).default(0),
    imeiCodes: z.array(z.string()).optional()
  })).min(1, t('error.required')),
  note: z.string().max(500, t('error.max_chars', { max: 500 })).optional().or(z.literal('')),
  reference: z.string().max(100, t('error.max_chars', { max: 100 })).optional().or(z.literal(''))
}).refine(data => {
  if (data.type === 'transfer' && !data.toWarehouse) return false
  if (data.type === 'transfer' && data.warehouse === data.toWarehouse) return false
  return true
}, {
  message: 'Invalid destination warehouse',
  path: ['toWarehouse']
})

export type StockAdjustmentInput = z.infer<ReturnType<typeof stockAdjustmentSchema>>
