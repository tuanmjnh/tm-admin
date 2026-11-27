import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type { ProviderCategory, ProviderGroup } from '@/lib/providerCatalog';

export interface ProviderConfigDoc {
  key: string;
  group: ProviderGroup;
  category: ProviderCategory;
  enabled: boolean;
  config: Map<string, string>;
  encryptedSecrets: Map<string, string>;
  updatedBy: string;
  updatedAt: Date;
}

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
