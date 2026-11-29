import 'server-only';
import type { Connection } from 'mongoose';
import {
  mergeSystemConfig,
  type CurrencyRateItem,
  type DateTimeConfig,
  type FinanceConfig,
  type LocalizationConfig,
  type SystemConfigData,
} from '@/lib/systemConfig';
import { getLanguageModel } from '@/server/models/Language';
import { getSystemConfigModel, type SystemConfigDoc } from '@/server/models/SystemConfig';

const POSITIONAL_LOCALE_ORDER = ['vi', 'en', 'zh', 'ja', 'ko', 'fr', 'de', 'th'] as const;

const KNOWN_LANGUAGE_META: Record<string, { name: string; nativeName: string }> = {
  vi: { name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  en: { name: 'English', nativeName: 'English' },
  zh: { name: 'Chinese', nativeName: '中文' },
  ja: { name: 'Japanese', nativeName: '日本語' },
  ko: { name: 'Korean', nativeName: '한국어' },
  fr: { name: 'French', nativeName: 'Français' },
  de: { name: 'German', nativeName: 'Deutsch' },
  th: { name: 'Thai', nativeName: 'ไทย' },
};

function unwrapLeafString(val: unknown): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const obj = val as Record<string, unknown>;
    for (const key of ['vi', 'en', 'title', 'name', 'label', 'text', 'value', 'slug']) {
      const candidate = obj[key];
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim();
      }
    }
  }
  return '';
}

/**
 * Safely normalizes any localized field (Map, plain locale object, string, array,
 * or numeric-keyed object like {"0": "viText", "1": "enText"}) into a clean
 * locale-keyed Record<string, string>. Never produces "[object Object]".
 */
export function normalizeLocalizedRecord(input: unknown): Record<string, string> {
  if (!input) return {};

  if (typeof input === 'string') {
    const trimmed = input.trim();
    return trimmed ? { vi: trimmed } : {};
  }

  if (Array.isArray(input)) {
    const out: Record<string, string> = {};
    input.forEach((item, idx) => {
      const text = unwrapLeafString(item);
      if (text) {
        const localeKey = POSITIONAL_LOCALE_ORDER[idx] ?? `lang_${idx}`;
        out[localeKey] = text;
      }
    });
    return out;
  }

  if (input instanceof Map) {
    const plain: Record<string, unknown> = {};
    for (const [k, v] of input.entries()) {
      plain[String(k)] = v;
    }
    return normalizeLocalizedRecord(plain);
  }

  if (typeof input !== 'object') return {};

  const entries = Object.entries(input as Record<string, unknown>).filter(
    ([k, v]) => !k.startsWith('$') && !k.startsWith('_') && v !== undefined && v !== null
  );
  if (entries.length === 0) return {};

  const allNumericKeys = entries.every(([k]) => /^\d+$/.test(k));
  const out: Record<string, string> = {};

  if (allNumericKeys) {
    entries
      .sort(([a], [b]) => Number(a) - Number(b))
      .forEach(([k, v]) => {
        const idx = Number(k);
        const text = unwrapLeafString(v);
        if (text) {
          const localeKey = POSITIONAL_LOCALE_ORDER[idx] ?? `lang_${idx}`;
          out[localeKey] = text;
        }
      });
    return out;
  }

  for (const [k, v] of entries) {
    const text = unwrapLeafString(v);
    if (text) {
      out[k] = text;
    }
  }
  return out;
}

/**
 * Extracts a single human-readable string from a plain string or localized object/Map/array.
 * Never returns "[object Object]".
 */
export function extractLocalizedString(
  input: unknown,
  preferredLocale = 'vi',
  fallback = ''
): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    return trimmed || fallback;
  }
  const rec = normalizeLocalizedRecord(input);
  return (
    rec[preferredLocale] ||
    rec.vi ||
    rec.en ||
    Object.values(rec).find((v) => v.trim().length > 0) ||
    fallback
  );
}

export interface CompatCompanyDto {
  companyName: Record<string, string>;
  brandName: string;
  taxCode: string;
  email: string;
  phone: string;
  address: string;
  about: Record<string, string>;
  website?: string;
  hotline?: string;
  fax?: string;
  logo?: string;
  favicon?: string;
}

