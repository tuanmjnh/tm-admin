import 'server-only';
import { type Connection, type Model, Schema } from 'mongoose';
import type { AccountRole } from '@/server/policies/permissions';

export type SecurityActionType =
  | 'unlock_account'
  | 'reset_mfa'
  | 'reset_password'
  | 'change_role';

export type SecurityActionStatus = 'pending' | 'executed' | 'rejected' | 'cancelled';

export interface SecurityActionDiffItem {
  field: string;
  before: string;
  after: string;
}

export interface SecurityActionActor {
  id: string;
  email: string;
  displayName: string;
  role: AccountRole;
}

export interface SecurityActionPayload {
  role?: AccountRole;
  roleCodes?: string[];
  /** Always stored pre-hashed with scrypt; plaintext passwords are never persisted. */
  passwordHash?: string;
  revokeSessions?: boolean;
}

export interface SecurityActionRequestDoc {
  actionType: SecurityActionType;
  targetAccountId: string;
  targetEmail: string;
  targetDisplayName: string;
  targetRole: AccountRole;
  status: SecurityActionStatus;
  reason: string;
  previewDiff: SecurityActionDiffItem[];
  payload: SecurityActionPayload;
  requestedBy: SecurityActionActor;
  reviewedBy?: SecurityActionActor;
  reviewedAt?: Date | null;
  reviewNote?: string;
  executedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const actorSchema = new Schema<SecurityActionActor>(
  {
    id: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    displayName: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ['root', 'admin', 'staff', 'customer', 'supplier'],
      required: true,
    },
  },
  { _id: false }
);

const diffItemSchema = new Schema<SecurityActionDiffItem>(
  {
    field: { type: String, required: true, trim: true },
    before: { type: String, default: '' },
    after: { type: String, default: '' },
  },
  { _id: false }
);

const payloadSchema = new Schema<SecurityActionPayload>(
  {
    role: {
      type: String,
      enum: ['root', 'admin', 'staff', 'customer', 'supplier'],
    },
    roleCodes: { type: [String], default: undefined },
    passwordHash: { type: String },
    revokeSessions: { type: Boolean, default: true },
  },
  { _id: false }
);

const SecurityActionRequestSchema = new Schema<SecurityActionRequestDoc>(
  {
    actionType: {
      type: String,
      enum: ['unlock_account', 'reset_mfa', 'reset_password', 'change_role'],
      required: true,
      index: true,
    },
    targetAccountId: { type: String, required: true, trim: true, index: true },
    targetEmail: { type: String, required: true, trim: true, lowercase: true },
    targetDisplayName: { type: String, required: true, trim: true },
    targetRole: {
      type: String,
      enum: ['root', 'admin', 'staff', 'customer', 'supplier'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'executed', 'rejected', 'cancelled'],
      default: 'pending',
      required: true,
      index: true,
    },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    previewDiff: { type: [diffItemSchema], default: [] },
    payload: { type: payloadSchema, default: () => ({}) },
    requestedBy: { type: actorSchema, required: true },
    reviewedBy: { type: actorSchema, default: undefined },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: '', trim: true, maxlength: 500 },
    executedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'security_action_requests',
  }
);

SecurityActionRequestSchema.index({ status: 1, createdAt: -1 });
SecurityActionRequestSchema.index({ targetAccountId: 1, status: 1 });

export function getSecurityActionRequestModel(
  conn: Connection
): Model<SecurityActionRequestDoc> {
  return (
    (conn.models.SecurityActionRequest as Model<SecurityActionRequestDoc>) ||
    conn.model<SecurityActionRequestDoc>('SecurityActionRequest', SecurityActionRequestSchema)
  );
}
