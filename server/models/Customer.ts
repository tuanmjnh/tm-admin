import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export type CustomerSegment = 'retail' | 'vip' | 'wholesale';
export type CustomerGender = 'male' | 'female' | 'other' | '';

export interface CustomerAddressDoc {
  id?: string;
  label?: string;
  recipientName?: string;
  fullName?: string;
  phone?: string;
  street?: string;
  ward?: string;
  district?: string;
  city?: string;
  province?: string;
  country?: string;
  isDefault?: boolean;
}

export interface CustomerBankAccountDoc {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  branch?: string;
  isDefault?: boolean;
}

export interface CustomerSocialLinksDoc {
  facebook?: string;
  zalo?: string;
  instagram?: string;
  linkedin?: string;
  website?: string;
}

export interface CustomerDoc {
  _id: string;
  customerCode: string;
  name: string;
  phone: string;
  email: string;
  avatar?: string;
  gender?: CustomerGender;
  birthday?: string;
  segment: CustomerSegment;
  segmentCode: string;
  hubUserId: string;
  loyaltyPoints: number;
  address: string;
  addresses?: CustomerAddressDoc[];
  bankAccounts?: CustomerBankAccountDoc[];
  socialLinks?: CustomerSocialLinksDoc;
  totalOrders: number;
  totalSpent: number;
  note: string;
  active: boolean;
  isDeleted?: boolean;
  deletedAt?: Date | null;
  deletedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const customerAddressSchema = new Schema<CustomerAddressDoc>(
  {
    id: { type: String, default: '', trim: true },
    label: { type: String, default: '', trim: true },
    recipientName: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    street: { type: String, default: '', trim: true },
    ward: { type: String, default: '', trim: true },
    district: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    country: { type: String, default: 'Vietnam', trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false }
);

const customerBankAccountSchema = new Schema<CustomerBankAccountDoc>(
  {
    bankName: { type: String, default: '', trim: true },
    accountNumber: { type: String, default: '', trim: true },
    accountHolder: { type: String, default: '', trim: true },
    branch: { type: String, default: '', trim: true },
    isDefault: { type: Boolean, default: false },
  },
  { _id: false }
);

const customerSocialLinksSchema = new Schema<CustomerSocialLinksDoc>(
  {
    facebook: { type: String, default: '', trim: true },
    zalo: { type: String, default: '', trim: true },
    instagram: { type: String, default: '', trim: true },
    linkedin: { type: String, default: '', trim: true },
    website: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const customerSchema = new Schema<CustomerDoc>(
  {
    customerCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    avatar: { type: String, default: '', trim: true },
    gender: { type: String, enum: ['male', 'female', 'other', ''], default: '' },
    birthday: { type: String, default: '', trim: true },
    segment: { type: String, enum: ['retail', 'vip', 'wholesale'], default: 'retail' },
    segmentCode: { type: String, default: '', trim: true, uppercase: true },
    hubUserId: { type: String, default: '', trim: true, index: true },
    loyaltyPoints: { type: Number, default: 0, min: 0 },
    address: { type: String, default: '', trim: true },
    addresses: { type: [customerAddressSchema], default: [] },
    bankAccounts: { type: [customerBankAccountSchema], default: [] },
    socialLinks: { type: customerSocialLinksSchema, default: undefined },
    totalOrders: { type: Number, default: 0, min: 0 },
    totalSpent: { type: Number, default: 0, min: 0 },
    note: { type: String, default: '' },
    active: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'customers' }
);

customerSchema.index({ createdAt: -1 });
customerSchema.index({ isDeleted: 1, createdAt: -1 });
customerSchema.index({ segment: 1, totalSpent: -1 });
customerSchema.index({ phone: 1 });
customerSchema.index({ email: 1 });

export function getCustomerModel(conn: Connection): Model<CustomerDoc> {
  return (
    (conn.models.Customer as Model<CustomerDoc> | undefined) ??
    conn.model<CustomerDoc>('Customer', customerSchema)
  );
}
