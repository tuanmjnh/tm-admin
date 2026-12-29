export interface CurrencyRateItem {
  code: string;
  name: string;
  symbol: string;
  exchangeRate: number;
  decimalPlaces: 0 | 2;
  enabled: boolean;
}

export interface LocalizationConfig {
  defaultAdminLocale: 'vi' | 'en';
  defaultSiteLocale: string;
  fallbackLocale: string;
  autoDetectLocale: boolean;
  urlStrategy: 'prefix_except_default' | 'prefix_all' | 'query';
  country: string;
  measurementUnit: 'metric' | 'imperial';
}

export interface DateTimeConfig {
  timezone: string;
  dateFormat: 'DD/MM/YYYY' | 'YYYY-MM-DD' | 'MM/DD/YYYY' | 'DD MMM YYYY';
  timeFormat: '24h' | '12h';
  firstDayOfWeek: 'monday' | 'sunday';
  numberFormat: 'vi-VN' | 'en-US' | 'de-DE' | 'ja-JP';
  relativeTime: boolean;
}

export interface FinanceConfig {
  baseCurrency: string;
  currencyPosition: 'suffix' | 'prefix';
  currencySpace: boolean;
  decimalPlaces: 0 | 2;
  roundingMode: 'round' | 'ceil' | 'floor';
  taxEnabled: boolean;
  taxRate: number;
  taxInclusive: boolean;
  fiscalYearStartMonth: number;
  orderPrefix: string;
  purchasePrefix: string;
  financePrefix: string;
  currencies: CurrencyRateItem[];
}

export type MfaEnforcementPolicy = 'off' | 'privileged' | 'all_staff';

export interface SecurityPolicyConfig {
  mfaEnforcement: MfaEnforcementPolicy;
  maxFailedAttempts: number;
  baseLockMinutes: number;
}

export type InventoryMode = 'off' | 'simple' | 'full';

export interface InventoryPolicyConfig {
  mode: InventoryMode;
  allowNegativeStock: boolean;
  autoOutOfStockStatus: boolean;
  requireVoucherForStockAdjustment: boolean;
  defaultLowStockThreshold: number;
  defaultWarehouseId: string;
}

export interface SystemConfigData {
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
}

export const DEFAULT_CURRENCIES: CurrencyRateItem[] = [
  {
    code: 'VND',
    name: 'Việt Nam Đồng',
    symbol: '₫',
    exchangeRate: 1,
    decimalPlaces: 0,
    enabled: true,
  },
  {
    code: 'USD',
    name: 'US Dollar',
    symbol: '$',
    exchangeRate: 25450,
    decimalPlaces: 2,
    enabled: true,
  },
  {
    code: 'EUR',
    name: 'Euro',
    symbol: '€',
    exchangeRate: 27100,
    decimalPlaces: 2,
    enabled: true,
  },
  {
    code: 'JPY',
    name: 'Japanese Yen',
    symbol: '¥',
    exchangeRate: 166,
    decimalPlaces: 0,
    enabled: false,
  },
  {
    code: 'SGD',
    name: 'Singapore Dollar',
    symbol: 'S$',
    exchangeRate: 18950,
    decimalPlaces: 2,
    enabled: false,
  },
];

export const CURRENCY_PRESETS: Omit<CurrencyRateItem, 'enabled'>[] = [
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', exchangeRate: 18.4, decimalPlaces: 0 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', exchangeRate: 740, decimalPlaces: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', exchangeRate: 32200, decimalPlaces: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', exchangeRate: 16500, decimalPlaces: 2 },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', exchangeRate: 3520, decimalPlaces: 2 },
];

export const TIMEZONE_OPTIONS = [
  { value: 'Asia/Ho_Chi_Minh', label: 'Asia/Ho_Chi_Minh (GMT+7)' },
  { value: 'Asia/Bangkok', label: 'Asia/Bangkok (GMT+7)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (GMT+8)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (GMT+9)' },
  { value: 'Asia/Seoul', label: 'Asia/Seoul (GMT+9)' },
  { value: 'UTC', label: 'UTC (GMT+0)' },
  { value: 'Europe/London', label: 'Europe/London (GMT+0/+1)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (GMT+1/+2)' },
  { value: 'America/New_York', label: 'America/New_York (GMT-5/-4)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (GMT-8/-7)' },
] as const;

export const COUNTRY_OPTIONS = [
  { code: 'VN', labelVi: 'Việt Nam', labelEn: 'Vietnam' },
  { code: 'US', labelVi: 'Hoa Kỳ', labelEn: 'United States' },
  { code: 'SG', labelVi: 'Singapore', labelEn: 'Singapore' },
  { code: 'JP', labelVi: 'Nhật Bản', labelEn: 'Japan' },
  { code: 'KR', labelVi: 'Hàn Quốc', labelEn: 'South Korea' },
  { code: 'TH', labelVi: 'Thái Lan', labelEn: 'Thailand' },
  { code: 'GB', labelVi: 'Vương quốc Anh', labelEn: 'United Kingdom' },
  { code: 'DE', labelVi: 'Đức', labelEn: 'Germany' },
  { code: 'AU', labelVi: 'Úc', labelEn: 'Australia' },
] as const;

