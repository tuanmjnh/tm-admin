import 'server-only';
import { type Connection, type Model, Schema } from 'mongoose';

export type PasskeyChallengePurpose = 'register' | 'login';

export interface PasskeyChallengeDoc {
  challengeId: string;
  challenge: string;
  purpose: PasskeyChallengePurpose;
  accountId: string | null;
  usedAt: Date | null;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PasskeyChallengeSchema = new Schema<PasskeyChallengeDoc>(
  {
    challengeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    challenge: {
      type: String,
      required: true,
      trim: true,
    },
    purpose: {
      type: String,
      enum: ['register', 'login'],
      required: true,
    },
    accountId: {
      type: String,
      default: null,
      index: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      // MongoDB TTL index removes expired challenges automatically.
      index: { expireAfterSeconds: 0 },
    },
  },
  { timestamps: true, collection: 'passkey_challenges' }
);

export function getPasskeyChallengeModel(conn: Connection): Model<PasskeyChallengeDoc> {
  return (
    (conn.models.PasskeyChallenge as Model<PasskeyChallengeDoc>) ||
    conn.model<PasskeyChallengeDoc>('PasskeyChallenge', PasskeyChallengeSchema)
  );
}