function extractCompanyAddress(rawAddress: unknown): string {
  if (typeof rawAddress === 'string') return rawAddress.trim();
  if (Array.isArray(rawAddress)) {
    const defaultEntry =
      rawAddress.find(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          (entry as Record<string, unknown>).isDefault === true
      ) ?? rawAddress[0];
    if (!defaultEntry) return '';
    if (typeof defaultEntry === 'string') return defaultEntry.trim();
    if (typeof defaultEntry === 'object') {
      const obj = defaultEntry as Record<string, unknown>;
      return extractLocalizedString(obj.address ?? obj.label ?? obj.text ?? obj);
    }
    return '';
  }
  return extractLocalizedString(rawAddress);
}

export function serializeCompatCompany(rawDoc: Record<string, unknown>): CompatCompanyDto {
  const cName = normalizeLocalizedRecord(rawDoc.companyName);
  const companyName =
    Object.keys(cName).length > 0 ? cName : normalizeLocalizedRecord(rawDoc.name);

  const shortNameText = extractLocalizedString(rawDoc.shortName);
  const brandName =
    (typeof rawDoc.brandName === 'string' && rawDoc.brandName.trim()) ||
    shortNameText ||
    companyName.vi ||
    companyName.en ||
    '';

  const aboutMap = normalizeLocalizedRecord(rawDoc.about);
  const about =
    Object.keys(aboutMap).length > 0 ? aboutMap : normalizeLocalizedRecord(rawDoc.desc);

  return {
    companyName,
    brandName,
    taxCode: typeof rawDoc.taxCode === 'string' ? rawDoc.taxCode.trim() : '',
    email: typeof rawDoc.email === 'string' ? rawDoc.email.trim() : '',
    phone:
      (typeof rawDoc.phone === 'string' && rawDoc.phone.trim()) ||
      (typeof rawDoc.hotline === 'string' && rawDoc.hotline.trim()) ||
      '',
    address: extractCompanyAddress(rawDoc.address),
    about,
    ...(typeof rawDoc.website === 'string' && rawDoc.website.trim()
      ? { website: rawDoc.website.trim() }
      : {}),
    ...(typeof rawDoc.hotline === 'string' && rawDoc.hotline.trim()
      ? { hotline: rawDoc.hotline.trim() }
      : {}),
    ...(typeof rawDoc.fax === 'string' && rawDoc.fax.trim() ? { fax: rawDoc.fax.trim() } : {}),
    ...(typeof rawDoc.logo === 'string' && rawDoc.logo.trim() ? { logo: rawDoc.logo.trim() } : {}),
    ...(typeof rawDoc.favicon === 'string' && rawDoc.favicon.trim()
      ? { favicon: rawDoc.favicon.trim() }
      : {}),
  };
}

export async function loadCompatCompany(conn: Connection): Promise<{
  raw: Record<string, unknown> | null;
  company: CompatCompanyDto | null;
}> {
  if (!conn.db) return { raw: null, company: null };
  const col = conn.db.collection('companies');
  const primary = await col.findOne({ key: 'primary' });
  const doc =
    primary ??
    (await col.findOne({ isDeleted: { $ne: true } }, { sort: { updatedAt: -1 } })) ??
    (await col.findOne({}));
  if (!doc) return { raw: null, company: null };
  const raw = doc as unknown as Record<string, unknown>;
  return { raw, company: serializeCompatCompany(raw) };
}

