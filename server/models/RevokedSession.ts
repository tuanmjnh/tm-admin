import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';

export interface RevokedSessionDoc {
  jti: string;
  expiresAt: Date;
  revokedBy: string;
  reason: string;
  createdAt: Date;
}

const revokedSessionSchema = new Schema<RevokedSessionDoc>(
  {
    jti: { type: String, required: true, unique: true, trim: true },
    expiresAt: { type: Date, required: true },
    revokedBy: { type: String, default: '', trim: true },
    reason: { type: String, default: 'logout', trim: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'revoked_sessions',
  }
);

// MongoDB TTL index automatically purges expired revocation markers
revokedSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export function getRevokedSessionModel(conn: Connection): Model<RevokedSessionDoc> {
  return (
    (conn.models.RevokedSession as Model<RevokedSessionDoc>) ||
    conn.model<RevokedSessionDoc>('RevokedSession', revokedSessionSchema)
  );
}
