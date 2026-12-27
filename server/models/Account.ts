import 'server-only';
import { type Connection, type Model, Schema } from 'mongoose';
import type { AccountRole } from '@/server/policies/permissions';

export interface AccountMfaDoc {
  enabled: boolean;
  secretEnc?: string;
  pendingSecretEnc?: string;
  recoveryCodeHashes?: string[];
  enrolledAt?: Date;
  lastVerifiedAt?: Date;
  lastUsedStep?: number;
}

export interface AccountDoc {
  email: string;
  username?: string;
  displayName: string;
  avatar?: string;
  phone?: string;
  bio?: string;
  passwordHash: string;
  authProvider?: 'local' | 'google';
  providerSubject?: string;
  role: AccountRole;
  roleCodes?: string[];
  linkedEntityCode: string;
  active: boolean;
  lastLoginAt?: Date;
  failedLoginAttempts?: number;
  lockedUntil?: Date | null;
  lockLevel?: number;
  lastFailedLoginAt?: Date | null;
  mfa?: AccountMfaDoc;
  createdAt: Date;
  updatedAt: Date;
}

const AccountMfaSchema = new Schema<AccountMfaDoc>(
  {
    enabled: { type: Boolean, default: false },
    secretEnc: { type: String },
    pendingSecretEnc: { type: String },
    recoveryCodeHashes: { type: [String], default: [] },
    enrolledAt: { type: Date },
    lastVerifiedAt: { type: Date },
    lastUsedStep: { type: Number },
  },
  { _id: false }
);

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
    avatar: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    bio: { type: String, default: '', trim: true },
    passwordHash: { type: String, required: true },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    providerSubject: {
      type: String,
      default: undefined,
      trim: true,
    },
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
    // Additive security hardening fields (S-01: lockout + TOTP MFA).
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lockLevel: { type: Number, default: 0 },
    lastFailedLoginAt: { type: Date, default: null },
    mfa: { type: AccountMfaSchema, default: () => ({ enabled: false, recoveryCodeHashes: [] }) },
  },
  { timestamps: true }
);

AccountSchema.index(
  { authProvider: 1, providerSubject: 1 },
  {
    unique: true,
    partialFilterExpression: { providerSubject: { $type: 'string', $gt: '' } },
  }
);

export function getAccountModel(conn: Connection): Model<AccountDoc> {
  return (conn.models.Account as Model<AccountDoc>) || conn.model<AccountDoc>('Account', AccountSchema);
}