export async function saveCompatCompany(
  conn: Connection,
  patch: Partial<CompatCompanyDto>
): Promise<CompatCompanyDto | null> {
  if (!conn.db) return null;
  const col = conn.db.collection('companies');
  const existing =
    (await col.findOne({ key: 'primary' })) ??
    (await col.findOne({ isDeleted: { $ne: true } }, { sort: { updatedAt: -1 } })) ??
    (await col.findOne({}));

  const now = new Date();
  if (!existing) {
    const doc = {
      key: 'primary',
      companyName: patch.companyName ?? {},
      brandName: patch.brandName ?? '',
      taxCode: patch.taxCode ?? '',
      email: patch.email ?? '',
      phone: patch.phone ?? '',
      address: patch.address ?? '',
      about: patch.about ?? {},
      createdAt: now,
      updatedAt: now,
    };
    await col.insertOne(doc);
    return serializeCompatCompany(doc);
  }

  const raw = existing as unknown as Record<string, unknown>;
  const isLegacySchema =
    raw.key !== 'primary' ||
    Array.isArray(raw.address) ||
    raw.name !== undefined ||
    raw.shortName !== undefined;

  const setFields: Record<string, unknown> = { updatedAt: now };

  if (patch.companyName !== undefined) {
    setFields.companyName = patch.companyName;
    if (isLegacySchema) setFields.name = patch.companyName;
  }
  if (patch.brandName !== undefined) {
    setFields.brandName = patch.brandName;
    if (isLegacySchema) {
      const existingShort = normalizeLocalizedRecord(raw.shortName);
      setFields.shortName = { ...existingShort, vi: patch.brandName };
    }
  }
  if (patch.taxCode !== undefined) setFields.taxCode = patch.taxCode;
  if (patch.email !== undefined) setFields.email = patch.email;
  if (patch.phone !== undefined) setFields.phone = patch.phone;
  if (patch.about !== undefined) {
    setFields.about = patch.about;
    if (isLegacySchema) setFields.desc = patch.about;
  }
  if (patch.address !== undefined) {
    if (Array.isArray(raw.address)) {
      // Preserve legacy address[] array structure non-destructively
      const nextAddresses = raw.address.map((item) =>
        item && typeof item === 'object' ? { ...(item as Record<string, unknown>) } : item
      );
      const defaultIdx = nextAddresses.findIndex(
        (item) => item && typeof item === 'object' && (item as Record<string, unknown>).isDefault
      );
      const targetIdx = defaultIdx >= 0 ? defaultIdx : 0;
      if (nextAddresses.length === 0) {
        nextAddresses.push({
          address: { vi: patch.address },
          isDefault: true,
          sort: 0,
        });
      } else if (nextAddresses[targetIdx] && typeof nextAddresses[targetIdx] === 'object') {
        const entry = nextAddresses[targetIdx] as Record<string, unknown>;
        const prevAddr = normalizeLocalizedRecord(entry.address);
        entry.address = { ...prevAddr, vi: patch.address };
      } else {
        nextAddresses[targetIdx] = {
          address: { vi: patch.address },
          isDefault: true,
          sort: 0,
        };
      }
      setFields.address = nextAddresses;
    } else {
      setFields.address = patch.address;
    }
  }

  await col.updateOne({ _id: existing._id }, { $set: setFields });
  const updated = await col.findOne({ _id: existing._id });
  return updated ? serializeCompatCompany(updated as unknown as Record<string, unknown>) : null;
}

const LEGACY_CONFIG_KEYS = [
  'site_name',
  'site_short_name',
  'seo_title_template',
  'default_editor',
  'allow_editor_switch',
  'publish_to_website',
  'content_locale',
  'content_locales',
  'default_locale',
  'url_mode',
  'date_settings',
  'finance_settings',
  'localization_settings',
  'timezone',
  'maintenance_mode',
  'enabled_modules',
];

function isPrimaryConfigDoc(doc: Record<string, unknown> | null): boolean {
  if (!doc) return false;
  return (
    doc.key === 'primary' &&
    (doc.defaultEditor !== undefined ||
      doc.localization !== undefined ||
      doc.finance !== undefined ||
      doc.dateTime !== undefined ||
      doc.seoTitleTemplate !== undefined)
  );
}

