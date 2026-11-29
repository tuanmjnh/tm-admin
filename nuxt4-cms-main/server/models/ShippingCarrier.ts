import mongoose from 'mongoose'
import { SHIPPING_CARRIERS_ENUM, ChangeDataSchema } from './Schemas'
import type { ShippingCarrierCode } from '../../shared/utils/constants'

export interface IShippingCarrierDocument extends mongoose.Document {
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
  warehouseMappings: Array<{
    warehouseId: mongoose.Types.ObjectId
    carrierStoreId?: string
    senderName?: string
    senderPhone?: string
    provinceCode?: string
    districtCode?: string
    wardCode?: string
    address?: string
  }>
  settings: {
    defaultServiceCode?: string
    payer: 'shop' | 'customer'
    autoCompleteOrderOnDelivered: boolean
    defaultNote?: string
  }
  history?: any[]
}

const ShippingCarrierSchema = new mongoose.Schema<IShippingCarrierDocument>({
  code: {
    type: String,
    enum: SHIPPING_CARRIERS_ENUM,
    required: true,
    unique: true,
    index: true
  },
  title: {
    type: String,
    required: true
  },
  description: {
    type: String,
    default: ''
  },
  logo: {
    type: String,
    default: ''
  },
  environment: {
    type: String,
    enum: ['sandbox', 'production'],
    default: 'sandbox'
  },
  isConnected: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: false
  },
  isDefault: {
    type: Boolean,
    default: false
  },
  credentials: {
    username: { type: String, default: '' },
    password: { type: String, default: '' },
    appId: { type: String, default: '' },
    appSecret: { type: String, default: '' },
    customerCode: { type: String, default: '' },
    accessToken: { type: String, default: '' },
    tokenExpiresAt: { type: Number, default: 0 },
    webhookSecret: { type: String, default: '' }
  },
  warehouseMappings: [{
    warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses' },
    carrierStoreId: { type: String, default: '' },
    senderName: { type: String, default: '' },
    senderPhone: { type: String, default: '' },
    provinceCode: { type: String, default: '' },
    districtCode: { type: String, default: '' },
    wardCode: { type: String, default: '' },
    address: { type: String, default: '' }
  }],
  settings: {
    defaultServiceCode: { type: String, default: '' },
    payer: { type: String, enum: ['shop', 'customer'], default: 'shop' },
    autoCompleteOrderOnDelivered: { type: Boolean, default: true },
    defaultNote: { type: String, default: 'Cho xem hàng, không cho thử hàng' }
  },
  history: [ChangeDataSchema]
}, {
  timestamps: { currentTime: () => Date.now() },
  toJSON: {
    transform(_doc, ret: any) {
      if (ret.credentials) {
        if (ret.credentials.password) ret.credentials.password = '********'
        if (ret.credentials.appSecret) ret.credentials.appSecret = '********'
        if (ret.credentials.accessToken) ret.credentials.accessToken = '********'
        if (ret.credentials.webhookSecret) ret.credentials.webhookSecret = '********'
      }
      return ret
    }
  }
})

export const ShippingCarrier: mongoose.Model<IShippingCarrierDocument> =
  (mongoose.models.shipping_carriers as mongoose.Model<IShippingCarrierDocument>) ||
  mongoose.model<IShippingCarrierDocument>('shipping_carriers', ShippingCarrierSchema)

export default ShippingCarrier
