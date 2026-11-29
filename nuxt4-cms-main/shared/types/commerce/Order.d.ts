import type { OrderStatus, PaymentStatus, PaymentMethod, TransactionSource } from '../utils/constants'

declare global {
  namespace Models {

    interface OrderItem {
      _id: string
      itemId: string | Item
      variantId?: string
      supplierId?: string

      // Snapshot data
      itemName: string
      sku?: string
      attributes?: Record<string, any>
      price: number
      quantity: number
      thumbnail?: string
      returnedQuantity?: number
    }

    interface Order {
      _id: string
      code: string
      customerId: string | Customer
      userId?: string | User
      warehouseId?: string

      shippingAddress: {
        fullName: string
        phone: string
        street: string
        ward?: string
        district?: string
        city: string
        country: string
      }

      items: OrderItem[]

      // Financials
      itemsPrice: number
      shippingFee: number
      discountAmount: number
      totalAmount: number
      currency: string

      // Status
      orderStatus: OrderStatus
      paymentStatus: PaymentStatus
      paymentMethod: PaymentMethod
      paidAmount?: number
      channel: TransactionSource

      bankingDetails?: {
        bankName?: string
        number?: string
        owner?: string
        qrCode?: string | Common.IFileAttach | null
      }

      note?: string
      shippingInfo?: {
        shipmentId?: string
        carrierCode?: string
        carrierName?: string
        trackingNumber?: string
        shipmentStatus?: string
        currentLocation?: string
        shippingFeePaidToCarrier?: number
      }
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }
  }
}
