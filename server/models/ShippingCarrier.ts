import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import {
  decryptProviderSecret,
  encryptProviderSecret,
  maskSecretValue,
} from '@/server/providers/runtime';

export type ShippingEnvironment = 'sandbox' | 'production';
export type ShippingPayer = 'shop' | 'customer';

export interface ShippingCarrierRateCard {
  baseFee: number;
  perKgFee: number;
  codFeePercent: number;
  freeShipThreshold: number;
  estimatedDaysMin: number;
  estimatedDaysMax: number;
}

export interface ShippingCarrierSettings {
  defaultServiceCode: string;
  payer: ShippingPayer;
  autoCompleteOrderOnDelivered: boolean;
  defaultNote: string;
}

export interface ShippingCarrierCredentials {
  username: string;
  passwordEncrypted: string;
  appId: string;
  appSecretEncrypted: string;
  customerCode: string;
  accessTokenEncrypted: string;
  webhookSecretEncrypted: string;
}

export interface ShippingCarrierDoc {
  _id: string;
  code: string;
  title: string;
  logo: string;
  environment: ShippingEnvironment;
  isConnected: boolean;
  isActive: boolean;
  isDefault: boolean;
  rateCard: ShippingCarrierRateCard;
  settings: ShippingCarrierSettings;
  credentials: ShippingCarrierCredentials;
  webhookUrlPath: string;
  createdAt: Date;
  updatedAt: Date;
}

const rateCardSchema = new Schema<ShippingCarrierRateCard>(
  {
    baseFee: { type: Number, default: 30000, min: 0 },
    perKgFee: { type: Number, default: 5000, min: 0 },
    codFeePercent: { type: Number, default: 1, min: 0, max: 20 },
    freeShipThreshold: { type: Number, default: 0, min: 0 },
    estimatedDaysMin: { type: Number, default: 1, min: 1, max: 30 },
    estimatedDaysMax: { type: Number, default: 3, min: 1, max: 45 },
  },
  { _id: false }
);

