'use client';

import React, { useState } from 'react';
import {
  Building2,
  Globe,
  Image as ImageIcon,
  Landmark,
  MapPin,
  Phone,
  Search,
  Share2,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import type { SystemConfigData } from '@/lib/systemConfig';
import { CompanyLocationsCard } from '../CompanyLocationsCard';
import type { CompanyFormData } from '../SettingsView';

export type CompanyInnerTab =
  | 'identity'
  | 'contact'
  | 'locations'
  | 'media'
  | 'social'
  | 'banking'
  | 'seo';

interface CompanyProfileTabsProps {
  companyForm: CompanyFormData;
  setCompanyForm: React.Dispatch<React.SetStateAction<CompanyFormData>>;
  configForm: SystemConfigData;
  companyLocale: string;
  setCompanyLocale: (loc: string) => void;
  showToast: (msg: string) => void;
}

const INPUT_CLASS =
  'mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100';

export function CompanyProfileTabs({
  companyForm,
  setCompanyForm,
  configForm,
  companyLocale,
  setCompanyLocale,
  showToast,
}: CompanyProfileTabsProps) {
  const { t, enabledLanguages } = useI18n();
  const [innerTab, setInnerTab] = useState<CompanyInnerTab>('identity');
  const [mediaTarget, setMediaTarget] = useState<'logo' | 'favicon' | 'coverImage' | 'ogImage' | null>(null);

  const tabs: Array<{
    id: CompanyInnerTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'identity', label: t('companyTabIdentity'), icon: Building2 },
    { id: 'contact', label: t('companyTabContact'), icon: Phone },
    { id: 'locations', label: t('companyTabLocations'), icon: MapPin },
    { id: 'media', label: t('companyTabMedia'), icon: ImageIcon },
    { id: 'social', label: t('companyTabSocial'), icon: Share2 },
    { id: 'banking', label: t('companyTabBanking'), icon: Landmark },
    { id: 'seo', label: t('companyTabSeo'), icon: Search },
  ];

  const updateBank = (patch: Partial<NonNullable<CompanyFormData['bankInfo']>>) => {
    setCompanyForm((prev) => ({
      ...prev,
      bankInfo: { ...(prev.bankInfo ?? {}), ...patch },
    }));
  };

  const updateSocial = (patch: Partial<NonNullable<CompanyFormData['socialLinks']>>) => {
    setCompanyForm((prev) => ({
      ...prev,
      socialLinks: { ...(prev.socialLinks ?? {}), ...patch },
    }));
  };

  const updateSeoDefaults = (patch: Partial<NonNullable<CompanyFormData['seoDefaults']>>) => {
    setCompanyForm((prev) => ({
      ...prev,
      seoDefaults: { ...(prev.seoDefaults ?? {}), ...patch },
    }));
  };

  const localeSwitcher = (
    <div className="inline-flex items-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
      {enabledLanguages.map((lang) => (
        <button
          key={lang.code}
          type="button"
          onClick={() => setCompanyLocale(lang.code)}
          className={cn(
            'h-6 rounded-[5px] px-2 font-mono text-[11px] uppercase transition-colors',
            companyLocale === lang.code
              ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
              : 'text-slate-500 dark:text-slate-400'
          )}
        >
          {lang.code}
        </button>
      ))}
    </div>
  );

  const mediaSlots: Array<{
    key: 'logo' | 'favicon' | 'coverImage';
    title: string;
    hint: string;
    value: string;
    aspectClass: string;
  }> = [
    {
      key: 'logo',
      title: t('companyMediaLogo'),
      hint: t('companyMediaLogoHint'),
      value: companyForm.logo ?? '',
      aspectClass: 'aspect-[3/1]',
    },
    {
      key: 'favicon',
      title: t('companyMediaFavicon'),
      hint: t('companyMediaFaviconHint'),
      value: companyForm.favicon ?? '',
      aspectClass: 'aspect-square max-w-[120px]',
    },
    {
      key: 'coverImage',
      title: t('companyMediaCover'),
      hint: t('companyMediaCoverHint'),
      value: companyForm.coverImage ?? '',
      aspectClass: 'aspect-[16/9]',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Mobile Inner Tab Switcher */}
      <div className="md:hidden">
        <AppSelect
          value={innerTab}
          aria-label={t('companyCardTitle')}
          onChange={(e) => setInnerTab(e.target.value as CompanyInnerTab)}
          className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs text-slate-900 dark:text-slate-100"
        >
          {tabs.map((tab) => (
            <option key={tab.id} value={tab.id}>
              {tab.label}
            </option>
          ))}
        </AppSelect>
      </div>

      {/* Tablet & Desktop Balanced 7-Tab Navigation Bar */}
      <div
        className="hidden w-full items-center gap-1 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-1 md:flex md:overflow-x-auto xl:grid xl:grid-cols-7"
        role="tablist"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = innerTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.label}
              onClick={() => setInnerTab(tab.id)}
              className={cn(
                'inline-flex h-8 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-normal whitespace-nowrap transition-colors',
                active
                  ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-100'
                  : 'text-slate-500 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: GENERAL & IDENTITY */}
      {innerTab === 'identity' && (
        <BentoGrid>
          <BentoCard
            span={8}
            spanSm={6}
            solid
            title={t('companyCardTitle')}
            subtitle={t('companyCardSubtitle')}
            action={localeSwitcher}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldCompanyName')} ({companyLocale.toUpperCase()})
                </span>
                <AppInput
                  type="text"
                  value={companyForm.companyName[companyLocale] ?? ''}
                  onChange={(e) =>
                    setCompanyForm((f) => ({
                      ...f,
                      companyName: { ...f.companyName, [companyLocale]: e.target.value },
                    }))
                  }
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldBrandName')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.brandName}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, brandName: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldAbout')} ({companyLocale.toUpperCase()})
                </span>
                <AppTextarea
                  rows={4}
                  value={companyForm.about[companyLocale] ?? ''}
                  onChange={(e) =>
                    setCompanyForm((f) => ({
                      ...f,
                      about: { ...f.about, [companyLocale]: e.target.value },
                    }))
                  }
                  className="mt-1.5 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
                />
              </label>
            </div>
          </BentoCard>

          <BentoCard
            span={4}
            spanSm={6}
            blur
            title={t('brandChannelsTitle')}
            subtitle={t('brandChannelsSubtitle')}
          >
            <div className="divide-y divide-[var(--tm-hairline)] text-xs">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600 dark:text-slate-300">
                  {t('brandChannelWebsite')}
                </span>
                <span
                  className={cn(
                    'font-medium',
                    configForm.publishToWebsite
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  )}
                >
                  {configForm.publishToWebsite ? t('brandStatusSynced') : t('brandStatusPaused')}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600 dark:text-slate-300">{t('brandChannelPos')}</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  {t('brandStatusSynced')}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600 dark:text-slate-300">{t('brandChannelEmail')}</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  {t('brandStatusSynced')}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600 dark:text-slate-300">{t('companyTabLocations')}</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {(companyForm.addresses ?? []).length}
                </span>
              </div>
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* TAB 2: CONTACT & HOTLINE */}
      {innerTab === 'contact' && (
        <BentoGrid>
          <BentoCard
            span={12}
            spanSm={6}
            solid
            title={t('companyTabContact')}
            subtitle={t('companyContactSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldEmail')}
                </span>
                <AppInput
                  type="email"
                  value={companyForm.email}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, email: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldPhone')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.phone}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, phone: e.target.value }))}
                  className={cn(INPUT_CLASS, 'font-mono')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyFieldHotline')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.hotline ?? ''}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, hotline: e.target.value }))}
                  placeholder="1900 1234"
                  className={cn(INPUT_CLASS, 'font-mono')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyFieldFax')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.fax ?? ''}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, fax: e.target.value }))}
                  className={cn(INPUT_CLASS, 'font-mono')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyFieldWebsite')}
                </span>
                <AppInput
                  type="url"
                  value={companyForm.website ?? ''}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, website: e.target.value }))}
                  placeholder="https://company.vn"
                  className={cn(INPUT_CLASS, 'font-mono text-xs')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyFieldWorkingHours')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.workingHours ?? ''}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, workingHours: e.target.value }))}
                  placeholder="08:00 - 17:30 (T2 - T7)"
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block sm:col-span-2 lg:col-span-3">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldAddress')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.address}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, address: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* TAB 3: BRANCHES & GOOGLE MAPS */}
      {innerTab === 'locations' && (
        <BentoGrid>
          <CompanyLocationsCard
            addresses={companyForm.addresses ?? []}
            companyLocale={companyLocale}
            onChange={(nextAddresses, primaryAddressFallback) =>
              setCompanyForm((f) => ({
                ...f,
                addresses: nextAddresses,
                address: primaryAddressFallback || f.address,
              }))
            }
            showToast={showToast}
          />
        </BentoGrid>
      )}

      {/* TAB 4: BRAND MEDIA */}
      {innerTab === 'media' && (
        <BentoGrid>
          {mediaSlots.map((slot) => (
            <BentoCard
              key={slot.key}
              span={4}
              spanSm={6}
              solid
              title={slot.title}
              subtitle={slot.hint}
              action={
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMediaTarget(slot.key)}
                    className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>{t('prodPickMediaBtn')}</span>
                  </Button>
                  {slot.value && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setCompanyForm((f) => ({ ...f, [slot.key]: '' }))}
                      className="h-7 w-7 rounded-md p-0 text-rose-500"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              }
            >
              <div className="space-y-3">
                <div
                  className={cn(
                    'relative mx-auto w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]',
                    slot.aspectClass
                  )}
                >
                  {slot.value ? (
                    <SmartImage
                      src={slot.value}
                      alt={slot.title}
                      preset="preview"
                      fit="contain"
                      zoomable
                      containerClassName="h-full w-full p-2"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMediaTarget(slot.key)}
                      className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <ImageIcon className="h-5 w-5 opacity-70" />
                      <span className="text-[11px]">{t('mediaFieldEmptyThumb')}</span>
                    </button>
                  )}
                </div>
                <AppInput
                  type="text"
                  showCount={false}
                  value={slot.value}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, [slot.key]: e.target.value }))}
                  placeholder="https://... /api/media/file/..."
                  className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 font-mono text-xs"
                />
              </div>
            </BentoCard>
          ))}
        </BentoGrid>
      )}

      {/* TAB 5: SOCIAL & CHANNELS */}
      {innerTab === 'social' && (
        <BentoGrid>
          <BentoCard
            span={12}
            spanSm={6}
            solid
            title={t('companyTabSocial')}
            subtitle={t('companySocialSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  ['facebook', 'Facebook', 'https://facebook.com/...'],
                  ['zalo', 'Zalo OA', 'https://zalo.me/...'],
                  ['youtube', 'YouTube', 'https://youtube.com/@...'],
                  ['tiktok', 'TikTok', 'https://tiktok.com/@...'],
                  ['instagram', 'Instagram', 'https://instagram.com/...'],
                  ['linkedin', 'LinkedIn', 'https://linkedin.com/company/...'],
                ] as const
              ).map(([key, label, placeholder]) => (
                <label key={key} className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {label}
                  </span>
                  <AppInput
                    type="url"
                    value={companyForm.socialLinks?.[key] ?? ''}
                    onChange={(e) => updateSocial({ [key]: e.target.value })}
                    placeholder={placeholder}
                    className={cn(INPUT_CLASS, 'font-mono text-xs')}
                  />
                </label>
              ))}
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* TAB 6: LEGAL, TAX & BANKING */}
      {innerTab === 'banking' && (
        <BentoGrid>
          <BentoCard
            span={7}
            spanSm={6}
            solid
            title={t('companyTabBanking')}
            subtitle={t('companyBankingSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldTaxCode')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.taxCode}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, taxCode: e.target.value }))}
                  className={cn(INPUT_CLASS, 'font-mono')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyFieldBusinessLicense')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.businessLicense ?? ''}
                  onChange={(e) => setCompanyForm((f) => ({ ...f, businessLicense: e.target.value }))}
                  className={cn(INPUT_CLASS, 'font-mono')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyBankName')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.bankInfo?.bankName ?? ''}
                  onChange={(e) => updateBank({ bankName: e.target.value })}
                  placeholder="Vietcombank / Techcombank / BIDV"
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyBankAccount')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.bankInfo?.accountNumber ?? ''}
                  onChange={(e) => updateBank({ accountNumber: e.target.value })}
                  className={cn(INPUT_CLASS, 'font-mono')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyBankHolder')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.bankInfo?.accountHolder ?? ''}
                  onChange={(e) => updateBank({ accountHolder: e.target.value })}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companyBankBranch')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.bankInfo?.branch ?? ''}
                  onChange={(e) => updateBank({ branch: e.target.value })}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </BentoCard>

          <BentoCard
            span={5}
            spanSm={6}
            blur
            title={t('companyBankPreviewTitle')}
            subtitle={t('companyBankPreviewDesc')}
          >
            <div className="space-y-2.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{t('companyBankName')}</span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {companyForm.bankInfo?.bankName || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{t('companyBankAccount')}</span>
                <span className="font-mono font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                  {companyForm.bankInfo?.accountNumber || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">{t('companyBankHolder')}</span>
                <span className="font-medium uppercase text-slate-900 dark:text-slate-100">
                  {companyForm.bankInfo?.accountHolder || companyForm.brandName || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2">
                <span className="text-slate-500">{t('fieldTaxCode')}</span>
                <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                  {companyForm.taxCode || '—'}
                </span>
              </div>
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      {/* TAB 7: SEO & ANALYTICS DEFAULTS */}
      {innerTab === 'seo' && (
        <BentoGrid>
          <BentoCard
            span={8}
            spanSm={6}
            solid
            title={t('companyTabSeo')}
            subtitle={t('companySeoSubtitle')}
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('seoFieldTitle')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.seoDefaults?.metaTitle ?? ''}
                  onChange={(e) => updateSeoDefaults({ metaTitle: e.target.value })}
                  placeholder={companyForm.brandName}
                  className={INPUT_CLASS}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('seoFieldDescription')}
                </span>
                <AppTextarea
                  rows={2}
                  value={companyForm.seoDefaults?.metaDescription ?? ''}
                  onChange={(e) => updateSeoDefaults({ metaDescription: e.target.value })}
                  className="mt-1.5 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Google Analytics (GA4)
                </span>
                <AppInput
                  type="text"
                  value={companyForm.seoDefaults?.googleAnalyticsId ?? ''}
                  onChange={(e) => updateSeoDefaults({ googleAnalyticsId: e.target.value })}
                  placeholder="G-XXXXXXXXXX"
                  className={cn(INPUT_CLASS, 'font-mono text-xs')}
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Meta / Facebook Pixel
                </span>
                <AppInput
                  type="text"
                  value={companyForm.seoDefaults?.facebookPixelId ?? ''}
                  onChange={(e) => updateSeoDefaults({ facebookPixelId: e.target.value })}
                  placeholder="123456789012345"
                  className={cn(INPUT_CLASS, 'font-mono text-xs')}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('companySeoFooterNote')}
                </span>
                <AppInput
                  type="text"
                  value={companyForm.seoDefaults?.footerNote ?? ''}
                  onChange={(e) => updateSeoDefaults({ footerNote: e.target.value })}
                  placeholder={`© ${new Date().getFullYear()} ${companyForm.brandName}`}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          </BentoCard>

          <BentoCard
            span={4}
            spanSm={6}
            blur
            title={t('companySeoOgImage')}
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMediaTarget('ogImage')}
                className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{t('prodPickMediaBtn')}</span>
              </Button>
            }
          >
            <div className="space-y-3">
              <div className="relative aspect-[1.91/1] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]">
                {companyForm.seoDefaults?.ogImage ? (
                  <SmartImage
                    src={companyForm.seoDefaults.ogImage}
                    alt="OG"
                    preset="preview"
                    fit="cover"
                    zoomable
                    containerClassName="h-full w-full"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400">
                    <Globe className="h-5 w-5 opacity-70" />
                    <span className="text-[11px]">1200 × 630 px</span>
                  </div>
                )}
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3 text-xs">
                <p className="truncate font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {companyForm.website || 'https://storefront.vn'}
                </p>
                <p className="mt-0.5 line-clamp-1 font-medium text-indigo-700 dark:text-indigo-300">
                  {companyForm.seoDefaults?.metaTitle || companyForm.brandName || '—'}
                </p>
                <p className="mt-1 line-clamp-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {companyForm.seoDefaults?.metaDescription ||
                    companyForm.about[companyLocale] ||
                    '—'}
                </p>
              </div>
            </div>
          </BentoCard>
        </BentoGrid>
      )}

      <MediaPickerModal
        open={Boolean(mediaTarget)}
        onClose={() => setMediaTarget(null)}
        multiple={false}
        defaultFolder="branding"
        resourceTypeFilter="image"
        onSelect={(picked) => {
          if (!mediaTarget || picked.length === 0) return;
          const url = picked[0].url;
          if (mediaTarget === 'ogImage') {
            updateSeoDefaults({ ogImage: url });
          } else {
            setCompanyForm((f) => ({ ...f, [mediaTarget]: url }));
          }
          setMediaTarget(null);
        }}
      />
    </div>
  );
}
