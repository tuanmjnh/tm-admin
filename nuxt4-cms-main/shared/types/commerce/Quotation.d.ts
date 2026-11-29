import type { QuotationStatus } from '../../utils/constants'

declare global {
  namespace Models {
    interface QuotationItem {
      _id?: string
      itemId: string | Item
      variantId?: string | null
      supplierId?: string | null

      itemName: string
      sku?: string
      attributes?: Record<string, any>
      thumbnail?: string
      uom?: string

      importPrice?: number
      basePrice: number
      quotedPrice: number
      requestedPrice?: number | null
      quantity: number
      note?: string
    }

    interface Quotation {
      _id: string
      code: string
      version: number
      customerId: string | Customer
      userId: string | User
      assignedStaffId?: string | User | null
      channel: 'admin' | 'portal'
      status: QuotationStatus
      validUntil?: number | null
      warehouseId?: string | Warehouse | null
      convertedOrderId?: string | Order | null

      items: QuotationItem[]

      itemsPrice: number
      discountAmount: number
      shippingFee: number
      totalAmount: number
      estimatedCost?: number
      estimatedProfit?: number

      shippingAddress?: {
        fullName: string
        phone: string
        street: string
        city: string
        ward?: string
        district?: string
        country: string
      }

      customerNote?: string
      adminNote?: string
      internalNote?: string

      isDeleted?: boolean
      deletedAt?: number | null
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }
  }
}