function asObject(val: unknown): Record<string, unknown> {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function parseUrlStrategy(val: unknown): LocalizationConfig['urlStrategy'] | undefined {
  if (val === 'prefix_except_default' || val === 'prefix_all' || val === 'query') {
    return val;
  }
  if (typeof val === 'string') {
    const lower = val.toLowerCase();
    if (lower.includes('query')) return 'query';
    if (lower.includes('all')) return 'prefix_all';
    if (lower.includes('prefix')) return 'prefix_except_default';
  }
  return undefined;
}

function parseDateFormat(val: unknown): DateTimeConfig['dateFormat'] | undefined {
  if (
    val === 'DD/MM/YYYY' ||
    val === 'YYYY-MM-DD' ||
    val === 'MM/DD/YYYY' ||
    val === 'DD MMM YYYY'
  ) {
    return val;
  }
  return undefined;
}

function parseNumberFormat(val: unknown): DateTimeConfig['numberFormat'] | undefined {
  if (val === 'vi-VN' || val === 'en-US' || val === 'de-DE' || val === 'ja-JP') {
    return val;
  }
  return undefined;
}

function parseCurrencies(raw: unknown): CurrencyRateItem[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const parsed: CurrencyRateItem[] = [];
  for (const item of raw) {
    const obj = asObject(item);
    const code = typeof obj.code === 'string' ? obj.code.trim().toUpperCase() : '';
    if (!code) continue;
    parsed.push({
      code,
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : code,
      symbol: typeof obj.symbol === 'string' && obj.symbol.trim() ? obj.symbol.trim() : code,
      exchangeRate: Number(obj.exchangeRate ?? obj.rate ?? 1) || 1,
      decimalPlaces: Number(obj.decimalPlaces) === 2 ? 2 : 0,
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
    });
  }
  return parsed.length > 0 ? parsed : undefined;
}

export async function loadCompatSystemConfig(conn: Connection): Promise<{
  hasConfig: boolean;
  mode: 'primary' | 'kv' | 'none';
  config: SystemConfigData | null;
}> {
  if (!conn.db) return { hasConfig: false, mode: 'none', config: null };
  const col = conn.db.collection('system_configs');

  const [primaryRaw, totalDocs, kvRows] = await Promise.all([
    col.findOne({ key: 'primary' }),
    col.estimatedDocumentCount(),
    col.find({ key: { $in: LEGACY_CONFIG_KEYS } }).toArray(),
  ]);

  if (primaryRaw && isPrimaryConfigDoc(primaryRaw as unknown as Record<string, unknown>)) {
    const doc = primaryRaw as unknown as SystemConfigDoc;
    return {
      hasConfig: true,
      mode: 'primary',
      config: mergeSystemConfig({
        defaultEditor: doc.defaultEditor,
        allowEditorSwitch: doc.allowEditorSwitch,
        publishToWebsite: doc.publishToWebsite,
        seoTitleTemplate: doc.seoTitleTemplate,
        siteShortName: doc.siteShortName,
        timezone: doc.dateTime?.timezone ?? doc.timezone,
        localization: doc.localization,
        dateTime: doc.dateTime,
        finance: doc.finance,
      }),
    };
  }

  if (totalDocs === 0 && kvRows.length === 0) {
    return { hasConfig: false, mode: 'none', config: null };
  }

  const kv = new Map<string, unknown>();
  for (const row of kvRows) {
    if (typeof row.key === 'string') {
      kv.set(row.key, row.value);
    }
  }

  const locSettings = asObject(kv.get('localization_settings'));
  const dateSettings = asObject(kv.get('date_settings'));
  const finSettings = asObject(kv.get('finance_settings'));

  const contentLocale =
    (typeof kv.get('content_locale') === 'string' && String(kv.get('content_locale')).trim()) ||
    (typeof kv.get('default_locale') === 'string' && String(kv.get('default_locale')).trim()) ||
    (typeof locSettings.defaultSiteLocale === 'string' ? locSettings.defaultSiteLocale : undefined);

  const siteShortName =
    extractLocalizedString(kv.get('site_short_name')) ||
    extractLocalizedString(kv.get('site_name')) ||
    undefined;

  const seoTitleTemplate =
    typeof kv.get('seo_title_template') === 'string' && String(kv.get('seo_title_template')).trim()
      ? String(kv.get('seo_title_template')).trim()
      : siteShortName
        ? `%s | ${siteShortName}`
        : undefined;

  const timezone =
    (typeof dateSettings.timezone === 'string' && dateSettings.timezone.trim()) ||
    (typeof kv.get('timezone') === 'string' && String(kv.get('timezone')).trim()) ||
    undefined;

  const rawEditor = kv.get('default_editor');
  const defaultEditor =
    rawEditor === 'tinymce' || rawEditor === 'tiptap' ? rawEditor : undefined;

  const partial: Partial<SystemConfigData> = {
    ...(defaultEditor ? { defaultEditor } : {}),
    ...(typeof kv.get('allow_editor_switch') === 'boolean'
      ? { allowEditorSwitch: Boolean(kv.get('allow_editor_switch')) }
      : {}),
    ...(typeof kv.get('publish_to_website') === 'boolean'
      ? { publishToWebsite: Boolean(kv.get('publish_to_website')) }
      : {}),
    ...(seoTitleTemplate ? { seoTitleTemplate } : {}),
    ...(siteShortName ? { siteShortName } : {}),
    ...(timezone ? { timezone } : {}),
  };

  const localizationPatch: Partial<LocalizationConfig> = {
    ...(locSettings.defaultAdminLocale === 'vi' || locSettings.defaultAdminLocale === 'en'
      ? { defaultAdminLocale: locSettings.defaultAdminLocale }
      : {}),
    ...(contentLocale ? { defaultSiteLocale: contentLocale, fallbackLocale: contentLocale } : {}),
    ...(typeof locSettings.fallbackLocale === 'string' && locSettings.fallbackLocale.trim()
      ? { fallbackLocale: locSettings.fallbackLocale.trim() }
      : {}),
    ...(typeof locSettings.autoDetectLocale === 'boolean'
      ? { autoDetectLocale: locSettings.autoDetectLocale }
      : {}),
    ...(parseUrlStrategy(locSettings.urlStrategy ?? kv.get('url_mode'))
      ? { urlStrategy: parseUrlStrategy(locSettings.urlStrategy ?? kv.get('url_mode')) }
      : {}),
    ...(typeof locSettings.country === 'string' && locSettings.country.trim()
      ? { country: locSettings.country.trim().toUpperCase() }
      : {}),
    ...(locSettings.measurementUnit === 'metric' || locSettings.measurementUnit === 'imperial'
      ? { measurementUnit: locSettings.measurementUnit }
      : {}),
  };
  if (Object.keys(localizationPatch).length > 0) {
    partial.localization = localizationPatch as LocalizationConfig;
  }

  const dateTimePatch: Partial<DateTimeConfig> = {
    ...(timezone ? { timezone } : {}),
    ...(parseDateFormat(dateSettings.dateFormat ?? dateSettings.format)
      ? { dateFormat: parseDateFormat(dateSettings.dateFormat ?? dateSettings.format) }
      : {}),
    ...(dateSettings.timeFormat === '12h' || dateSettings.timeFormat === '24h'
      ? { timeFormat: dateSettings.timeFormat }
      : {}),
    ...(dateSettings.firstDayOfWeek === 'monday' || dateSettings.firstDayOfWeek === 'sunday'
      ? { firstDayOfWeek: dateSettings.firstDayOfWeek }
      : {}),
    ...(parseNumberFormat(dateSettings.numberFormat)
      ? { numberFormat: parseNumberFormat(dateSettings.numberFormat) }
      : {}),
    ...(typeof dateSettings.relativeTime === 'boolean'
      ? { relativeTime: dateSettings.relativeTime }
      : {}),
  };
  if (Object.keys(dateTimePatch).length > 0) {
    partial.dateTime = dateTimePatch as DateTimeConfig;
  }

  const baseCurrency =
    (typeof finSettings.baseCurrency === 'string' && finSettings.baseCurrency.trim()) ||
    (typeof finSettings.currency === 'string' && finSettings.currency.trim()) ||
    undefined;
  const parsedCurrencies = parseCurrencies(finSettings.currencies);

  const financePatch: Partial<FinanceConfig> = {
    ...(baseCurrency ? { baseCurrency: baseCurrency.toUpperCase() } : {}),
    ...(finSettings.currencyPosition === 'prefix' || finSettings.currencyPosition === 'suffix'
      ? { currencyPosition: finSettings.currencyPosition }
      : {}),
    ...(typeof finSettings.currencySpace === 'boolean'
      ? { currencySpace: finSettings.currencySpace }
      : {}),
    ...(Number(finSettings.decimalPlaces) === 0 || Number(finSettings.decimalPlaces) === 2
      ? { decimalPlaces: (Number(finSettings.decimalPlaces) === 2 ? 2 : 0) as 0 | 2 }
      : {}),
    ...(finSettings.roundingMode === 'round' ||
    finSettings.roundingMode === 'ceil' ||
    finSettings.roundingMode === 'floor'
      ? { roundingMode: finSettings.roundingMode }
      : {}),
    ...(typeof finSettings.taxEnabled === 'boolean'
      ? { taxEnabled: finSettings.taxEnabled }
      : {}),
    ...(typeof finSettings.taxRate === 'number'
      ? { taxRate: finSettings.taxRate }
      : typeof finSettings.vatRate === 'number'
        ? { taxRate: finSettings.vatRate }
        : {}),
    ...(typeof finSettings.taxInclusive === 'boolean'
      ? { taxInclusive: finSettings.taxInclusive }
      : {}),
    ...(typeof finSettings.fiscalYearStartMonth === 'number'
      ? { fiscalYearStartMonth: finSettings.fiscalYearStartMonth }
      : {}),
    ...(typeof finSettings.orderPrefix === 'string' && finSettings.orderPrefix.trim()
      ? { orderPrefix: finSettings.orderPrefix.trim() }
      : {}),
    ...(typeof finSettings.purchasePrefix === 'string' && finSettings.purchasePrefix.trim()
      ? { purchasePrefix: finSettings.purchasePrefix.trim() }
      : {}),
    ...(typeof finSettings.financePrefix === 'string' && finSettings.financePrefix.trim()
      ? { financePrefix: finSettings.financePrefix.trim() }
      : {}),
    ...(parsedCurrencies ? { currencies: parsedCurrencies } : {}),
  };
  if (Object.keys(financePatch).length > 0) {
    partial.finance = financePatch as FinanceConfig;
  }

  return {
    hasConfig: true,
    mode: 'kv',
    config: mergeSystemConfig(partial),
  };
}

export async function saveCompatSystemConfig(
  conn: Connection,
  patch: Partial<SystemConfigData>
): Promise<SystemConfigData | null> {
  if (!conn.db) return null;
  const loaded = await loadCompatSystemConfig(conn);

  if (loaded.mode === 'kv') {
    // Non-destructive write back to legacy key-value rows (never inserts a fake key:'primary' doc)
    const col = conn.db.collection('system_configs');
    const merged = mergeSystemConfig({
      ...(loaded.config ?? {}),
      ...patch,
      localization: {
        ...(loaded.config?.localization ?? mergeSystemConfig().localization),
        ...(patch.localization ?? {}),
      },
      dateTime: {
        ...(loaded.config?.dateTime ?? mergeSystemConfig().dateTime),
        ...(patch.dateTime ?? {}),
      },
      finance: {
        ...(loaded.config?.finance ?? mergeSystemConfig().finance),
        ...(patch.finance ?? {}),
      },
    });

    const now = new Date();
    const kvUpdates: Array<{ key: string; value: unknown; type: string; group: string }> = [
      { key: 'site_short_name', value: merged.siteShortName, type: 'string', group: 'general' },
      { key: 'seo_title_template', value: merged.seoTitleTemplate, type: 'string', group: 'seo' },
      { key: 'default_editor', value: merged.defaultEditor, type: 'string', group: 'content' },
      {
        key: 'allow_editor_switch',
        value: merged.allowEditorSwitch,
        type: 'boolean',
        group: 'content',
      },
      {
        key: 'publish_to_website',
        value: merged.publishToWebsite,
        type: 'boolean',
        group: 'general',
      },
      {
        key: 'content_locale',
        value: merged.localization.defaultSiteLocale,
        type: 'string',
        group: 'localization',
      },
      {
        key: 'url_mode',
        value: merged.localization.urlStrategy,
        type: 'string',
        group: 'localization',
      },
      {
        key: 'localization_settings',
        value: merged.localization,
        type: 'json',
        group: 'localization',
      },
      { key: 'date_settings', value: merged.dateTime, type: 'json', group: 'general' },
      { key: 'finance_settings', value: merged.finance, type: 'json', group: 'finance' },
    ];

    await Promise.all(
      kvUpdates.map((row) =>
        col.updateOne(
          { key: row.key },
          {
            $set: { value: row.value, updatedAt: now },
            $setOnInsert: {
              key: row.key,
              type: row.type,
              group: row.group,
              isPublic: row.key === 'site_short_name' || row.key === 'content_locale',
              createdAt: now,
            },
          },
          { upsert: true }
        )
      )
    );

    return merged;
  }

  const SystemConfig = getSystemConfigModel(conn);
  const doc = await SystemConfig.findOneAndUpdate(
    { key: 'primary' },
    { $set: { key: 'primary', ...patch } },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  if (!doc) return null;
  const typed = doc as unknown as SystemConfigDoc;
  return mergeSystemConfig({
    defaultEditor: typed.defaultEditor,
    allowEditorSwitch: typed.allowEditorSwitch,
    publishToWebsite: typed.publishToWebsite,
    seoTitleTemplate: typed.seoTitleTemplate,
    siteShortName: typed.siteShortName,
    timezone: typed.dateTime?.timezone ?? typed.timezone,
    localization: typed.localization,
    dateTime: typed.dateTime,
    finance: typed.finance,
  });
}

export interface CompatLanguageDto {
  code: string;
  name: string;
  nativeName: string;
  enabled: boolean;
  isDefault: boolean;
}

export async function loadCompatLanguages(
  conn: Connection,
  onlyEnabled = false
): Promise<CompatLanguageDto[]> {
  const Language = getLanguageModel(conn);
  const query = onlyEnabled ? { enabled: true } : {};
  const docs = await Language.find(query).sort({ isDefault: -1, code: 1 }).lean();

  if (docs.length > 0) {
    return docs.map((d) => ({
      code: d.code,
      name: d.name,
      nativeName: d.nativeName,
      enabled: Boolean(d.enabled),
      isDefault: Boolean(d.isDefault),
    }));
  }

  // Fallback to legacy nuxt4-cms system_configs (content_locales + content_locale)
  if (!conn.db) return [];
  const col = conn.db.collection('system_configs');
  const [localesRow, defaultRow] = await Promise.all([
    col.findOne({ key: 'content_locales' }),
    col.findOne({ key: 'content_locale' }),
  ]);

  const rawLocales = localesRow?.value;
  const localeCodes: string[] = [];
  if (Array.isArray(rawLocales)) {
    for (const item of rawLocales) {
      if (typeof item === 'string' && item.trim()) {
        localeCodes.push(item.trim().toLowerCase());
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const code = typeof obj.code === 'string' ? obj.code.trim().toLowerCase() : '';
        if (code) localeCodes.push(code);
      }
    }
  } else if (typeof rawLocales === 'string' && rawLocales.trim()) {
    for (const part of rawLocales.split(',')) {
      const code = part.trim().toLowerCase();
      if (code) localeCodes.push(code);
    }
  }

  const defaultCode =
    typeof defaultRow?.value === 'string' && defaultRow.value.trim()
      ? defaultRow.value.trim().toLowerCase()
      : localeCodes[0] || 'vi';

  const uniqueCodes = Array.from(new Set(localeCodes.length > 0 ? localeCodes : [defaultCode, 'en']));

  return uniqueCodes.map((code) => {
    const meta = KNOWN_LANGUAGE_META[code] ?? {
      name: code.toUpperCase(),
      nativeName: code.toUpperCase(),
    };
    return {
      code,
      name: meta.name,
      nativeName: meta.nativeName,
      enabled: true,
      isDefault: code === defaultCode,
    };
  });
}
