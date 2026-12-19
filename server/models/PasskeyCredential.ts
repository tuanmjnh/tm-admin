import 'server-only';
import { type Connection, type Model, Schema, type Types } from 'mongoose';

export interface PasskeyCredentialDoc {
  accountId: Types.ObjectId;
  credentialId: string;
  publicKey: Buffer;
  counter: number;
  transports: string[];
  deviceType: string;
  backedUp: boolean;
  aaguid?: string;
  name: string;
  lastUsedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PasskeyCredentialSchema = new Schema<PasskeyCredentialDoc>(
  {
    accountId: {
      type: Schema.Types.ObjectId,
      ref: 'Account',
      required: true,
      index: true,
    },
    credentialId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    // Stored strictly server-side; never projected to API responses.
    publicKey: {
      type: Buffer,
      required: true,
    },
    counter: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    transports: {
      type: [String],
      default: [],
    },
    deviceType: {
      type: String,
      default: 'multiDevice',
      trim: true,
    },
    backedUp: {
      type: Boolean,
      default: false,
    },
    aaguid: {
      type: String,
      default: '',
      trim: true,
    },
    name: {
      type: String,
      default: 'Passkey',
      trim: true,
      maxlength: 80,
    },
    lastUsedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true, collection: 'passkey_credentials' }
);

export function getPasskeyCredentialModel(conn: Connection): Model<PasskeyCredentialDoc> {
  return (
    (conn.models.PasskeyCredential as Model<PasskeyCredentialDoc>) ||
    conn.model<PasskeyCredentialDoc>('PasskeyCredential', PasskeyCredentialSchema)
  );
}