export const DEFAULT_SYSTEM_CONFIG: SystemConfigData = {
  defaultEditor: 'tiptap',
  allowEditorSwitch: true,
  publishToWebsite: true,
  seoTitleTemplate: '%s | TM-Admin',
  siteShortName: 'TM-Admin',
  timezone: 'Asia/Ho_Chi_Minh',
  localization: {
    defaultAdminLocale: 'vi',
    defaultSiteLocale: 'vi',
    fallbackLocale: 'vi',
    autoDetectLocale: true,
    urlStrategy: 'prefix_except_default',
    country: 'VN',
    measurementUnit: 'metric',
  },
  dateTime: {
    timezone: 'Asia/Ho_Chi_Minh',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '24h',
    firstDayOfWeek: 'monday',
    numberFormat: 'vi-VN',
    relativeTime: true,
  },
  finance: {
    baseCurrency: 'VND',
    currencyPosition: 'suffix',
    currencySpace: true,
    decimalPlaces: 0,
    roundingMode: 'round',
    taxEnabled: true,
    taxRate: 8,
    taxInclusive: true,
    fiscalYearStartMonth: 1,
    orderPrefix: 'DH-',
    purchasePrefix: 'PO-',
    financePrefix: 'TC-',
    currencies: DEFAULT_CURRENCIES,
  },
  inventory: {
    mode: 'full',
    allowNegativeStock: false,
    autoOutOfStockStatus: true,
    requireVoucherForStockAdjustment: false,
    defaultLowStockThreshold: 10,
    defaultWarehouseId: '',
  },
  securityPolicy: {
    mfaEnforcement: 'off',
    maxFailedAttempts: 5,
    baseLockMinutes: 15,
  },
};

export function mergeSystemConfig(partial?: Partial<SystemConfigData> | null): SystemConfigData {
  if (!partial) return DEFAULT_SYSTEM_CONFIG;
  const rawTimezone =
    partial.dateTime?.timezone ??
    (partial.timezone ? partial.timezone.split(' ')[0] : undefined) ??
    DEFAULT_SYSTEM_CONFIG.dateTime.timezone;

  return {
    defaultEditor: partial.defaultEditor ?? DEFAULT_SYSTEM_CONFIG.defaultEditor,
    allowEditorSwitch: partial.allowEditorSwitch ?? DEFAULT_SYSTEM_CONFIG.allowEditorSwitch,
    publishToWebsite: partial.publishToWebsite ?? DEFAULT_SYSTEM_CONFIG.publishToWebsite,
    seoTitleTemplate: partial.seoTitleTemplate ?? DEFAULT_SYSTEM_CONFIG.seoTitleTemplate,
    siteShortName: partial.siteShortName ?? DEFAULT_SYSTEM_CONFIG.siteShortName,
    timezone: rawTimezone,
    localization: {
      ...DEFAULT_SYSTEM_CONFIG.localization,
      ...(partial.localization ?? {}),
    },
    dateTime: {
      ...DEFAULT_SYSTEM_CONFIG.dateTime,
      ...(partial.dateTime ?? {}),
      timezone: rawTimezone,
    },
    finance: {
      ...DEFAULT_SYSTEM_CONFIG.finance,
      ...(partial.finance ?? {}),
      currencies:
        Array.isArray(partial.finance?.currencies) && partial.finance.currencies.length > 0
          ? partial.finance.currencies
          : DEFAULT_SYSTEM_CONFIG.finance.currencies,
    },
    inventory: {
      mode:
        partial.inventory?.mode === 'off' ||
        partial.inventory?.mode === 'simple' ||
        partial.inventory?.mode === 'full'
          ? partial.inventory.mode
          : DEFAULT_SYSTEM_CONFIG.inventory?.mode ?? 'full',
      allowNegativeStock:
        typeof partial.inventory?.allowNegativeStock === 'boolean'
          ? partial.inventory.allowNegativeStock
          : DEFAULT_SYSTEM_CONFIG.inventory?.allowNegativeStock ?? false,
      autoOutOfStockStatus:
        typeof partial.inventory?.autoOutOfStockStatus === 'boolean'
          ? partial.inventory.autoOutOfStockStatus
          : DEFAULT_SYSTEM_CONFIG.inventory?.autoOutOfStockStatus ?? true,
      requireVoucherForStockAdjustment:
        typeof partial.inventory?.requireVoucherForStockAdjustment === 'boolean'
          ? partial.inventory.requireVoucherForStockAdjustment
          : DEFAULT_SYSTEM_CONFIG.inventory?.requireVoucherForStockAdjustment ?? false,
      defaultLowStockThreshold:
        typeof partial.inventory?.defaultLowStockThreshold === 'number' &&
        Number.isFinite(partial.inventory.defaultLowStockThreshold)
          ? Math.max(0, Math.round(partial.inventory.defaultLowStockThreshold))
          : DEFAULT_SYSTEM_CONFIG.inventory?.defaultLowStockThreshold ?? 10,
      defaultWarehouseId:
        typeof partial.inventory?.defaultWarehouseId === 'string'
          ? partial.inventory.defaultWarehouseId
          : DEFAULT_SYSTEM_CONFIG.inventory?.defaultWarehouseId ?? '',
    },
    securityPolicy: {
      mfaEnforcement:
        partial.securityPolicy?.mfaEnforcement ??
        DEFAULT_SYSTEM_CONFIG.securityPolicy?.mfaEnforcement ??
        'off',
      maxFailedAttempts:
        typeof partial.securityPolicy?.maxFailedAttempts === 'number'
          ? partial.securityPolicy.maxFailedAttempts
          : DEFAULT_SYSTEM_CONFIG.securityPolicy?.maxFailedAttempts ?? 5,
      baseLockMinutes:
        typeof partial.securityPolicy?.baseLockMinutes === 'number'
          ? partial.securityPolicy.baseLockMinutes
          : DEFAULT_SYSTEM_CONFIG.securityPolicy?.baseLockMinutes ?? 15,
    },
  };
}

