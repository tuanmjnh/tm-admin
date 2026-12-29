import 'server-only';
import { Schema, type Connection, type Model } from 'mongoose';
import type {
  CurrencyRateItem,
  DateTimeConfig,
  FinanceConfig,
  InventoryPolicyConfig,
  LocalizationConfig,
  SecurityPolicyConfig,
} from '@/lib/systemConfig';

export interface SystemConfigDoc {
  key: string;
  defaultEditor: 'tiptap' | 'tinymce';
  allowEditorSwitch: boolean;
  publishToWebsite: boolean;
  seoTitleTemplate: string;
  siteShortName: string;
  timezone: string;
  localization: LocalizationConfig;
  dateTime: DateTimeConfig;
  finance: FinanceConfig;
  inventory?: InventoryPolicyConfig;
  securityPolicy?: SecurityPolicyConfig;
  updatedAt: Date;
}

const currencyRateSchema = new Schema<CurrencyRateItem>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    symbol: { type: String, required: true, trim: true },
    exchangeRate: { type: Number, required: true, min: 0.000001 },
    decimalPlaces: { type: Number, enum: [0, 2], default: 0 },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const systemConfigSchema = new Schema<SystemConfigDoc>(
  {
    key: { type: String, required: true, unique: true, default: 'primary' },
    defaultEditor: { type: String, enum: ['tiptap', 'tinymce'], default: 'tiptap' },
    allowEditorSwitch: { type: Boolean, default: true },
    publishToWebsite: { type: Boolean, default: true },
    seoTitleTemplate: { type: String, default: '%s | TM-Admin' },
    siteShortName: { type: String, default: 'TM-Admin' },
    timezone: { type: String, default: 'Asia/Ho_Chi_Minh' },
    localization: {
      defaultAdminLocale: { type: String, enum: ['vi', 'en'], default: 'vi' },
      defaultSiteLocale: { type: String, default: 'vi' },
      fallbackLocale: { type: String, default: 'vi' },
      autoDetectLocale: { type: Boolean, default: true },
      urlStrategy: {
        type: String,
        enum: ['prefix_except_default', 'prefix_all', 'query'],
        default: 'prefix_except_default',
      },
      country: { type: String, default: 'VN' },
      measurementUnit: { type: String, enum: ['metric', 'imperial'], default: 'metric' },
    },
    dateTime: {
      timezone: { type: String, default: 'Asia/Ho_Chi_Minh' },
      dateFormat: {
        type: String,
        enum: ['DD/MM/YYYY', 'YYYY-MM-DD', 'MM/DD/YYYY', 'DD MMM YYYY'],
        default: 'DD/MM/YYYY',
      },
      timeFormat: { type: String, enum: ['24h', '12h'], default: '24h' },
      firstDayOfWeek: { type: String, enum: ['monday', 'sunday'], default: 'monday' },
      numberFormat: {
        type: String,
        enum: ['vi-VN', 'en-US', 'de-DE', 'ja-JP'],
        default: 'vi-VN',
      },
      relativeTime: { type: Boolean, default: true },
    },
    finance: {
      baseCurrency: { type: String, default: 'VND' },
      currencyPosition: { type: String, enum: ['suffix', 'prefix'], default: 'suffix' },
      currencySpace: { type: Boolean, default: true },
      decimalPlaces: { type: Number, enum: [0, 2], default: 0 },
      roundingMode: { type: String, enum: ['round', 'ceil', 'floor'], default: 'round' },
      taxEnabled: { type: Boolean, default: true },
      taxRate: { type: Number, min: 0, max: 100, default: 8 },
      taxInclusive: { type: Boolean, default: true },
      fiscalYearStartMonth: { type: Number, min: 1, max: 12, default: 1 },
      orderPrefix: { type: String, default: 'DH-' },
      purchasePrefix: { type: String, default: 'PO-' },
      financePrefix: { type: String, default: 'TC-' },
      currencies: { type: [currencyRateSchema], default: [] },
    },
    inventory: {
      mode: {
        type: String,
        enum: ['off', 'simple', 'full'],
        default: 'full',
      },
      allowNegativeStock: { type: Boolean, default: false },
      autoOutOfStockStatus: { type: Boolean, default: true },
      requireVoucherForStockAdjustment: { type: Boolean, default: false },
      defaultLowStockThreshold: { type: Number, min: 0, max: 100000, default: 10 },
      defaultWarehouseId: { type: String, default: '' },
    },
    securityPolicy: {
      mfaEnforcement: {
        type: String,
        enum: ['off', 'privileged', 'all_staff'],
        default: 'off',
      },
      maxFailedAttempts: { type: Number, min: 3, max: 15, default: 5 },
      baseLockMinutes: { type: Number, min: 5, max: 120, default: 15 },
    },
  },
  {
    timestamps: true,
    collection: 'system_configs',
  }
);

export function getSystemConfigModel(conn: Connection): Model<SystemConfigDoc> {
  return (
    (conn.models.SystemConfig as Model<SystemConfigDoc>) ||
    conn.model<SystemConfigDoc>('SystemConfig', systemConfigSchema)
  );
}
