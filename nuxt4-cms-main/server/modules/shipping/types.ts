export interface ShippingAddressInfo {
  fullName: string
  phone: string
  street: string
  ward?: string
  district?: string
  city: string
  country?: string
}

export interface CalculateRatesParams {
  sender: {
    name: string
    phone: string
    address: string
    city: string
    district?: string
    ward?: string
    provinceCode?: string
    districtCode?: string
    wardCode?: string
  }
  receiver: ShippingAddressInfo
  weight: number
  dimensions: {
    length: number
    width: number
    height: number
  }
  codAmount?: number
  credentials?: any
  environment?: 'sandbox' | 'production'
}

export interface ShippingRateQuote {
  carrierCode: string
  carrierName: string
  serviceCode: string
  serviceName: string
  shippingFee: number
  expectedDelivery?: string | number
  rawResponse?: any
}

export interface CreateShipmentParams {
  orderCode: string
  sender: CalculateRatesParams['sender']
  receiver: ShippingAddressInfo
  serviceCode: string
  weight: number
  dimensions: CalculateRatesParams['dimensions']
  codAmount: number
  note?: string
  items?: Array<{ name: string, quantity: number, price: number }>
  credentials?: any
  environment?: 'sandbox' | 'production'
}

export interface CreateShipmentResult {
  trackingNumber: string
  labelUrl?: string
  rawStatus?: string
  shippingFee?: number
  rawResponse: any
}

export interface TrackingDetailResult {
  status: string
  rawStatus?: string
  currentLocation?: string
  estimatedDeliveryAt?: number
  deliveredAt?: number
  trackingLogs: Array<{
    timestamp: number
    status: string
    rawStatus?: string
    location?: string
    description: string
  }>
}

export interface IShippingAdapter {
  carrierCode: string
  carrierName: string

  verifyAndConnect(
    credentials: any,
    environment?: 'sandbox' | 'production'
  ): Promise<{ success: boolean; token?: string; expiresAt?: number; message?: string }>

  calculateRates(
    params: CalculateRatesParams
  ): Promise<ShippingRateQuote[]>

  createShipment(
    params: CreateShipmentParams
  ): Promise<CreateShipmentResult>

  cancelShipment(
    trackingNumber: string,
    credentials?: any,
    environment?: 'sandbox' | 'production'
  ): Promise<{ success: boolean; message?: string }>

  getTrackingDetail(
    trackingNumber: string,
    credentials?: any,
    environment?: 'sandbox' | 'production'
  ): Promise<TrackingDetailResult>

  parseWebhook(
    headers: any,
    body: any
  ): {
    carrierCode: string
    trackingNumber: string
    status: string
    rawStatus?: string
    location?: string
    description?: string
    timestamp: number
  } | null
}
