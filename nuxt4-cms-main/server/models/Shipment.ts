import mongoose from 'mongoose'
import {
  SHIPPING_CARRIERS_ENUM,
  SHIPMENT_STATUSES_ENUM,
  ChangeDataSchema
} from './Schemas'

export interface IShipmentDocument extends mongoose.Document {
  code: string
  orderId: mongoose.Types.ObjectId
  orderCode: string
  warehouseId?: mongoose.Types.ObjectId
  carrierCode: string
  carrierName: string
  serviceCode?: string
  serviceName?: string
  trackingNumber: string
  status: string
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
  estimatedDeliveryAt?: number | null
  deliveredAt?: number | null
  labelUrl?: string
  trackingLogs: Array<{
    timestamp: number
    status: string
    rawStatus?: string
    location?: string
    description: string
  }>
  rawResponse?: Record<string, any>
  createdBy?: mongoose.Types.ObjectId
  history?: any[]
}

const ShipmentTrackingLogSchema = new mongoose.Schema({
  timestamp: { type: Number, default: Date.now },
  status: { type: String, required: true },
  rawStatus: { type: String, default: '' },
  location: { type: String, default: '' },
  description: { type: String, default: '' }
}, { _id: false })

const ShipmentSchema = new mongoose.Schema<IShipmentDocument>({
  code: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'orders',
    required: true,
    index: true
  },
  orderCode: {
    type: String,
    required: true
  },
  warehouseId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'warehouses'
  },
  carrierCode: {
    type: String,
    enum: SHIPPING_CARRIERS_ENUM,
    required: true,
    index: true
  },
  carrierName: {
    type: String,
    required: true
  },
  serviceCode: {
    type: String,
    default: ''
  },
  serviceName: {
    type: String,
    default: ''
  },
  trackingNumber: {
    type: String,
    default: '',
    index: true
  },
  status: {
    type: String,
    enum: SHIPMENT_STATUSES_ENUM,
    default: 'ready_to_pick',
    index: true
  },
  rawStatus: {
    type: String,
    default: ''
  },
  codAmount: {
    type: Number,
    default: 0
  },
  shippingFee: {
    type: Number,
    default: 0
  },
  weight: {
    type: Number,
    default: 500
  },
  dimensions: {
    length: { type: Number, default: 20 },
    width: { type: Number, default: 15 },
    height: { type: Number, default: 10 }
  },
  currentLocation: {
    type: String,
    default: ''
  },
  estimatedDeliveryAt: {
    type: Number,
    default: null
  },
  deliveredAt: {
    type: Number,
    default: null
  },
  labelUrl: {
    type: String,
    default: ''
  },
  trackingLogs: {
    type: [ShipmentTrackingLogSchema],
    default: []
  },
  rawResponse: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'users'
  },
  history: [ChangeDataSchema]
}, {
  timestamps: { currentTime: () => Date.now() }
})

ShipmentSchema.index({ carrierCode: 1, trackingNumber: 1 })
ShipmentSchema.index({ orderId: 1, createdAt: -1 })

export const Shipment: mongoose.Model<IShipmentDocument> =
  (mongoose.models.shipments as mongoose.Model<IShipmentDocument>) ||
  mongoose.model<IShipmentDocument>('shipments', ShipmentSchema)

export default Shipment