export function formatNumberWithConfig(
  amount: number,
  config: SystemConfigData,
  fractionDigits = 0
): string {
  return new Intl.NumberFormat(config.dateTime.numberFormat, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount);
}

export function formatMoneyWithConfig(
  amount: number,
  config: SystemConfigData,
  currencyCode?: string
): string {
  const targetCode = currencyCode ?? config.finance.baseCurrency;
  const cur =
    config.finance.currencies.find((c) => c.code === targetCode) ??
    DEFAULT_CURRENCIES.find((c) => c.code === targetCode) ?? {
      code: targetCode,
      symbol: targetCode,
      decimalPlaces: config.finance.decimalPlaces,
    };

  const decimals = cur.code === config.finance.baseCurrency
    ? config.finance.decimalPlaces
    : cur.decimalPlaces;

  const factor = Math.pow(10, decimals);
  let normalized = amount;
  if (config.finance.roundingMode === 'ceil') {
    normalized = Math.ceil(amount * factor) / factor;
  } else if (config.finance.roundingMode === 'floor') {
    normalized = Math.floor(amount * factor) / factor;
  } else {
    normalized = Math.round(amount * factor) / factor;
  }

  const formattedNum = formatNumberWithConfig(normalized, config, decimals);
  const sep = config.finance.currencySpace ? ' ' : '';

  return config.finance.currencyPosition === 'prefix'
    ? `${cur.symbol}${sep}${formattedNum}`
    : `${formattedNum}${sep}${cur.symbol}`;
}

const MONTH_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const MONTH_SHORT_VI = [
  'Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6',
  'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12',
];

export function formatDateTimePreview(
  date: Date,
  config: SystemConfigData,
  uiLocale: 'vi' | 'en'
): { dateText: string; timeText: string; fullText: string } {
  let parts: Record<string, string> = {};
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: config.dateTime.timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    for (const p of formatter.formatToParts(date)) {
      if (p.type !== 'literal') parts[p.type] = p.value;
    }
  } catch {
    parts = {
      day: String(date.getDate()).padStart(2, '0'),
      month: String(date.getMonth() + 1).padStart(2, '0'),
      year: String(date.getFullYear()),
      hour: String(date.getHours()).padStart(2, '0'),
      minute: String(date.getMinutes()).padStart(2, '0'),
    };
  }

  const dd = parts.day ?? '25';
  const mm = parts.month ?? '11';
  const yyyy = parts.year ?? '2026';
  const monthIdx = Math.max(0, Math.min(11, Number(mm) - 1));
  const mmm = uiLocale === 'vi' ? MONTH_SHORT_VI[monthIdx] : MONTH_SHORT_EN[monthIdx];

  let dateText = `${dd}/${mm}/${yyyy}`;
  if (config.dateTime.dateFormat === 'YYYY-MM-DD') {
    dateText = `${yyyy}-${mm}-${dd}`;
  } else if (config.dateTime.dateFormat === 'MM/DD/YYYY') {
    dateText = `${mm}/${dd}/${yyyy}`;
  } else if (config.dateTime.dateFormat === 'DD MMM YYYY') {
    dateText = `${dd} ${mmm} ${yyyy}`;
  }

  const rawHour = Number(parts.hour ?? '14') % 24;
  const min = parts.minute ?? '30';
  let timeText = `${String(rawHour).padStart(2, '0')}:${min}`;
  if (config.dateTime.timeFormat === '12h') {
    const period = rawHour >= 12 ? 'PM' : 'AM';
    const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
    timeText = `${String(hour12).padStart(2, '0')}:${min} ${period}`;
  }

  return {
    dateText,
    timeText,
    fullText: `${dateText} · ${timeText}`,
  };
}
