import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { AccountRole } from '@/server/policies/permissions';

export interface UserSessionDoc {
  jti: string;
  accountId: string;
  email: string;
  displayName: string;
  role: AccountRole;
  userAgent: string;
  ip: string;
  revokedAt?: Date | null;
  revokedBy?: string;
  expiresAt: Date;
  createdAt: Date;
}

const userSessionSchema = new Schema<UserSessionDoc>(
  {
    jti: { type: String, required: true, unique: true, index: true },
    accountId: { type: String, required: true, index: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    displayName: { type: String, default: '' },
    role: {
      type: String,
      enum: ['root', 'admin', 'staff', 'customer', 'supplier'],
      default: 'staff',
    },
    userAgent: { type: String, default: '', maxlength: 300 },
    ip: { type: String, default: '', maxlength: 80 },
    revokedAt: { type: Date, default: null },
    revokedBy: { type: String, default: '' },
    expiresAt: { type: Date, required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'user_sessions',
  }
);

// Automatically expire historical session records 7 days after token expiry
userSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });
userSessionSchema.index({ accountId: 1, createdAt: -1 });

export function getUserSessionModel(conn: Connection): Model<UserSessionDoc> {
  return (
    (conn.models.UserSession as Model<UserSessionDoc>) ||
    conn.model<UserSessionDoc>('UserSession', userSessionSchema)
  );
}

export function serializeUserSession(
  doc: UserSessionDoc & { _id: { toString: () => string } },
  currentJti?: string | null
) {
  const now = Date.now();
  const expiresAtIso = doc.expiresAt ? new Date(doc.expiresAt).toISOString() : new Date().toISOString();
  const expired = new Date(expiresAtIso).getTime() <= now;
  const revoked = Boolean(doc.revokedAt);
  const status: 'active' | 'revoked' | 'expired' = revoked
    ? 'revoked'
    : expired
      ? 'expired'
      : 'active';

  return {
    id: doc._id.toString(),
    jti: doc.jti,
    accountId: doc.accountId,
    email: doc.email,
    displayName: doc.displayName || doc.email,
    role: doc.role,
    userAgent: doc.userAgent || '',
    ip: doc.ip || '',
    status,
    isCurrent: Boolean(currentJti && doc.jti === currentJti),
    revokedAt: doc.revokedAt ? new Date(doc.revokedAt).toISOString() : null,
    revokedBy: doc.revokedBy || '',
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    expiresAt: expiresAtIso,
  };
}