const settingsSchema = new Schema<ShippingCarrierSettings>(
  {
    defaultServiceCode: { type: String, default: 'STANDARD', trim: true },
    payer: { type: String, enum: ['shop', 'customer'], default: 'shop' },
    autoCompleteOrderOnDelivered: { type: Boolean, default: true },
    defaultNote: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const credentialsSchema = new Schema<ShippingCarrierCredentials>(
  {
    username: { type: String, default: '', trim: true },
    passwordEncrypted: { type: String, default: '' },
    appId: { type: String, default: '', trim: true },
    appSecretEncrypted: { type: String, default: '' },
    customerCode: { type: String, default: '', trim: true },
    accessTokenEncrypted: { type: String, default: '' },
    webhookSecretEncrypted: { type: String, default: '' },
  },
  { _id: false }
);

const shippingCarrierSchema = new Schema<ShippingCarrierDoc>(
  {
    code: { type: String, required: true, unique: true, trim: true, lowercase: true },
    title: { type: String, required: true, trim: true },
    logo: { type: String, default: '', trim: true },
    environment: { type: String, enum: ['sandbox', 'production'], default: 'sandbox' },
    isConnected: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isDefault: { type: Boolean, default: false },
    rateCard: { type: rateCardSchema, default: () => ({}) },
    settings: { type: settingsSchema, default: () => ({}) },
    credentials: { type: credentialsSchema, default: () => ({}) },
    webhookUrlPath: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'shipping_carriers' }
);

shippingCarrierSchema.index({ isActive: 1, isDefault: -1 });

export function getShippingCarrierModel(conn: Connection): Model<ShippingCarrierDoc> {
  return (
    (conn.models.ShippingCarrier as Model<ShippingCarrierDoc> | undefined) ??
    conn.model<ShippingCarrierDoc>('ShippingCarrier', shippingCarrierSchema)
  );
}

export interface ShippingCarrierCredentialInput {
  username?: string;
  password?: string;
  appId?: string;
  appSecret?: string;
  customerCode?: string;
  accessToken?: string;
  webhookSecret?: string;
}

export function mergeCarrierCredentials(
  existing: Partial<ShippingCarrierCredentials> | undefined,
  input: ShippingCarrierCredentialInput | undefined
): ShippingCarrierCredentials {
  const base: ShippingCarrierCredentials = {
    username: existing?.username ?? '',
    passwordEncrypted: existing?.passwordEncrypted ?? '',
    appId: existing?.appId ?? '',
    appSecretEncrypted: existing?.appSecretEncrypted ?? '',
    customerCode: existing?.customerCode ?? '',
    accessTokenEncrypted: existing?.accessTokenEncrypted ?? '',
    webhookSecretEncrypted: existing?.webhookSecretEncrypted ?? '',
  };

  if (!input) return base;

  if (input.username !== undefined) base.username = input.username.trim();
  if (input.appId !== undefined) base.appId = input.appId.trim();
  if (input.customerCode !== undefined) base.customerCode = input.customerCode.trim();

  if (input.password !== undefined) {
    const trimmed = input.password.trim();
    base.passwordEncrypted = trimmed ? encryptProviderSecret(trimmed) : '';
  }
  if (input.appSecret !== undefined) {
    const trimmed = input.appSecret.trim();
    base.appSecretEncrypted = trimmed ? encryptProviderSecret(trimmed) : '';
  }
  if (input.accessToken !== undefined) {
    const trimmed = input.accessToken.trim();
    base.accessTokenEncrypted = trimmed ? encryptProviderSecret(trimmed) : '';
  }
  if (input.webhookSecret !== undefined) {
    const trimmed = input.webhookSecret.trim();
    base.webhookSecretEncrypted = trimmed ? encryptProviderSecret(trimmed) : '';
  }

  return base;
}

export function getCarrierWebhookSecret(doc: Pick<ShippingCarrierDoc, 'credentials'>): string {
  const enc = doc.credentials?.webhookSecretEncrypted ?? '';
  return enc ? decryptProviderSecret(enc) : '';
}

export function serializeShippingCarrier(
  doc: ShippingCarrierDoc & { _id: { toString: () => string } }
) {
  const creds = doc.credentials ?? ({} as Partial<ShippingCarrierCredentials>);
  const decAccess = creds.accessTokenEncrypted ? decryptProviderSecret(creds.accessTokenEncrypted) : '';
  const decWebhook = creds.webhookSecretEncrypted
    ? decryptProviderSecret(creds.webhookSecretEncrypted)
    : '';
  const decAppSecret = creds.appSecretEncrypted ? decryptProviderSecret(creds.appSecretEncrypted) : '';
  const decPassword = creds.passwordEncrypted ? decryptProviderSecret(creds.passwordEncrypted) : '';

  const hasAnyCredential = Boolean(
    creds.username ||
      creds.appId ||
      creds.customerCode ||
      decAccess ||
      decWebhook ||
      decAppSecret ||
      decPassword
  );

  return {
    id: doc._id.toString(),
    code: doc.code,
    title: doc.title,
    logo: doc.logo ?? '',
    environment: doc.environment ?? 'sandbox',
    isConnected: Boolean(doc.isConnected || hasAnyCredential),
    isActive: doc.isActive ?? true,
    isDefault: doc.isDefault ?? false,
    rateCard: {
      baseFee: doc.rateCard?.baseFee ?? 30000,
      perKgFee: doc.rateCard?.perKgFee ?? 5000,
      codFeePercent: doc.rateCard?.codFeePercent ?? 1,
      freeShipThreshold: doc.rateCard?.freeShipThreshold ?? 0,
      estimatedDaysMin: doc.rateCard?.estimatedDaysMin ?? 1,
      estimatedDaysMax: doc.rateCard?.estimatedDaysMax ?? 3,
    },
    settings: {
      defaultServiceCode: doc.settings?.defaultServiceCode ?? 'STANDARD',
      payer: doc.settings?.payer ?? 'shop',
      autoCompleteOrderOnDelivered: doc.settings?.autoCompleteOrderOnDelivered ?? true,
      defaultNote: doc.settings?.defaultNote ?? '',
    },
    credentialsMeta: {
      username: creds.username ?? '',
      appId: creds.appId ?? '',
      customerCode: creds.customerCode ?? '',
      hasPassword: Boolean(decPassword),
      hasAppSecret: Boolean(decAppSecret),
      hasAccessToken: Boolean(decAccess),
      hasWebhookSecret: Boolean(decWebhook),
      accessTokenMasked: decAccess ? maskSecretValue(decAccess) : '',
      webhookSecretMasked: decWebhook ? maskSecretValue(decWebhook) : '',
    },
    webhookUrlPath: doc.webhookUrlPath || `/api/v1/webhooks/shipping/${doc.code}`,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : '',
  };
}
