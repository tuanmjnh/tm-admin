import type { ShippingCarrierCode, ShipmentStatus } from '../../utils/constants'

declare global {
  namespace Models {
    interface ShippingCarrierWarehouseMapping {
      warehouseId: string | Warehouse
      carrierStoreId?: string
      senderName: string
      senderPhone: string
      provinceCode?: string
      districtCode?: string
      wardCode?: string
      address: string
    }

    interface ShippingCarrierSettings {
      defaultServiceCode?: string
      payer: 'shop' | 'customer'
      autoCompleteOrderOnDelivered: boolean
      defaultNote?: string
    }

    interface ShippingCarrier {
      _id: string
      code: ShippingCarrierCode
      title: string
      description?: string
      logo?: string
      environment: 'sandbox' | 'production'
      isConnected: boolean
      isActive: boolean
      isDefault: boolean
      credentials?: {
        username?: string
        password?: string
        appId?: string
        appSecret?: string
        customerCode?: string
        accessToken?: string
        tokenExpiresAt?: number
        webhookSecret?: string
      }
      warehouseMappings: ShippingCarrierWarehouseMapping[]
      settings: ShippingCarrierSettings
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }

    interface ShipmentTrackingLog {
      timestamp: number
      status: string
      rawStatus?: string
      location?: string
      description: string
    }

    interface Shipment {
      _id: string
      code: string
      orderId: string | Order
      orderCode: string
      warehouseId?: string | Warehouse
      carrierCode: ShippingCarrierCode
      carrierName: string
      serviceCode?: string
      serviceName?: string
      trackingNumber: string
      status: ShipmentStatus
      rawStatus?: string
      codAmount: number
      shippingFee: number
      weight?: number
      dimensions?: {
        length?: number
        width?: number
        height?: number
      }
      currentLocation?: string
      estimatedDeliveryAt?: number
      deliveredAt?: number
      labelUrl?: string
      trackingLogs: ShipmentTrackingLog[]
      rawResponse?: Record<string, any>
      createdBy?: string | User
      history?: Common.IChangeData[] | null
      createdAt?: number
      updatedAt?: number
    }
  }
}
