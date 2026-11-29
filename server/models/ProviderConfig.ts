import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { ProviderCategory, ProviderGroup, ProviderModelItem } from '@/lib/providerCatalog';

export interface ProviderConfigDoc {
  key: string;
  group: ProviderGroup;
  category: ProviderCategory;
  enabled: boolean;
  config: Map<string, string>;
  encryptedSecrets: Map<string, string>;
  models?: ProviderModelItem[];
  modelsSyncedAt?: Date | null;
  updatedBy: string;
  updatedAt: Date;
}

const providerModelSchema = new Schema<ProviderModelItem>(
  {
    id: { type: String, required: true, trim: true },
    name: { type: String, trim: true },
    ownedBy: { type: String, trim: true },
    description: { type: String, trim: true },
    contextWindow: { type: Number },
  },
  { _id: false }
);

const providerConfigSchema = new Schema<ProviderConfigDoc>(
  {
    key: { type: String, required: true, unique: true, trim: true },
    group: { type: String, enum: ['ai', 'infra'], required: true },
    category: {
      type: String,
      enum: ['ai', 'storage', 'google', 'messaging', 'iam'],
      required: true,
    },
    enabled: { type: Boolean, default: false },
    config: { type: Map, of: String, default: () => new Map() },
    encryptedSecrets: { type: Map, of: String, default: () => new Map() },
    models: { type: [providerModelSchema], default: [] },
    modelsSyncedAt: { type: Date, default: null },
    updatedBy: { type: String, default: 'system' },
  },
  {
    timestamps: true,
    collection: 'provider_configs',
  }
);

export function getProviderConfigModel(conn: Connection): Model<ProviderConfigDoc> {
  return (
    (conn.models.ProviderConfig as Model<ProviderConfigDoc>) ||
    conn.model<ProviderConfigDoc>('ProviderConfig', providerConfigSchema)
  );
}
