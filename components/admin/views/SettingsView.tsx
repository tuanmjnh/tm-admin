'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Blocks,
  Boxes,
  Building2,
  Check,
  Clock,
  Coins,
  Database,
  Edit3,
  FileJson,
  Globe,
  Languages,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import type { LocalizedText } from '@/lib/i18n/messages';
import {
  COUNTRY_OPTIONS,
  CURRENCY_PRESETS,
  DEFAULT_SYSTEM_CONFIG,
  TIMEZONE_OPTIONS,
  formatDateTimePreview,
  formatMoneyWithConfig,
  formatNumberWithConfig,
  mergeSystemConfig,
  type CurrencyRateItem,
  type DateTimeConfig,
  type FinanceConfig,
  type InventoryMode,
  type InventoryPolicyConfig,
  type LocalizationConfig,
  type SystemConfigData,
} from '@/lib/systemConfig';
import type { WarehouseItem } from '../types';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RowActions } from '@/components/tm-ui/RowActions';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { PageAction } from '@/components/tm-ui/types';
import { ModuleRegistryPanel } from './ModuleRegistryPanel';
import { SystemMaintenancePanel } from './SystemMaintenancePanel';
import { CompanyProfileTabs } from './settings/CompanyProfileTabs';
import type { CompanyAddressItem } from '@/lib/mapsEmbed';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

export interface CompanyFormData {
  companyName: LocalizedText;
  brandName: string;
  taxCode: string;
  email: string;
  phone: string;
  hotline?: string;
  fax?: string;
  website?: string;
  logo?: string;
  favicon?: string;
  coverImage?: string;
  workingHours?: string;
  businessLicense?: string;
  bankInfo?: {
    bankName?: string;
    accountNumber?: string;
    accountHolder?: string;
    branch?: string;
  };
  socialLinks?: {
    facebook?: string;
    zalo?: string;
    youtube?: string;
    tiktok?: string;
    instagram?: string;
    linkedin?: string;
  };
  seoDefaults?: {
    metaTitle?: string;
    metaDescription?: string;
    ogImage?: string;
    googleAnalyticsId?: string;
    facebookPixelId?: string;
    footerNote?: string;
  };
  address: string;
  addresses?: CompanyAddressItem[];
  about: LocalizedText;
}

export type SettingsSubTab =
  | 'company'
  | 'general'
  | 'inventory'
  | 'modules'
  | 'localization'
  | 'datetime'
  | 'finance'
  | 'maintenance';

interface SettingsViewProps {
  companyForm: CompanyFormData;
  setCompanyForm: React.Dispatch<React.SetStateAction<CompanyFormData>>;
  configForm: SystemConfigData;
  setConfigForm: React.Dispatch<React.SetStateAction<SystemConfigData>>;
  warehouses?: WarehouseItem[];
  onSave: (scope: 'company' | 'config') => Promise<void>;
  onOpenLanguagesTab: () => void;
  onModulesChanged?: (enabledMap: Record<string, boolean>, tenantCode: string) => void;
  showToast: (msg: string) => void;
}

function ToggleRow({
  title,
  description,
  checked,
  onToggle,
  borderTop = false,
}: {
  title: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
  borderTop?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-4',
        borderTop && 'border-t border-slate-200/70 pt-3.5 dark:border-white/[0.06]'
      )}
    >
      <div className="min-w-0 pr-2">
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{title}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={cn(
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
          checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-white/15'
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 rounded-full bg-white transition-transform',
            checked ? 'translate-x-6' : 'translate-x-1'
          )}
        />
      </button>
    </div>
  );
}

