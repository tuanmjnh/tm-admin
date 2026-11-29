import { Schema } from 'mongoose'
import {
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
  TRANSACTION_SOURCES,
  PARTNER_TYPES,
  TRANSACTION_STATUSES,
  ORDER_STATUSES,
  PURCHASE_ORDER_STATUSES,
  PAYMENT_STATUSES,
  REF_MODELS,
  PAYMENT_TYPES,
  INVENTORY_TRANSACTION_TYPES,
  INVENTORY_REF_MODELS,
  PAYMENT_GATEWAY_METHODS,
  PAYMENT_GATEWAY_STATUSES,
  QUOTATION_STATUSES,
  SHIPPING_CARRIERS,
  SHIPMENT_STATUSES
} from '../../shared/utils/constants'

export const PAYMENT_METHODS_ENUM = [...PAYMENT_METHODS]
export const TRANSACTION_TYPES_ENUM = [...TRANSACTION_TYPES]
export const TRANSACTION_SOURCES_ENUM = [...TRANSACTION_SOURCES]
export const PARTNER_TYPES_ENUM = [...PARTNER_TYPES]
export const TRANSACTION_STATUSES_ENUM = [...TRANSACTION_STATUSES]
export const ORDER_STATUSES_ENUM = [...ORDER_STATUSES]
export const PURCHASE_ORDER_STATUSES_ENUM = [...PURCHASE_ORDER_STATUSES]
export const PAYMENT_STATUSES_ENUM = [...PAYMENT_STATUSES]
export const REF_MODELS_ENUM = [...REF_MODELS]
export const PAYMENT_TYPES_ENUM = [...PAYMENT_TYPES]
export const INVENTORY_TRANSACTION_TYPES_ENUM = [...INVENTORY_TRANSACTION_TYPES]
export const INVENTORY_REF_MODELS_ENUM = [...INVENTORY_REF_MODELS]
export const PAYMENT_GATEWAY_METHODS_ENUM = [...PAYMENT_GATEWAY_METHODS]
export const PAYMENT_GATEWAY_STATUSES_ENUM = [...PAYMENT_GATEWAY_STATUSES]
export const QUOTATION_STATUSES_ENUM = [...QUOTATION_STATUSES]
export const SHIPPING_CARRIERS_ENUM = [...SHIPPING_CARRIERS]
export const SHIPMENT_STATUSES_ENUM = [...SHIPMENT_STATUSES]

export const LocalizedString = { type: Map, of: String }
export const LocalizedStringArray = { type: Map, of: [String] }

export const TagSchema = new Schema({
  title: { type: String, required: true },
  slug: { type: String, required: true }
}, { _id: false })

export const IFileAttach = new Schema({
  public_id: { type: String, default: null },
  display_name: { type: String, default: null },
  url: { type: String, default: null },
  thumbnail_url: { type: String, default: null },
  format: { type: String, default: null },
  bytes: { type: Number, default: null },
  width: { type: Number, default: null },
  height: { type: Number, default: null },
  created_at: { type: Number, default: Date.now }
}, { _id: false })

export const ChangeDataSchema = new Schema({
  at: { type: Number, default: Date.now },
  by: { type: Schema.Types.ObjectId, ref: 'users' },
  ip: { type: String, default: null },
  action: { type: String, default: 'update' },
  changes: { type: Schema.Types.Mixed }
}, { _id: false })

export const SocialLinkSchema = new Schema({
  platform: { type: String, required: true },
  url: { type: String, required: true },
  icon: String,
  color: String,
  showInFloat: { type: Boolean, default: false },
  sort: { type: Number, default: 0 }
}, { _id: false })

export const SeoDataSchema = new Schema({
  title: LocalizedString,
  description: LocalizedString,
  keywords: LocalizedStringArray,
  image: { type: String, default: null }, // IFileAttach
  ogType: { type: String, default: 'website' },
  robots: { type: String, default: 'index, follow' }
}, { _id: false })

export const BankAccountSchema = new Schema({
  bankName: { type: String },
  number: { type: String },
  owner: { type: String },
  qrCode: { type: Schema.Types.Mixed, default: null },
  isActive: { type: Boolean, default: true },
  isDefault: { type: Boolean, default: false },
  sort: { type: Number, default: 0 }
}, { _id: false })

export const AddressSchema = new Schema({
  isDefault: { type: Boolean, default: false },
  title: String, // "Private home", "Company"
  recipientName: String,
  phone: String,
  street: String,
  ward: String,
  // district: String,
  city: String,
  country: { type: String, default: 'Vietnam' },
  sort: { type: Number, default: 0 }
}, { _id: true })

// Standard Web Push Subscription Structure (VAPID) or Firebase (FCM)
export const PushSubscriptionSchema = new Schema({
  endpoint: { type: String },
  keys: {
    p256dh: { type: String },
    auth: { type: String }
  },
  fcmToken: { type: String }, // For Firebase FCM
  deviceType: String, // 'mobile', 'desktop' to customize content
  createdAt: { type: Number, default: () => Date.now() }
}, { _id: false })

export const ProfileSchema = new Schema({
  fullName: { type: String, trim: true },
  phone: { type: String, trim: true },
  avatar: { type: Schema.Types.Mixed, default: null }, // string | IFileAttach
  gender: { type: String, enum: ['male', 'female', 'other'] },
  birthday: { type: Number },
  address: { type: String, trim: true },
  bio: { type: String, default: null, trim: true },
  city: { type: String, trim: true }, // Standardized: city/province
  country: { type: String, trim: true, default: 'Vietnam' },
  social: { type: [SocialLinkSchema], default: [] },
  bankAccounts: { type: [BankAccountSchema], default: [] }
}, { _id: false })
