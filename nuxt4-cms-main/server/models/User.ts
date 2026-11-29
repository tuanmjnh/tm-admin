import mongoose from 'mongoose'
import bcrypt from 'bcrypt'
import { ChangeDataSchema, PushSubscriptionSchema, ProfileSchema } from './Schemas'

export interface IUserDocument extends Omit<Models.User, '_id' | 'roleId' | 'warehouseId' | 'supplierId' | 'history'>, mongoose.Document {
  password: string
  isRoot?: boolean
  roleId?: mongoose.Types.ObjectId | string | null
  warehouseId?: mongoose.Types.ObjectId | string | null
  supplierId?: mongoose.Types.ObjectId | string | null
  customerId?: any
  history: Common.IChangeData[]
  totpSecret?: string | null
  totpEnabled?: boolean
  recoveryCodes?: string[]
  comparePassword(candidatePassword: string): Promise<boolean>
}

const UserSchema = new mongoose.Schema<IUserDocument>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, minlength: 6 },
  username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3 },

  // Profile
  profile: { type: ProfileSchema, default: {} },

  // User Classification & Link
  type: {
    type: String,
    default: 'system',
    index: true
  },
  isRoot: { type: Boolean, default: false }, // Fast lookup for bypass logic
  warehouseId: { type: mongoose.Schema.Types.ObjectId, ref: 'warehouses' }, // Link Staff to Warehouse
  supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'suppliers' }, // Link to Supplier

  // Authorization
  roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'roles' },

  // Authentication & Security
  salt: { type: String },
  lastLoginAt: { type: Number },
  lastLoginIp: { type: String },
  lastChangePassAt: { type: Number },

  // Two-Factor Authentication (TOTP / Authenticator)
  totpSecret: { type: String, default: null },
  totpEnabled: { type: Boolean, default: false },
  recoveryCodes: { type: [String], default: [] },

  // Status
  isActive: { type: Boolean, default: true },
  isDeleted: { type: Boolean, default: false },
  deletedAt: { type: Number, default: null },

  // Standard Web Push Subscription Structure
  pushSubscriptions: { type: [PushSubscriptionSchema], default: [] },

  // History & Audit
  history: { type: [ChangeDataSchema], default: [] },

  // Timestamps
  createdAt: { type: Number },
  updatedAt: { type: Number }
}, {
  timestamps: { currentTime: () => Date.now() },
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
})

// Virtual for backward compatibility: Link Customer to User
UserSchema.virtual('customerId', {
  ref: 'customers',
  localField: '_id',
  foreignField: 'userId',
  justOne: true
})

// ============================================
// DATABASE INDEXES FOR PERFORMANCE
// ============================================

// 1. Unique Indexes (Already defined in schema: email, username)
// email and username have unique: true in field definition

// 2. Authentication & Lookup
// UserSchema.index({ email: 1 }) // Login lookup (already unique)
// UserSchema.index({ username: 1 }) // Login lookup (already unique)
UserSchema.index({ type: 1, isActive: 1, isDeleted: 1 }) // User listing by type
UserSchema.index({ isRoot: 1 }) // Fast root user check

// 3. Supplier & Warehouse Links
UserSchema.index({ supplierId: 1 }, { sparse: true })
UserSchema.index({ warehouseId: 1 }, { sparse: true })

// 4. Role-based Queries
UserSchema.index({ roleId: 1, isActive: 1 }) // Users by role

// 5. Activity Tracking
UserSchema.index({ lastLoginAt: -1 }) // Recent logins
UserSchema.index({ isActive: 1, lastLoginAt: -1 }) // Active users by last login

// Hash password before saving
UserSchema.pre('save', async function (this: IUserDocument) {
  if (!this.isModified('password')) return

  try {
    const salt = await bcrypt.genSalt(10)
    this.password = await bcrypt.hash(this.password, salt)
  } catch (error: any) {
    throw error
  }
})

// Method to compare password
UserSchema.methods.comparePassword = async function (this: IUserDocument, candidatePassword: string): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password)
}

// Remove password and sensitive 2FA data from JSON output
UserSchema.methods.toJSON = function () {
  const obj = this.toObject()
  delete obj.password
  delete obj.salt
  delete obj.totpSecret
  delete obj.recoveryCodes
  return obj
}

export const User: mongoose.Model<IUserDocument> = (mongoose.models.users as mongoose.Model<IUserDocument>) || mongoose.model<IUserDocument>('users', UserSchema)
