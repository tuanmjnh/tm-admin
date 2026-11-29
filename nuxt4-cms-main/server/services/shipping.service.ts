import mongoose from 'mongoose'
import { createError } from 'h3'
import { ShippingCarrier, type IShippingCarrierDocument } from '../models/ShippingCarrier'
import { Shipment, type IShipmentDocument } from '../models/Shipment'
import { Order } from '../models/Order'
import { Warehouse } from '../models/Warehouse'
import { getShippingAdapter, getAllShippingAdapters } from '../modules/shipping/registry'
import { encryptSecret, decryptSecret } from '../modules/totp/encryption'
import { generateCodeCounter } from '../utils/generateCodeCounter'
import { historyService } from './history.service'
import { notificationService } from './notification.service'
import { commerceService } from './commerce.service'
import type { ShippingRateQuote } from '../modules/shipping/types'

const DEFAULT_CARRIERS = [
  {
    code: 'viettel_post' as const,
    title: 'Viettel Post',
    description: 'Tổng Công ty Cổ phần Bưu chính Viettel - Mạng lưới giao hàng rộng khắp 63 tỉnh thành',
    logo: '/images/carriers/viettelpost.svg',
    environment: 'production' as const,
    isConnected: false,
    isActive: false,
    isDefault: false,
    settings: {
      defaultServiceCode: 'VCN',
      payer: 'shop' as const,
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho xem hàng, không cho thử hàng'
    }
  },
  {
    code: 'vnpost' as const,
    title: 'Vietnam Post (Bưu điện Việt Nam)',
    description: 'Tổng công ty Bưu điện Việt Nam - Chuyển phát bưu phẩm, bưu kiện, dịch vụ EMS',
    logo: '/images/carriers/vnpost.svg',
    environment: 'production' as const,
    isConnected: false,
    isActive: false,
    isDefault: false,
    settings: {
      defaultServiceCode: 'EMS',
      payer: 'shop' as const,
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho xem hàng, không cho thử hàng'
    }
  },
  {
    code: 'spx_express' as const,
    title: 'SPX Express',
    description: 'Dịch vụ vận chuyển thương mại điện tử chuyên nghiệp, giao hàng nhanh chóng',
    logo: '/images/carriers/spx.svg',
    environment: 'production' as const,
    isConnected: false,
    isActive: false,
    isDefault: false,
    settings: {
      defaultServiceCode: 'STANDARD',
      payer: 'shop' as const,
      autoCompleteOrderOnDelivered: true,
      defaultNote: 'Cho xem hàng, không cho thử hàng'
    }
  }
]

