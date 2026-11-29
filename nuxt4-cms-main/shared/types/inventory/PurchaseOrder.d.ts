import type { PurchaseOrderStatus, PaymentStatus, PaymentMethod } from '../utils/constants'

declare global {
  namespace Models {
    interface PurchasedItem {
      itemId: string | Item
      variantId?: string
      sku?: string
      title?: LocalizedString
      quantity: number // For backward compatibility (will always be == orderedQuantity)

      // Reconciliation Fields
      orderedQuantity?: number // Number ordered
      receivedQuantity?: number // Number actually received
      rejectedQuantity?: number // Number rejected/damaged
      note?: string // Reason for discrepancy

      purchasePrice?: number
      price?: number // Alias
      imeiCodes?: string[]

      // Virtual/Populated
      item?: Item
      variant?: any
    }

    interface PurchaseOrder {
      _id: string
      code?: string // auto-generated
      supplierId?: string | Supplier
      warehouseId?: string | Warehouse

      items: PurchasedItem[]
      reconcileNote?: string
      totalAmount?: number
      orderedTotalAmount?: number
      status: PurchaseOrderStatus
      paymentStatus: PaymentStatus
      paidAmount?: number
      paymentMethod?: PaymentMethod
      bankingDetails?: {
        bankName?: string
        number?: string
        owner?: string
        qrCode?: any
      }
      expectedDeliveryDate?: number
      createdBy?: string | User
      transactions?: PaymentTransaction[]

      isDeleted?: boolean
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
      deletedAt?: number
    }
  }
}
