import 'server-only';
import { type Connection, type Model, Schema } from 'mongoose';
import type { AccountRole } from '@/server/policies/permissions';

export interface AccountDoc {
  email: string;
  username?: string;
  displayName: string;
  passwordHash: string;
  role: AccountRole;
  roleCodes?: string[];
  linkedEntityCode: string;
  active: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<AccountDoc>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    username: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
    },
    displayName: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['root', 'admin', 'staff', 'customer', 'supplier'],
      default: 'admin',
      required: true,
    },
    roleCodes: {
      type: [String],
      default: [],
    },
    // Portal accounts resolve their business record through this code (ADR-006, A1-T10).
    // Non-unique: several accounts may point at one supplier/customer (D2 = B).
    linkedEntityCode: { type: String, default: '', trim: true, index: true },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export function getAccountModel(conn: Connection): Model<AccountDoc> {
  return (conn.models.Account as Model<AccountDoc>) || conn.model<AccountDoc>('Account', AccountSchema);
}