export const shippingService = {
  async ensureDefaultCarriers() {
    for (const def of DEFAULT_CARRIERS) {
      const exists = await ShippingCarrier.findOne({ code: def.code })
      if (!exists) {
        await ShippingCarrier.create(def as any)
      }
    }
  },

    async listCarriers() {
    await this.ensureDefaultCarriers()
    const carriers = await ShippingCarrier.find().sort({ isDefault: -1, code: 1 })
    return carriers
  },

  async getCarrierByCode(code: string): Promise<IShippingCarrierDocument> {
    await this.ensureDefaultCarriers()
    const carrier = await ShippingCarrier.findOne({ code })
    if (!carrier) throw createError({ statusCode: 404, statusMessage: 'error.carrier_not_found', message: `Carrier ${code} not found` })
    return carrier
  },

    decryptCredentials(credentials: any) {
    if (!credentials) return {}
    return {
      username: credentials.username || '',
      password: credentials.password ? decryptSecret(credentials.password) : '',
      appId: credentials.appId || '',
      appSecret: credentials.appSecret ? decryptSecret(credentials.appSecret) : '',
      customerCode: credentials.customerCode || '',
      accessToken: credentials.accessToken ? decryptSecret(credentials.accessToken) : '',
      tokenExpiresAt: credentials.tokenExpiresAt || 0,
      webhookSecret: credentials.webhookSecret ? decryptSecret(credentials.webhookSecret) : ''
    }
  },

    async connectCarrier(
    code: string,
    payload: {
      environment?: 'sandbox' | 'production'
      credentials: any
      warehouseMappings?: any[]
      settings?: any
    },
    userId?: string,
    ip?: string | null
  ) {
    const carrier = await this.getCarrierByCode(code)
    const adapter = getShippingAdapter(code)
    if (!adapter) throw createError({ statusCode: 400, statusMessage: 'error.unsupported_carrier', message: `Unsupported carrier code: ${code}` })

    const env = payload.environment || carrier.environment || 'production'
    const creds = payload.credentials || {}

    const authResult = await adapter.verifyAndConnect(creds, env)
    if (!authResult.success) {
      throw createError({ statusCode: 400, statusMessage: 'error.carrier_auth_failed', message: authResult.message || `Authentication with ${carrier.title} failed` })
    }

    const encryptedCredentials = {
      username: creds.username || '',
      password: creds.password ? encryptSecret(creds.password) : carrier.credentials?.password,
      appId: creds.appId || '',
      appSecret: creds.appSecret ? encryptSecret(creds.appSecret) : carrier.credentials?.appSecret,
      customerCode: creds.customerCode || '',
      accessToken: authResult.token ? encryptSecret(authResult.token) : (creds.accessToken ? encryptSecret(creds.accessToken) : ''),
      tokenExpiresAt: authResult.expiresAt || 0,
      webhookSecret: creds.webhookSecret ? encryptSecret(creds.webhookSecret) : carrier.credentials?.webhookSecret
    }

    const before = carrier.toObject()

    carrier.environment = env
    carrier.credentials = encryptedCredentials
    carrier.isConnected = true
    carrier.isActive = true

    if (payload.warehouseMappings) carrier.warehouseMappings = payload.warehouseMappings as any
    if (payload.settings) carrier.settings = { ...carrier.settings, ...payload.settings }

    await carrier.save()

    if (userId) {
      await historyService.logChange({
        model: ShippingCarrier,
        docId: carrier._id.toString(),
        actor: userId,
        ip: ip || null,
        before,
        after: carrier.toObject(),
        action: 'connect_carrier'
      })
    }

    return carrier
  },

    async updateCarrierStatus(
    code: string,
    payload: { isActive?: boolean; isDefault?: boolean },
    userId?: string,
    ip?: string | null
  ) {
    const carrier = await this.getCarrierByCode(code)
    const before = carrier.toObject()

    if (payload.isActive !== undefined) {
      carrier.isActive = payload.isActive
    }

    if (payload.isDefault) {
      await ShippingCarrier.updateMany({ code: { $ne: code } }, { $set: { isDefault: false } })
      carrier.isDefault = true
    } else if (payload.isDefault === false) {
      carrier.isDefault = false
    }

    await carrier.save()

    if (userId) {
      await historyService.logChange({
        model: ShippingCarrier,
        docId: carrier._id.toString(),
        actor: userId,
        ip: ip || null,
        before,
        after: carrier.toObject(),
        action: 'update_carrier_status'
      })
    }

    return carrier
  },

    async disconnectCarrier(code: string, userId?: string, ip?: string | null) {
    const carrier = await this.getCarrierByCode(code)
    const before = carrier.toObject()

    carrier.isConnected = false
    carrier.isActive = false
    carrier.isDefault = false
    carrier.credentials = {
      username: '',
      password: '',
      appId: '',
      appSecret: '',
      customerCode: '',
      accessToken: '',
      tokenExpiresAt: 0,
      webhookSecret: ''
    }

    await carrier.save()

    if (userId) {
      await historyService.logChange({
        model: ShippingCarrier,
        docId: carrier._id.toString(),
        actor: userId,
        ip: ip || null,
        before,
        after: carrier.toObject(),
        action: 'disconnect_carrier'
      })
    }

    return carrier
  },

    async updateCarrierConfig(
    code: string,
    payload: { warehouseMappings?: any[]; settings?: any },
    userId?: string,
    ip?: string | null
  ) {
    const carrier = await this.getCarrierByCode(code)
    const before = carrier.toObject()

    if (payload.warehouseMappings) {
      carrier.warehouseMappings = payload.warehouseMappings as any
    }
    if (payload.settings) {
      carrier.settings = { ...carrier.settings, ...payload.settings }
    }

    await carrier.save()

    if (userId) {
      await historyService.logChange({
        model: ShippingCarrier,
        docId: carrier._id.toString(),
        actor: userId,
        ip: ip || null,
        before,
        after: carrier.toObject(),
        action: 'update_carrier_config'
      })
    }

    return carrier
  },

    async getRatesForOrder(params: {
    orderId?: string
    warehouseId?: string
    shippingAddress?: any
    weight?: number
    dimensions?: { length: number; width: number; height: number }
    codAmount?: number
  }): Promise<ShippingRateQuote[]> {
    let receiver = params.shippingAddress
    let codAmount = params.codAmount || 0

    if (params.orderId) {
      const order = await Order.findById(params.orderId)
      if (order) {
        if (!receiver) receiver = order.shippingAddress
        if (codAmount === 0 && order.paymentStatus !== 'paid') {
          codAmount = Math.max(0, (order.totalAmount || 0) - (order.paidAmount || 0))
        }
      }
    }

    if (!receiver || !receiver.city) {
      receiver = {
        fullName: receiver?.fullName || 'Khách hàng',
        phone: receiver?.phone || '',
        street: receiver?.street || '',
        city: receiver?.city || 'Hồ Chí Minh'
      }
    }

    let sender = {
      name: 'Kho xuất hàng',
      phone: '0901234567',
      address: 'Kho hàng chính',
      city: 'Hồ Chí Minh',
      provinceCode: 'HCM'
    }

    if (params.warehouseId) {
      const wh: any = await Warehouse.findById(params.warehouseId)
      if (wh) {
        sender = {
          name: wh.title || 'Kho hàng',
          phone: wh.phone || '0901234567',
          address: wh.address?.street || wh.address || 'Kho',
          city: wh.address?.city || 'Hồ Chí Minh',
          provinceCode: wh.address?.city || 'HCM'
        }
      }
    }

    const weight = params.weight || 500
    const dimensions = params.dimensions || { length: 20, width: 15, height: 10 }

    const activeCarriers = await ShippingCarrier.find({ isConnected: true, isActive: true })

    if (activeCarriers.length === 0) {
      const adapters = getAllShippingAdapters()
      const fallbackQuotes: ShippingRateQuote[] = []
      for (const adapter of adapters) {
        const quotes = await adapter.calculateRates({
          sender,
          receiver,
          weight,
          dimensions,
          codAmount
        })
        fallbackQuotes.push(...quotes)
      }
      return fallbackQuotes
    }

    const promises = activeCarriers.map(async (carrier) => {
      const adapter = getShippingAdapter(carrier.code)
      if (!adapter) return []

      const decryptedCreds = this.decryptCredentials(carrier.credentials)

      const mapping = carrier.warehouseMappings?.find(
        (m: any) => m.warehouseId?.toString() === params.warehouseId
      )
      const mappedSender = mapping ? {
        name: mapping.senderName || sender.name,
        phone: mapping.senderPhone || sender.phone,
        address: mapping.address || sender.address,
        city: sender.city,
        provinceCode: mapping.provinceCode,
        districtCode: mapping.districtCode,
        wardCode: mapping.wardCode
      } : sender

      return adapter.calculateRates({
        sender: mappedSender,
        receiver,
        weight,
        dimensions,
        codAmount,
        credentials: decryptedCreds,
        environment: carrier.environment as any
      })
    })

    const results = await Promise.allSettled(promises)
    const quotes: ShippingRateQuote[] = []

    for (const res of results) {
      if (res.status === 'fulfilled' && Array.isArray(res.value)) {
        quotes.push(...res.value)
      }
    }

    return quotes
  },

    async createOrderShipment(
    orderId: string,
    params: {
      warehouseId?: string
      carrierCode: string
      carrierName?: string
      serviceCode?: string
      serviceName?: string
      codAmount?: number
      weight?: number
      dimensions?: { length: number; width: number; height: number }
      note?: string
      trackingNumber?: string
      shippingFeePaidToCarrier?: number
    },
    userId?: string,
    ip?: string | null
  ) {
    const order = await Order.findById(orderId)
    if (!order) throw createError({ statusCode: 404, statusMessage: 'error.order_not_found', message: 'Order not found' })

    const carrierCode = params.carrierCode || 'manual'
    const shipmentCode = await generateCodeCounter('SHP', 'shipments', 'YYMM', 4)

    if (carrierCode === 'manual') {
      const manualTracking = params.trackingNumber || ''
      const manualCarrierName = params.carrierName || 'Tự giao hàng'
      const shippingFee = params.shippingFeePaidToCarrier || 0

      const shipment = new (Shipment as any)({
        code: shipmentCode,
        orderId: order._id,
        orderCode: order.code,
        warehouseId: params.warehouseId ? new mongoose.Types.ObjectId(params.warehouseId) : order.warehouseId,
        carrierCode: 'manual',
        carrierName: manualCarrierName,
        serviceCode: 'MANUAL',
        serviceName: 'Tự giao hàng / Thủ công',
        trackingNumber: manualTracking,
        status: 'ready_to_pick',
        rawStatus: 'MANUAL',
        codAmount: params.codAmount || 0,
        shippingFee,
        weight: params.weight || 500,
        dimensions: params.dimensions || { length: 20, width: 15, height: 10 },
        currentLocation: 'Kho xuất hàng',
        trackingLogs: [{
          timestamp: Date.now(),
          status: 'ready_to_pick',
          rawStatus: 'MANUAL',
          location: 'Kho xuất hàng',
          description: `Vận đơn thủ công: ${manualCarrierName}`
        }],
        createdBy: userId ? new mongoose.Types.ObjectId(userId) : undefined
      })

      await shipment.save()

      const orderDoc: any = order
      orderDoc.shippingInfo = {
        shipmentId: shipment._id as any,
        carrierCode: 'manual',
        carrierName: manualCarrierName,
        trackingNumber: manualTracking,
        shipmentStatus: 'ready_to_pick',
        currentLocation: 'Kho xuất hàng',
        shippingFeePaidToCarrier: shippingFee
      }
      await order.save()

      return shipment
    }

    const carrier = await this.getCarrierByCode(carrierCode)

    const adapter = getShippingAdapter(carrierCode)
    if (!adapter) throw createError({ statusCode: 400, statusMessage: 'error.carrier_adapter_not_found', message: `Adapter for ${carrierCode} not found` })

    let sender = {
      name: 'Kho xuất hàng',
      phone: '0901234567',
      address: 'Kho hàng chính',
      city: 'Hồ Chí Minh',
      provinceCode: 'HCM',
      districtCode: '',
      wardCode: ''
    }

    const warehouseId = params.warehouseId || (order as any).warehouseId?.toString()
    if (warehouseId) {
      const wh: any = await Warehouse.findById(warehouseId)
      if (wh) {
        sender.name = wh.title || sender.name
        sender.phone = wh.phone || sender.phone
        sender.address = wh.address?.street || wh.address || sender.address
        sender.city = wh.address?.city || sender.city
      }
    }

    const mapping = carrier.warehouseMappings?.find((m: any) => m.warehouseId?.toString() === warehouseId)
    if (mapping) {
      if (mapping.senderName) sender.name = mapping.senderName
      if (mapping.senderPhone) sender.phone = mapping.senderPhone
      if (mapping.address) sender.address = mapping.address
      if (mapping.provinceCode) sender.provinceCode = mapping.provinceCode
      if (mapping.districtCode) sender.districtCode = mapping.districtCode
      if (mapping.wardCode) sender.wardCode = mapping.wardCode
    }

    const receiver = {
      fullName: order.shippingAddress?.fullName || 'Khách hàng',
      phone: order.shippingAddress?.phone || '',
      street: order.shippingAddress?.street || '',
      ward: order.shippingAddress?.ward || '',
      district: order.shippingAddress?.district || '',
      city: order.shippingAddress?.city || 'Hồ Chí Minh'
    }

    const weight = params.weight || 500
    const dimensions = params.dimensions || { length: 20, width: 15, height: 10 }
    const codAmount = params.codAmount !== undefined ? params.codAmount : (
      order.paymentStatus !== 'paid' ? Math.max(0, (order.totalAmount || 0) - (order.paidAmount || 0)) : 0
    )

    const decryptedCreds = this.decryptCredentials(carrier.credentials)

    const result = await adapter.createShipment({
      orderCode: order.code,
      sender,
      receiver,
      serviceCode: params.serviceCode || carrier.settings?.defaultServiceCode || 'STANDARD',
      weight,
      dimensions,
      codAmount,
      note: params.note || carrier.settings?.defaultNote || order.note,
      credentials: decryptedCreds,
      environment: carrier.environment as any
    })

    const shipment = new (Shipment as any)({
      code: shipmentCode,
      orderId: order._id,
      orderCode: order.code,
      warehouseId: warehouseId ? new mongoose.Types.ObjectId(warehouseId) : undefined,
      carrierCode,
      carrierName: carrier.title,
      serviceCode: params.serviceCode || '',
      serviceName: params.serviceName || params.serviceCode || '',
      trackingNumber: result.trackingNumber,
      status: 'ready_to_pick',
      rawStatus: result.rawStatus || 'CREATED',
      codAmount,
      shippingFee: result.shippingFee || params.shippingFeePaidToCarrier || 0,
      weight,
      dimensions,
      labelUrl: result.labelUrl,
      currentLocation: 'Bưu cục khởi tạo',
      trackingLogs: [{
        timestamp: Date.now(),
        status: 'ready_to_pick',
        rawStatus: result.rawStatus || 'CREATED',
        location: 'Bưu cục khởi tạo',
        description: `Tạo vận đơn thành công trên ${carrier.title}`
      }],
      rawResponse: result.rawResponse,
      createdBy: userId ? new mongoose.Types.ObjectId(userId) : undefined
    })

    await shipment.save()

    const orderDoc: any = order
    orderDoc.shippingInfo = {
      shipmentId: shipment._id as any,
      carrierCode,
      carrierName: carrier.title,
      trackingNumber: result.trackingNumber,
      shipmentStatus: 'ready_to_pick',
      currentLocation: 'Bưu cục khởi tạo',
      shippingFeePaidToCarrier: shipment.shippingFee || 0
    }
    await order.save()

    if (userId) {
      await historyService.logChange({
        model: Shipment,
        docId: shipment._id.toString(),
        actor: userId,
        ip: ip || null,
        before: null,
        after: shipment.toObject(),
        action: 'create_shipment'
      })
    }

    return shipment
  },

    async cancelShipment(shipmentId: string, userId?: string, ip?: string | null) {
    const shipment = await Shipment.findById(shipmentId)
    if (!shipment) throw createError({ statusCode: 404, statusMessage: 'error.shipment_not_found', message: 'Shipment not found' })

    if (shipment.status === 'cancelled') {
      return shipment
    }

    const before = shipment.toObject()

    if (shipment.carrierCode !== 'manual') {
      const carrier = await this.getCarrierByCode(shipment.carrierCode)
      const adapter = getShippingAdapter(shipment.carrierCode)
      if (adapter && carrier) {
        const decryptedCreds = this.decryptCredentials(carrier.credentials)
        await adapter.cancelShipment(shipment.trackingNumber, decryptedCreds, carrier.environment as any)
      }
    }

    shipment.status = 'cancelled'
    shipment.trackingLogs.unshift({
      timestamp: Date.now(),
      status: 'cancelled',
      rawStatus: 'CANCELLED',
      location: shipment.currentLocation || '',
      description: 'Đã hủy vận đơn'
    })

    await shipment.save()

    await Order.updateOne(
      { _id: shipment.orderId },
      { $set: { 'shippingInfo.shipmentStatus': 'cancelled' } }
    )

    if (userId) {
      await historyService.logChange({
        model: Shipment,
        docId: shipment._id.toString(),
        actor: userId,
        ip: ip || null,
        before,
        after: shipment.toObject(),
        action: 'cancel_shipment'
      })
    }

    return shipment
  },

    async syncShipmentTracking(shipmentId: string, force = false) {
    const shipment = await Shipment.findById(shipmentId)
    if (!shipment) throw createError({ statusCode: 404, statusMessage: 'error.shipment_not_found', message: 'Shipment not found' })

    if (shipment.carrierCode === 'manual' || ['delivered', 'cancelled'].includes(shipment.status)) {
      if (!force) return shipment
    }

    const lastLogTime = shipment.trackingLogs?.[0]?.timestamp || (shipment as any).updatedAt || 0
    const tenMinutes = 10 * 60 * 1000
    if (!force && Date.now() - lastLogTime < tenMinutes) {
      return shipment
    }

    const carrier = await this.getCarrierByCode(shipment.carrierCode)
    const adapter = getShippingAdapter(shipment.carrierCode)

    if (!carrier || !adapter || !shipment.trackingNumber) {
      return shipment
    }

    const decryptedCreds = this.decryptCredentials(carrier.credentials)
    const detail = await adapter.getTrackingDetail(
      shipment.trackingNumber,
      decryptedCreds,
      carrier.environment as any
    )

    if (detail && detail.trackingLogs && detail.trackingLogs.length > 0) {
      shipment.status = (detail.status as any) || shipment.status
      if (detail.rawStatus) shipment.rawStatus = detail.rawStatus
      if (detail.currentLocation) shipment.currentLocation = detail.currentLocation
      if (detail.deliveredAt) shipment.deliveredAt = detail.deliveredAt
      if (detail.estimatedDeliveryAt) shipment.estimatedDeliveryAt = detail.estimatedDeliveryAt
      shipment.trackingLogs = detail.trackingLogs as any

      await shipment.save()

      await Order.updateOne(
        { _id: shipment.orderId },
        {
          $set: {
            'shippingInfo.shipmentStatus': shipment.status,
            'shippingInfo.currentLocation': shipment.currentLocation
          }
        }
      )
    }

    return shipment
  },

    async handleCarrierWebhook(carrierCode: string, headers: any, body: any) {
    const adapter = getShippingAdapter(carrierCode)
    if (!adapter) throw createError({ statusCode: 400, statusMessage: 'error.unsupported_carrier', message: `Unknown carrier: ${carrierCode}` })

    const parsed = adapter.parseWebhook(headers, body)
    if (!parsed || !parsed.trackingNumber) {
      return { success: false, message: 'Invalid webhook payload' }
    }

    const shipment = await Shipment.findOne({
      carrierCode,
      trackingNumber: parsed.trackingNumber
    })

    if (!shipment) {
      return { success: false, message: 'Shipment not found for tracking number' }
    }

    const oldStatus = shipment.status
    shipment.status = (parsed.status as any) || shipment.status
    if (parsed.rawStatus) shipment.rawStatus = parsed.rawStatus
    if (parsed.location) shipment.currentLocation = parsed.location

    shipment.trackingLogs.unshift({
      timestamp: parsed.timestamp || Date.now(),
      status: parsed.status,
      rawStatus: parsed.rawStatus || '',
      location: parsed.location || '',
      description: parsed.description || `Cập nhật trạng thái ${parsed.status}`
    })

    if (parsed.status === 'delivered') {
      shipment.deliveredAt = parsed.timestamp || Date.now()
    }

    await shipment.save()

    await Order.updateOne(
      { _id: (shipment as any).orderId } as any,
      {
        $set: {
          'shippingInfo.shipmentStatus': (shipment as any).status,
          'shippingInfo.currentLocation': (shipment as any).currentLocation
        }
      } as any
    )

    const carrier = await this.getCarrierByCode(carrierCode)
    if (parsed.status === 'delivered' && (carrier as any)?.settings?.autoCompleteOrderOnDelivered) {
      const order = await (Order as any).findById((shipment as any).orderId)
      if (order && (order as any).orderStatus === 'shipped') {
        try {
          await commerceService.completeOrder((order as any)._id.toString(), 'system')
        } catch {
        }
      }
    }

    if (parsed.status === 'delivery_failed' && oldStatus !== 'delivery_failed') {
      await notificationService.sendToAdmins({
        title: 'Giao hàng thất bại',
        message: `Đơn hàng #${(shipment as any).orderCode} giao không thành công qua ${(carrier as any)?.title || carrierCode}. Vị trí: ${parsed.location || 'N/A'}.`,
        type: 'order',
        actionUrl: `/commerce/orders/${(shipment as any).orderId}`
      })
    }

    return { success: true, trackingNumber: parsed.trackingNumber, status: parsed.status }
  },

    async listShipments(query: {
    q?: string
    carrierCode?: string
    status?: string
    warehouseId?: string
    orderId?: string
    cursor?: string
    limit?: number
  }) {
    const filter: any = {}

    if (query.carrierCode) filter.carrierCode = query.carrierCode
    if (query.status) filter.status = query.status
    if (query.warehouseId) filter.warehouseId = query.warehouseId
    if (query.orderId) filter.orderId = query.orderId

    if (query.q) {
      filter.$or = [
        { code: { $regex: query.q, $options: 'i' } },
        { orderCode: { $regex: query.q, $options: 'i' } },
        { trackingNumber: { $regex: query.q, $options: 'i' } }
      ]
    }

    if (query.cursor) {
      filter._id = { $lt: new mongoose.Types.ObjectId(query.cursor) }
    }

    const limit = Math.min(Math.max(query.limit || 20, 1), 100)
    const items = await Shipment.find(filter)
      .sort({ _id: -1 })
      .limit(limit + 1)
      .populate('orderId', 'code customerId totalAmount paymentStatus')
      .populate('warehouseId', 'title')

    const hasMore = items.length > limit
    const data = hasMore ? items.slice(0, limit) : items
    const nextCursor = hasMore ? data[data.length - 1]?._id?.toString() || null : null

    return {
      items: data,
      nextCursor,
      hasMore
    }
  },

  async getShipmentById(id: string): Promise<IShipmentDocument> {
    let shipment: any = null
    if (mongoose.Types.ObjectId.isValid(id)) {
      shipment = await Shipment.findById(id)
        .populate('orderId')
        .populate('warehouseId')
    }
    if (!shipment && mongoose.Types.ObjectId.isValid(id)) {
      shipment = await Shipment.findOne({ orderId: id })
        .populate('orderId')
        .populate('warehouseId')
    }
    if (!shipment) throw createError({ statusCode: 404, statusMessage: 'error.shipment_not_found', message: 'Shipment not found' })
    return shipment as IShipmentDocument
  }
}