export function SettingsView({
  companyForm,
  setCompanyForm,
  configForm,
  setConfigForm,
  warehouses = [],
  onSave,
  onOpenLanguagesTab,
  onModulesChanged,
  showToast,
}: SettingsViewProps) {
  const { locale, t, enabledLanguages } = useI18n();
  const { user } = useAuth();
  const isAdminOrRoot = user?.role === 'root' || user?.role === 'admin';

  const [subTab, setSubTab] = useState<SettingsSubTab>('company');
  const [companyLocale, setCompanyLocale] = useState<string>('vi');
  const settingsJsonInputRef = useRef<HTMLInputElement | null>(null);
  const [deleteCurrencyCode, setDeleteCurrencyCode] = useState<string | null>(null);
  const [resetDefaultsConfirmOpen, setResetDefaultsConfirmOpen] = useState<boolean>(false);

  // Currency Slideover state
  const [currencySlideoverOpen, setCurrencySlideoverOpen] = useState(false);
  const [editingCurrencyCode, setEditingCurrencyCode] = useState<string | null>(null);
  const [draftCurCode, setDraftCurCode] = useState('');
  const [draftCurName, setDraftCurName] = useState('');
  const [draftCurSymbol, setDraftCurSymbol] = useState('');
  const [draftCurRate, setDraftCurRate] = useState('1');
  const [draftCurDecimals, setDraftCurDecimals] = useState<0 | 2>(2);

  const subTabs: {
    id: SettingsSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'company', label: t('tabCompany'), icon: Building2 },
    { id: 'general', label: t('tabGeneral'), icon: SlidersHorizontal },
    ...(isAdminOrRoot
      ? [{ id: 'inventory' as const, label: t('tabInventoryPolicy'), icon: Boxes }]
      : []),
    ...(isAdminOrRoot ? [{ id: 'modules' as const, label: t('tabModules'), icon: Blocks }] : []),
    { id: 'localization', label: t('tabLocalization'), icon: Globe },
    { id: 'datetime', label: t('tabDateTime'), icon: Clock },
    { id: 'finance', label: t('tabFinanceCurrency'), icon: Coins },
    ...(isAdminOrRoot ? [{ id: 'maintenance' as const, label: t('tabMaintenance'), icon: Database }] : []),
  ];

  const updateLocalization = (patch: Partial<LocalizationConfig>) => {
    setConfigForm((prev) => ({
      ...prev,
      localization: { ...prev.localization, ...patch },
    }));
  };

  const updateDateTime = (patch: Partial<DateTimeConfig>) => {
    setConfigForm((prev) => ({
      ...prev,
      timezone: patch.timezone ?? prev.timezone,
      dateTime: { ...prev.dateTime, ...patch },
    }));
  };

  const updateFinance = (patch: Partial<FinanceConfig>) => {
    setConfigForm((prev) => ({
      ...prev,
      finance: { ...prev.finance, ...patch },
    }));
  };

  const inventoryPolicy: InventoryPolicyConfig = useMemo(
    () => ({
      ...DEFAULT_SYSTEM_CONFIG.inventory!,
      ...(configForm.inventory ?? {}),
    }),
    [configForm.inventory]
  );

  const updateInventory = (patch: Partial<InventoryPolicyConfig>) => {
    setConfigForm((prev) => ({
      ...prev,
      inventory: {
        ...DEFAULT_SYSTEM_CONFIG.inventory!,
        ...(prev.inventory ?? {}),
        ...patch,
      },
    }));
  };

  const openAddCurrency = () => {
    setEditingCurrencyCode(null);
    setDraftCurCode('');
    setDraftCurName('');
    setDraftCurSymbol('');
    setDraftCurRate('1');
    setDraftCurDecimals(2);
    setCurrencySlideoverOpen(true);
  };

  const openEditCurrency = (item: CurrencyRateItem) => {
    setEditingCurrencyCode(item.code);
    setDraftCurCode(item.code);
    setDraftCurName(item.name);
    setDraftCurSymbol(item.symbol);
    setDraftCurRate(String(item.exchangeRate));
    setDraftCurDecimals(item.decimalPlaces);
    setCurrencySlideoverOpen(true);
  };

  const handleSaveCurrency = () => {
    const code = draftCurCode.trim().toUpperCase();
    const name = draftCurName.trim();
    const symbol = draftCurSymbol.trim();
    const rate = Number(draftCurRate);
    if (!code || !name || !symbol || !Number.isFinite(rate) || rate <= 0) return;

    const currentList = configForm.finance.currencies;
    if (editingCurrencyCode) {
      const updated = currentList.map((c) =>
        c.code === editingCurrencyCode
          ? {
              ...c,
              name,
              symbol,
              exchangeRate: c.code === configForm.finance.baseCurrency ? 1 : rate,
              decimalPlaces: draftCurDecimals,
            }
          : c
      );
      updateFinance({ currencies: updated });
    } else {
      if (currentList.some((c) => c.code === code)) {
        showToast(t('toastCurrencyExists'));
        return;
      }
      updateFinance({
        currencies: [
          ...currentList,
          {
            code,
            name,
            symbol,
            exchangeRate: rate,
            decimalPlaces: draftCurDecimals,
            enabled: true,
          },
        ],
      });
    }
    setCurrencySlideoverOpen(false);
    showToast(t('toastSavedCurrency'));
  };

  const handleQuickAddPreset = (preset: Omit<CurrencyRateItem, 'enabled'>) => {
    if (configForm.finance.currencies.some((c) => c.code === preset.code)) {
      showToast(t('toastCurrencyExists'));
      return;
    }
    updateFinance({
      currencies: [...configForm.finance.currencies, { ...preset, enabled: true }],
    });
    setCurrencySlideoverOpen(false);
    showToast(t('toastSavedCurrency'));
  };

  const handleSetBaseCurrency = (code: string) => {
    const target = configForm.finance.currencies.find((c) => c.code === code);
    if (!target) return;
    const updatedCurrencies = configForm.finance.currencies.map((c) =>
      c.code === code ? { ...c, enabled: true, exchangeRate: 1 } : c
    );
    updateFinance({
      baseCurrency: code,
      decimalPlaces: target.decimalPlaces,
      currencyPosition: code === 'VND' ? 'suffix' : 'prefix',
      currencies: updatedCurrencies,
    });
    showToast(t('toastSavedCurrency'));
  };

  const handleToggleCurrency = (code: string) => {
    if (code === configForm.finance.baseCurrency) return;
    updateFinance({
      currencies: configForm.finance.currencies.map((c) =>
        c.code === code ? { ...c, enabled: !c.enabled } : c
      ),
    });
  };

  const handleDeleteCurrency = (code: string) => {
    if (code === configForm.finance.baseCurrency) return;
    setDeleteCurrencyCode(code);
  };

  const confirmDeleteCurrency = () => {
    if (!deleteCurrencyCode || deleteCurrencyCode === configForm.finance.baseCurrency) return;
    updateFinance({
      currencies: configForm.finance.currencies.filter((c) => c.code !== deleteCurrencyCode),
    });
    setDeleteCurrencyCode(null);
    showToast(t('toastDeletedCurrency'));
  };

  const handleImportSettingsJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result ?? '')) as {
          company?: Partial<CompanyFormData>;
          config?: Partial<SystemConfigData>;
        };
        if (parsed.company && typeof parsed.company === 'object') {
          setCompanyForm((prev) => ({
            ...prev,
            ...parsed.company,
            companyName: parsed.company?.companyName ?? prev.companyName,
            about: parsed.company?.about ?? prev.about,
          }));
        }
        if (parsed.config && typeof parsed.config === 'object') {
          setConfigForm(mergeSystemConfig(parsed.config));
        }
        showToast(t('toastSavedConfig'));
      } catch {
        // Ignore malformed JSON files silently
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'save-settings',
        label: t('save'),
        icon: Check,
        primary: true,
        onSelect: () => {
          void onSave(subTab === 'company' ? 'company' : 'config');
        },
      },
      {
        id: 'manage-languages',
        label: t('navLanguages'),
        icon: Languages,
        tone: 'neutral',
        onSelect: onOpenLanguagesTab,
      },
      {
        id: 'export-settings-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-settings-backup.json', {
            exportedAt: new Date().toISOString(),
            company: companyForm,
            config: configForm,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
      {
        id: 'import-settings-json',
        label: t('settingsImportJson'),
        icon: Upload,
        onSelect: () => settingsJsonInputRef.current?.click(),
      },
      ...(subTab !== 'company'
        ? [
            {
              id: 'reset-defaults',
              label: t('actionResetDefaults'),
              icon: RotateCcw,
              onSelect: () => setResetDefaultsConfirmOpen(true),
            } satisfies PageAction,
          ]
        : []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, subTab, onSave, companyForm, configForm]
  );

  // Live formatting previews
  const sampleDate = useMemo(() => new Date('2026-11-25T14:35:00Z'), []);
  const dtPreview = useMemo(
    () => formatDateTimePreview(sampleDate, configForm, locale),
    [sampleDate, configForm, locale]
  );
  const sampleNumberPreview = useMemo(
    () => formatNumberWithConfig(12450890.75, configForm, 2),
    [configForm]
  );

  // Localization URL preview
  const secondaryLocaleCode = useMemo(() => {
    const other = enabledLanguages.find(
      (l) => l.code !== configForm.localization.defaultSiteLocale
    );
    return other?.code ?? 'en';
  }, [enabledLanguages, configForm.localization.defaultSiteLocale]);

  const previewUrls = useMemo(() => {
    const def = configForm.localization.defaultSiteLocale;
    const sec = secondaryLocaleCode;
    if (configForm.localization.urlStrategy === 'prefix_all') {
      return { defaultUrl: `/${def}/products`, secondaryUrl: `/${sec}/products` };
    }
    if (configForm.localization.urlStrategy === 'query') {
      return { defaultUrl: `/products`, secondaryUrl: `/products?lang=${sec}` };
    }
    return { defaultUrl: `/products`, secondaryUrl: `/${sec}/products` };
  }, [configForm.localization.defaultSiteLocale, configForm.localization.urlStrategy, secondaryLocaleCode]);

  // Finance live checkout preview
  const sampleBaseSubtotal = configForm.finance.baseCurrency === 'VND' ? 1250000 : 125;
  const financePreview = useMemo(() => {
    const rate = configForm.finance.taxEnabled ? configForm.finance.taxRate : 0;
    if (configForm.finance.taxInclusive && rate > 0) {
      const tax = (sampleBaseSubtotal * rate) / (100 + rate);
      return {
        subtotal: sampleBaseSubtotal - tax,
        tax,
        total: sampleBaseSubtotal,
      };
    }
    const tax = (sampleBaseSubtotal * rate) / 100;
    return {
      subtotal: sampleBaseSubtotal,
      tax,
      total: sampleBaseSubtotal + tax,
    };
  }, [
    sampleBaseSubtotal,
    configForm.finance.taxEnabled,
    configForm.finance.taxRate,
    configForm.finance.taxInclusive,
  ]);

  const inputClass =
    'mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100';
  const selectClass =
    'mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100';

  return (
    <Page
      title={t('companyConfigTitle')}
      subtitle={t('companyConfigSubtitle')}
      actions={subTab === 'maintenance' ? [] : pageActions}
    >
      <div className="space-y-4">
        {/* Mobile Tab Switcher (AppSelect) */}
        <div className="md:hidden">
          <AppSelect
            value={subTab}
            aria-label={t('companyConfigTitle')}
            onChange={(e) => setSubTab(e.target.value as SettingsSubTab)}
            className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
          >
            {subTabs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </AppSelect>
        </div>

        {/* Tablet & Desktop Full-Width Balanced Tab Bar */}
        <div
          className={cn(
            'hidden w-full items-center gap-1 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-1 md:flex md:overflow-x-auto xl:grid',
            subTabs.length >= 8
              ? 'xl:grid-cols-8'
              : subTabs.length === 7
                ? 'xl:grid-cols-7'
                : subTabs.length === 6
                  ? 'xl:grid-cols-6'
                  : 'xl:grid-cols-5'
          )}
          role="tablist"
        >
          {subTabs.map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={item.label}
                onClick={() => setSubTab(item.id)}
                className={cn(
                  'inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-normal whitespace-nowrap transition-colors',
                  active
                    ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-100'
                    : 'text-slate-500 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

      {/* 1. COMPANY PROFILE (7 TABS) */}
      {subTab === 'company' && (
        <CompanyProfileTabs
          companyForm={companyForm}
          setCompanyForm={setCompanyForm}
          configForm={configForm}
          companyLocale={companyLocale}
          setCompanyLocale={setCompanyLocale}
          showToast={showToast}
        />
      )}

      {/* 2. GENERAL & EDITOR */}
      {subTab === 'general' && (
        <BentoGrid>
          <BentoCard
            span={7}
            spanSm={6}
            solid
            title={t('configEditorTitle')}
            subtitle={t('configEditorSubtitle')}
          >
            <div className="space-y-4">
              <div>
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('configDefaultEditor')}
                </span>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(
                    [
                      ['tiptap', 'TipTap', t('configTipTapDesc')],
                      ['tinymce', 'TinyMCE', t('configTinyMCEDesc')],
                    ] as const
                  ).map(([eng, label, desc]) => (
                    <button
                      key={eng}
                      type="button"
                      onClick={() => setConfigForm((c) => ({ ...c, defaultEditor: eng }))}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-colors',
                        configForm.defaultEditor === eng
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]'
                      )}
                    >
                      <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {label}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <ToggleRow
                borderTop
                title={t('configAllowSwitchTitle')}
                description={t('configAllowSwitchDesc')}
                checked={configForm.allowEditorSwitch}
                onToggle={() =>
                  setConfigForm((c) => ({ ...c, allowEditorSwitch: !c.allowEditorSwitch }))
                }
              />

              <ToggleRow
                borderTop
                title={t('configPublishSiteTitle')}
                description={t('configPublishSiteDesc')}
                checked={configForm.publishToWebsite}
                onToggle={() =>
                  setConfigForm((c) => ({ ...c, publishToWebsite: !c.publishToWebsite }))
                }
              />
            </div>
          </BentoCard>

          <BentoCard
            span={5}
            spanSm={6}
            blur
            title={t('configSeoTitle')}
            subtitle={t('configSeoSubtitle')}
          >
            <div className="space-y-3.5">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldSeoTemplate')}
                </span>
                <AppInput
                  type="text"
                  value={configForm.seoTitleTemplate}
                  onChange={(e) =>
                    setConfigForm((c) => ({ ...c, seoTitleTemplate: e.target.value }))
                  }
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldSiteShortName')}
                </span>
                <AppInput
                  type="text"
                  value={configForm.siteShortName}
                  onChange={(e) => setConfigForm((c) => ({ ...c, siteShortName: e.target.value }))}
                  className={inputClass}
                />
              </label>
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* 3. LOCALIZATION */}
      {subTab === 'localization' && (
        <BentoGrid>
          <BentoCard
            span={8}
            spanSm={6}
            solid
            title={t('locCardTitle')}
            subtitle={t('locCardSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('locDefaultAdminLang')}
                </span>
                <AppSelect
                  value={configForm.localization.defaultAdminLocale}
                  onChange={(e) =>
                    updateLocalization({ defaultAdminLocale: e.target.value as 'vi' | 'en' })
                  }
                  className={selectClass}
                >
                  <option value="vi">Tiếng Việt (VI)</option>
                  <option value="en">English (EN)</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('locDefaultSiteLang')}
                </span>
                <AppSelect
                  value={configForm.localization.defaultSiteLocale}
                  onChange={(e) => updateLocalization({ defaultSiteLocale: e.target.value })}
                  className={selectClass}
                >
                  {enabledLanguages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.code.toUpperCase()})
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('locFallbackLang')}
                </span>
                <AppSelect
                  value={configForm.localization.fallbackLocale}
                  onChange={(e) => updateLocalization({ fallbackLocale: e.target.value })}
                  className={selectClass}
                >
                  {enabledLanguages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeName} ({lang.code.toUpperCase()})
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('locCountry')}
                </span>
                <AppSelect
                  value={configForm.localization.country}
                  onChange={(e) => updateLocalization({ country: e.target.value })}
                  className={selectClass}
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {locale === 'vi' ? c.labelVi : c.labelEn} ({c.code})
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('locUrlStrategy')}
                </span>
                <AppSelect
                  value={configForm.localization.urlStrategy}
                  onChange={(e) =>
                    updateLocalization({
                      urlStrategy: e.target.value as LocalizationConfig['urlStrategy'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="prefix_except_default">{t('locUrlPrefixExceptDefault')}</option>
                  <option value="prefix_all">{t('locUrlPrefixAll')}</option>
                  <option value="query">{t('locUrlQuery')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('locMeasurement')}
                </span>
                <AppSelect
                  value={configForm.localization.measurementUnit}
                  onChange={(e) =>
                    updateLocalization({
                      measurementUnit: e.target.value as LocalizationConfig['measurementUnit'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="metric">{t('locMetric')}</option>
                  <option value="imperial">{t('locImperial')}</option>
                </AppSelect>
              </label>

              <div className="sm:col-span-2">
                <ToggleRow
                  borderTop
                  title={t('locAutoDetectTitle')}
                  description={t('locAutoDetectDesc')}
                  checked={configForm.localization.autoDetectLocale}
                  onToggle={() =>
                    updateLocalization({
                      autoDetectLocale: !configForm.localization.autoDetectLocale,
                    })
                  }
                />
              </div>
            </div>
          </BentoCard>

          <BentoCard
            span={4}
            spanSm={6}
            blur
            title={t('locPreviewTitle')}
            subtitle={t('locPreviewSubtitle')}
          >
            <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('locPreviewDefaultUrl')}
                </span>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {previewUrls.defaultUrl}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('locPreviewSecondaryUrl')}
                </span>
                <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                  {previewUrls.secondaryUrl}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('locPreviewFallbackChain')}
                </span>
                <span className="font-mono font-medium uppercase text-slate-900 dark:text-slate-100">
                  {secondaryLocaleCode} → {configForm.localization.fallbackLocale}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('kpiLanguages')}</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">
                  {enabledLanguages.map((l) => l.code.toUpperCase()).join(' · ')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenLanguagesTab}
              className="mt-4 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/80 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Languages className="h-3.5 w-3.5" />
              <span>{t('locManageLanguagesBtn')}</span>
            </button>
          </BentoCard>
        </BentoGrid>
      )}

      {/* 4. DATE & TIME */}
      {subTab === 'datetime' && (
        <BentoGrid>
          <BentoCard
            span={8}
            spanSm={6}
            solid
            title={t('dtCardTitle')}
            subtitle={t('dtCardSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('dtTimezone')}
                </span>
                <AppSelect
                  value={configForm.dateTime.timezone}
                  onChange={(e) => updateDateTime({ timezone: e.target.value })}
                  className={selectClass}
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz.value} value={tz.value}>
                      {tz.label}
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('dtDateFormat')}
                </span>
                <AppSelect
                  value={configForm.dateTime.dateFormat}
                  onChange={(e) =>
                    updateDateTime({
                      dateFormat: e.target.value as DateTimeConfig['dateFormat'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="DD/MM/YYYY">DD/MM/YYYY (25/11/2026)</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD (2026-11-25)</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY (11/25/2026)</option>
                  <option value="DD MMM YYYY">DD MMM YYYY (25 Nov 2026)</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('dtTimeFormat')}
                </span>
                <AppSelect
                  value={configForm.dateTime.timeFormat}
                  onChange={(e) =>
                    updateDateTime({
                      timeFormat: e.target.value as DateTimeConfig['timeFormat'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="24h">{t('dtTime24h')}</option>
                  <option value="12h">{t('dtTime12h')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('dtFirstDay')}
                </span>
                <AppSelect
                  value={configForm.dateTime.firstDayOfWeek}
                  onChange={(e) =>
                    updateDateTime({
                      firstDayOfWeek: e.target.value as DateTimeConfig['firstDayOfWeek'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="monday">{t('dtMonday')}</option>
                  <option value="sunday">{t('dtSunday')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('dtNumberFormat')}
                </span>
                <AppSelect
                  value={configForm.dateTime.numberFormat}
                  onChange={(e) =>
                    updateDateTime({
                      numberFormat: e.target.value as DateTimeConfig['numberFormat'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="vi-VN">1.234.567,89 (VN / EU)</option>
                  <option value="en-US">1,234,567.89 (US / UK)</option>
                  <option value="de-DE">1.234.567,89 (DE)</option>
                  <option value="ja-JP">1,234,567.89 (JP)</option>
                </AppSelect>
              </label>

              <div className="sm:col-span-2">
                <ToggleRow
                  borderTop
                  title={t('dtRelativeTimeTitle')}
                  description={t('dtRelativeTimeDesc')}
                  checked={configForm.dateTime.relativeTime}
                  onToggle={() =>
                    updateDateTime({ relativeTime: !configForm.dateTime.relativeTime })
                  }
                />
              </div>
            </div>
          </BentoCard>

          <BentoCard
            span={4}
            spanSm={6}
            blur
            title={t('dtPreviewTitle')}
            subtitle={t('dtPreviewSubtitle')}
          >
            <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('dtPreviewDate')}</span>
                <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {dtPreview.dateText}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('dtPreviewTime')}</span>
                <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {dtPreview.timeText}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('dtPreviewFull')}</span>
                <span className="font-mono font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                  {dtPreview.fullText}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <span className="text-slate-500 dark:text-slate-400">{t('dtPreviewNumber')}</span>
                <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {sampleNumberPreview}
                </span>
              </div>
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* 5. FINANCE & CURRENCY */}
      {subTab === 'finance' && (
        <BentoGrid>
          <BentoCard
            span={7}
            spanSm={6}
            solid
            title={t('finCurrencyCardTitle')}
            subtitle={t('finCurrencyCardSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finBaseCurrency')}
                </span>
                <AppSelect
                  value={configForm.finance.baseCurrency}
                  onChange={(e) => handleSetBaseCurrency(e.target.value)}
                  className={selectClass}
                >
                  {configForm.finance.currencies.map((cur) => (
                    <option key={cur.code} value={cur.code}>
                      {cur.code} — {cur.name} ({cur.symbol})
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finSymbolPosition')}
                </span>
                <AppSelect
                  value={configForm.finance.currencyPosition}
                  onChange={(e) =>
                    updateFinance({
                      currencyPosition: e.target.value as FinanceConfig['currencyPosition'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="suffix">{t('finPosSuffix')}</option>
                  <option value="prefix">{t('finPosPrefix')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finDecimalPlaces')}
                </span>
                <AppSelect
                  value={configForm.finance.decimalPlaces}
                  onChange={(e) =>
                    updateFinance({ decimalPlaces: Number(e.target.value) === 2 ? 2 : 0 })
                  }
                  className={selectClass}
                >
                  <option value={0}>{t('finDecimals0')}</option>
                  <option value={2}>{t('finDecimals2')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finRoundingMode')}
                </span>
                <AppSelect
                  value={configForm.finance.roundingMode}
                  onChange={(e) =>
                    updateFinance({
                      roundingMode: e.target.value as FinanceConfig['roundingMode'],
                    })
                  }
                  className={selectClass}
                >
                  <option value="round">{t('finRoundStandard')}</option>
                  <option value="ceil">{t('finRoundCeil')}</option>
                  <option value="floor">{t('finRoundFloor')}</option>
                </AppSelect>
              </label>

              <div className="sm:col-span-2">
                <ToggleRow
                  borderTop
                  title={t('finCurrencySpaceTitle')}
                  description={t('finCurrencySpaceDesc')}
                  checked={configForm.finance.currencySpace}
                  onToggle={() =>
                    updateFinance({ currencySpace: !configForm.finance.currencySpace })
                  }
                />
              </div>
            </div>
          </BentoCard>

          <BentoCard
            span={5}
            spanSm={6}
            blur
            title={t('finPreviewTitle')}
            subtitle={t('finPreviewSubtitle')}
          >
            <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('finPreviewSubtotal')}
                </span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {formatMoneyWithConfig(financePreview.subtotal, configForm)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('finPreviewTax')} (
                  {configForm.finance.taxEnabled ? `${configForm.finance.taxRate}%` : '0%'})
                </span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {formatMoneyWithConfig(financePreview.tax, configForm)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="font-medium text-slate-900 dark:text-white">
                  {t('finPreviewGrandTotal')}
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {formatMoneyWithConfig(financePreview.total, configForm)}
                </span>
              </div>
            </div>

            {configForm.finance.currencies.filter(
              (c) => c.enabled && c.code !== configForm.finance.baseCurrency
            ).length > 0 && (
              <div className="mt-3 border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t('finPreviewConverted')}
                </p>
                <div className="mt-1.5 space-y-1.5">
                  {configForm.finance.currencies
                    .filter((c) => c.enabled && c.code !== configForm.finance.baseCurrency)
                    .map((cur) => {
                      const converted = financePreview.total / cur.exchangeRate;
                      return (
                        <div
                          key={cur.code}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {cur.code}
                          </span>
                          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                            {formatMoneyWithConfig(converted, configForm, cur.code)}
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </BentoCard>

          <BentoCard
            span={12}
            spanSm={6}
            solid
            title={t('finTaxCardTitle')}
            subtitle={t('finTaxCardSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="sm:col-span-2 lg:col-span-4">
                <ToggleRow
                  title={t('finTaxEnabledTitle')}
                  description={t('finTaxEnabledDesc')}
                  checked={configForm.finance.taxEnabled}
                  onToggle={() => updateFinance({ taxEnabled: !configForm.finance.taxEnabled })}
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-4">
                <ToggleRow
                  borderTop
                  title={t('finTaxInclusiveTitle')}
                  description={t('finTaxInclusiveDesc')}
                  checked={configForm.finance.taxInclusive}
                  onToggle={() =>
                    updateFinance({ taxInclusive: !configForm.finance.taxInclusive })
                  }
                />
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finTaxRate')}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  disabled={!configForm.finance.taxEnabled}
                  value={configForm.finance.taxRate}
                  onChange={(e) =>
                    updateFinance({
                      taxRate: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                    })
                  }
                  className={cn(inputClass, 'font-mono tabular-nums disabled:opacity-50')}
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finFiscalStart')}
                </span>
                <AppSelect
                  value={configForm.finance.fiscalYearStartMonth}
                  onChange={(e) =>
                    updateFinance({ fiscalYearStartMonth: Number(e.target.value) || 1 })
                  }
                  className={selectClass}
                >
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                    <option key={m} value={m}>
                      {t('settingsMonthPrefix').replace('{m}', String(m))}
                    </option>
                  ))}
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finOrderPrefix')}
                </span>
                <AppInput
                  type="text"
                  maxLength={12}
                  value={configForm.finance.orderPrefix}
                  onChange={(e) => updateFinance({ orderPrefix: e.target.value })}
                  className={cn(inputClass, 'font-mono uppercase')}
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('finPurchasePrefix')}
                  </span>
                  <AppInput
                    type="text"
                    maxLength={12}
                    value={configForm.finance.purchasePrefix}
                    onChange={(e) => updateFinance({ purchasePrefix: e.target.value })}
                    className={cn(inputClass, 'font-mono uppercase')}
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('finFinancePrefix')}
                  </span>
                  <AppInput
                    type="text"
                    maxLength={12}
                    value={configForm.finance.financePrefix}
                    onChange={(e) => updateFinance({ financePrefix: e.target.value })}
                    className={cn(inputClass, 'font-mono uppercase')}
                  />
                </label>
              </div>
            </div>
          </BentoCard>

          <BentoCard
            span={12}
            spanSm={6}
            solid
            flush
            title={t('finRatesCardTitle')}
            subtitle={t('finRatesCardSubtitle')}
            action={
              <button
                type="button"
                onClick={openAddCurrency}
                className="btn-glass-primary h-8 gap-1.5 px-3"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('finAddCurrency')}</span>
              </button>
            }
          >
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {configForm.finance.currencies.map((cur) => {
                const isBase = cur.code === configForm.finance.baseCurrency;
                const rowActions: PageAction[] = [
                  {
                    id: 'edit',
                    label: t('actionEdit'),
                    icon: Edit3,
                    onSelect: () => openEditCurrency(cur),
                  },
                  ...(!isBase
                    ? [
                        {
                          id: 'set-base',
                          label: t('finSetBase'),
                          icon: Star,
                          onSelect: () => handleSetBaseCurrency(cur.code),
                        } satisfies PageAction,
                        {
                          id: 'toggle',
                          label: cur.enabled ? t('settingsToggleDisable') : t('settingsToggleEnable'),
                          icon: Check,
                          onSelect: () => handleToggleCurrency(cur.code),
                        } satisfies PageAction,
                        {
                          id: 'delete',
                          label: t('actionDelete'),
                          icon: Trash2,
                          tone: 'danger',
                          onSelect: () => handleDeleteCurrency(cur.code),
                        } satisfies PageAction,
                      ]
                    : []),
                ];

                return (
                  <div
                    key={cur.code}
                    className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 text-xs transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02] sm:flex-nowrap sm:gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {cur.code}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300">{cur.name}</span>
                        <span className="font-mono text-slate-400">({cur.symbol})</span>
                        {isBase && (
                          <StatusBadge label={t('finBaseBadge')} tone="accent" />
                        )}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        1 {cur.code} ={' '}
                        {formatNumberWithConfig(
                          cur.exchangeRate,
                          configForm,
                          cur.exchangeRate % 1 === 0 ? 0 : 2
                        )}{' '}
                        {configForm.finance.baseCurrency} · {t('finColDecimals')}:{' '}
                        {cur.decimalPlaces}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <StatusBadge
                        label={cur.enabled ? t('langStateActive') : t('langStateDisabled')}
                        tone={cur.enabled ? 'success' : 'neutral'}
                        dot
                      />
                      <RowActions
                        actions={rowActions}
                        label={t('settingsActionsLabel')}
                        sheetTitle={`${cur.code} — ${cur.name}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* ADD / EDIT CURRENCY SLIDEOVER */}
      <ResponsiveSlideover
        open={currencySlideoverOpen}
        onClose={() => setCurrencySlideoverOpen(false)}
        title={editingCurrencyCode ? t('finEditCurrency') : t('finAddCurrency')}
        description={t('finRatesCardSubtitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCurrencySlideoverOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftCurCode.trim() || !draftCurName.trim() || !draftCurSymbol.trim()}
              onClick={handleSaveCurrency}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-5">
          {!editingCurrencyCode && (
            <div>
              <p className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('finQuickPresets')}
              </p>
              <div className="grid grid-cols-1 gap-2">
                {CURRENCY_PRESETS.map((preset) => {
                  const exists = configForm.finance.currencies.some(
                    (c) => c.code === preset.code
                  );
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      disabled={exists}
                      onClick={() => handleQuickAddPreset(preset)}
                      className="flex min-h-[44px] items-center justify-between rounded-md border border-slate-200/90 px-3.5 py-2 text-left text-xs transition-colors hover:bg-slate-50 disabled:opacity-45 dark:border-white/10 dark:hover:bg-white/[0.04]"
                    >
                      <div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {preset.code}
                        </span>
                        <span className="ml-2 text-slate-500 dark:text-slate-400">
                          {preset.name} ({preset.symbol})
                        </span>
                      </div>
                      <span className="font-mono text-indigo-600 dark:text-indigo-400">
                        {exists ? '✓' : '+'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div
            className={cn(
              'space-y-3.5',
              !editingCurrencyCode && 'border-t border-slate-200/80 pt-4 dark:border-white/10'
            )}
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finCurrencyCode')}
                </span>
                <AppInput
                  type="text"
                  maxLength={6}
                  disabled={Boolean(editingCurrencyCode)}
                  value={draftCurCode}
                  onChange={(e) => setDraftCurCode(e.target.value.toUpperCase())}
                  placeholder="USD, KRW..."
                  className={cn(inputClass, 'font-mono uppercase disabled:opacity-50')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finCurrencySymbol')}
                </span>
                <AppInput
                  type="text"
                  maxLength={8}
                  value={draftCurSymbol}
                  onChange={(e) => setDraftCurSymbol(e.target.value)}
                  placeholder="$, ₩, ฿..."
                  className={cn(inputClass, 'font-mono')}
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('finCurrencyName')}
              </span>
              <AppInput
                type="text"
                value={draftCurName}
                onChange={(e) => setDraftCurName(e.target.value)}
                placeholder="US Dollar, South Korean Won..."
                className={inputClass}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finExchangeRate')} ({configForm.finance.baseCurrency})
                </span>
                <AppInput
                  type="number"
                  min={0.0001}
                  step="any"
                  disabled={editingCurrencyCode === configForm.finance.baseCurrency}
                  value={draftCurRate}
                  onChange={(e) => setDraftCurRate(e.target.value)}
                  className={cn(inputClass, 'font-mono tabular-nums disabled:opacity-50')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('finDecimalPlaces')}
                </span>
                <AppSelect
                  value={draftCurDecimals}
                  onChange={(e) => setDraftCurDecimals(Number(e.target.value) === 2 ? 2 : 0)}
                  className={selectClass}
                >
                  <option value={0}>0</option>
                  <option value={2}>2</option>
                </AppSelect>
              </label>
            </div>
          </div>
        </div>
      </ResponsiveSlideover>

      {subTab === 'inventory' && isAdminOrRoot && (
        <BentoGrid>
          <BentoCard
            span={7}
            spanSm={6}
            solid
            title={t('invPolicyCardTitle')}
            subtitle={t('invPolicyCardSubtitle')}
          >
            <div className="space-y-2.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('invPolicyModeLabel')}
              </span>
              <div className="grid grid-cols-1 gap-2.5">
                {(
                  [
                    ['off', t('invModeOffTitle'), t('invModeOffDesc')],
                    ['simple', t('invModeSimpleTitle'), t('invModeSimpleDesc')],
                    ['full', t('invModeFullTitle'), t('invModeFullDesc')],
                  ] as const
                ).map(([modeValue, title, desc]) => {
                  const active = inventoryPolicy.mode === modeValue;
                  return (
                    <button
                      key={modeValue}
                      type="button"
                      onClick={() => updateInventory({ mode: modeValue as InventoryMode })}
                      className={cn(
                        'flex items-start justify-between gap-3 rounded-md border p-3.5 text-left transition-colors',
                        active
                          ? 'border-indigo-500 bg-indigo-500/10'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]'
                      )}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-900 dark:text-white">
                          {title}
                        </p>
                        <p className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                          {desc}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                          active
                            ? 'border-indigo-500 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-white/15'
                        )}
                      >
                        {active && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </BentoCard>

          <BentoCard
            span={5}
            spanSm={6}
            blur
            title={t('invPolicyRulesTitle')}
            subtitle={t('invPolicyRulesSubtitle')}
          >
            {inventoryPolicy.mode === 'off' ? (
              <div className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/40 p-4 text-xs text-slate-600 dark:text-slate-300">
                {t('invPolicyOffNotice')}
              </div>
            ) : (
              <div className="space-y-4">
                <ToggleRow
                  title={t('invPolicyAllowNegativeTitle')}
                  description={t('invPolicyAllowNegativeDesc')}
                  checked={inventoryPolicy.allowNegativeStock}
                  onToggle={() =>
                    updateInventory({
                      allowNegativeStock: !inventoryPolicy.allowNegativeStock,
                    })
                  }
                />
                <ToggleRow
                  borderTop
                  title={t('invPolicyAutoOutTitle')}
                  description={t('invPolicyAutoOutDesc')}
                  checked={inventoryPolicy.autoOutOfStockStatus}
                  onToggle={() =>
                    updateInventory({
                      autoOutOfStockStatus: !inventoryPolicy.autoOutOfStockStatus,
                    })
                  }
                />
                <ToggleRow
                  borderTop
                  title={t('invPolicyVoucherOnlyTitle')}
                  description={t('invPolicyVoucherOnlyDesc')}
                  checked={inventoryPolicy.requireVoucherForStockAdjustment}
                  onToggle={() =>
                    updateInventory({
                      requireVoucherForStockAdjustment:
                        !inventoryPolicy.requireVoucherForStockAdjustment,
                    })
                  }
                />

                <div className="border-t border-slate-200/70 pt-3.5 dark:border-white/[0.06]">
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('invPolicyDefaultLowStockLabel')}
                    </span>
                    <AppInput
                      type="number"
                      min={0}
                      max={100000}
                      showCount={false}
                      value={inventoryPolicy.defaultLowStockThreshold}
                      onChange={(e) =>
                        updateInventory({
                          defaultLowStockThreshold: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className={cn(inputClass, 'font-mono tabular-nums')}
                    />
                    <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      {t('invPolicyDefaultLowStockHint')}
                    </span>
                  </label>
                </div>

                {inventoryPolicy.mode === 'full' && warehouses.length > 0 && (
                  <div className="border-t border-slate-200/70 pt-3.5 dark:border-white/[0.06]">
                    <label className="block">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        {t('invPolicyDefaultWhLabel')}
                      </span>
                      <AppSelect
                        value={inventoryPolicy.defaultWarehouseId}
                        onValueChange={(v) => updateInventory({ defaultWarehouseId: v })}
                        className={selectClass}
                      >
                        <option value="">{t('invPolicyDefaultWhAuto')}</option>
                        {warehouses.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.code} · {w.name}
                          </option>
                        ))}
                      </AppSelect>
                      <span className="mt-1 block text-[11px] text-slate-500 dark:text-slate-400">
                        {t('invPolicyDefaultWhHint')}
                      </span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </BentoCard>
        </BentoGrid>
      )}

      {subTab === 'modules' && isAdminOrRoot && (
        <ModuleRegistryPanel
          showToast={showToast}
          onModulesChanged={onModulesChanged}
        />
      )}
      {subTab === 'maintenance' && isAdminOrRoot && <SystemMaintenancePanel showToast={showToast} />}

      <ConfirmModal
        open={Boolean(deleteCurrencyCode)}
        onClose={() => setDeleteCurrencyCode(null)}
        onConfirm={confirmDeleteCurrency}
        variant="danger"
        icon={Trash2}
        title={t('settingsDeleteCurrencyTitle')}
        message={
          deleteCurrencyCode
            ? t('settingsDeleteCurrencyMsg').replace('{code}', deleteCurrencyCode)
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
      />

      <ConfirmModal
        open={resetDefaultsConfirmOpen}
        onClose={() => setResetDefaultsConfirmOpen(false)}
        onConfirm={() => {
          setConfigForm(DEFAULT_SYSTEM_CONFIG);
          showToast(t('toastResetDefaults'));
        }}
        variant="warning"
        icon={RotateCcw}
        title={t('actionResetDefaults')}
        message={t('settingsResetDefaultsMsg')}
        confirmLabel={t('actionResetDefaults')}
      />

      <AppInput
        ref={settingsJsonInputRef}
        type="file"
        accept=".json,application/json"
        onChange={handleImportSettingsJson}
        className="sr-only"
      />
      </div>
    </Page>
  );
}
