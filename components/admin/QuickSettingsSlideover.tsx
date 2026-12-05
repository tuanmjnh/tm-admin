'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Globe,
  Hand,
  HardDrive,
  Languages,
  Maximize2,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftDashed,
  PanelLeftOpen,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { PWAInstallButton } from '@/components/tm-ui/PWAInstallButton';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { useTheme } from '@/components/tm-ui/ThemeProvider';
import type {
  AccentColor,
  ContentWidthMode,
  FontScale,
  MobileHandMode,
  PanelRadius,
  SidebarMode,
  ThemeMode,
  UiDensity,
} from '@/components/tm-ui/types';

interface QuickSettingsSlideoverProps {
  open: boolean;
  onClose: () => void;
  onOpenLanguages: () => void;
  onReloadData: () => Promise<void>;
  showToast: (msg: string) => void;
}

interface StorageStats {
  entries: number;
  sizeKb: string;
  cacheBuckets: number;
  quotaUsageBytes: number | null;
  quotaTotalBytes: number | null;
}

const PRESERVED_PREF_KEYS = new Set([
  'tm-admin-appearance',
  'tm-admin-theme',
  'tm-admin-locale',
  'tm-admin-languages',
  'tm-admin-iframe-session',
  'tm-admin-prefer-chrome-ai',
]);

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function measureLocalStorageSync(): Pick<StorageStats, 'entries' | 'sizeKb'> {
  if (typeof window === 'undefined') return { entries: 0, sizeKb: '0.0' };
  let entries = 0;
  let bytes = 0;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      const v = window.localStorage.getItem(k) ?? '';
      entries += 1;
      bytes += (k.length + v.length) * 2;
    }
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const k = window.sessionStorage.key(i);
      if (!k) continue;
      const v = window.sessionStorage.getItem(k) ?? '';
      entries += 1;
      bytes += (k.length + v.length) * 2;
    }
  } catch {
    // Ignore storage access errors
  }
  return { entries, sizeKb: (bytes / 1024).toFixed(1) };
}

async function measureFullBrowserStorage(): Promise<StorageStats> {
  const sync = measureLocalStorageSync();
  let cacheBuckets = 0;
  let quotaUsageBytes: number | null = null;
  let quotaTotalBytes: number | null = null;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const names = await window.caches.keys();
      cacheBuckets = names.length;
    } catch {
      // Ignore CacheStorage errors
    }
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') quotaUsageBytes = est.usage;
      if (typeof est.quota === 'number') quotaTotalBytes = est.quota;
    } catch {
      // Ignore StorageManager errors
    }
  }

  return {
    ...sync,
    cacheBuckets,
    quotaUsageBytes,
    quotaTotalBytes,
  };
}

export function QuickSettingsSlideover({
  open,
  onClose,
  onOpenLanguages,
  onReloadData,
  showToast,
}: QuickSettingsSlideoverProps) {
  const { locale, setLocale, t } = useI18n();
  const { appearance, updateAppearance, resetAppearance } = useTheme();
  const [storageStats, setStorageStats] = useState<StorageStats>({
    entries: 0,
    sizeKb: '0.0',
    cacheBuckets: 0,
    quotaUsageBytes: null,
    quotaTotalBytes: null,
  });
  const [reloading, setReloading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void measureFullBrowserStorage().then((stats) => {
      if (!cancelled) setStorageStats(stats);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleReloadData = useCallback(async () => {
    if (reloading) return;
    setReloading(true);
    try {
      await onReloadData();
      showToast(t('qsToastDataReloaded'));
    } finally {
      setReloading(false);
    }
  }, [reloading, onReloadData, showToast, t]);

  const handleClearCache = useCallback(async () => {
    if (clearing) return;
    setClearing(true);
    try {
      try {
        window.sessionStorage.clear();
      } catch {
        // Ignore
      }
      try {
        const removable: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && !PRESERVED_PREF_KEYS.has(k)) {
            removable.push(k);
          }
        }
        removable.forEach((k) => window.localStorage.removeItem(k));
      } catch {
        // Ignore
      }
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const names = await window.caches.keys();
          await Promise.all(names.map((name) => window.caches.delete(name)));
        } catch {
          // Ignore
        }
      }
      const nextStats = await measureFullBrowserStorage();
      setStorageStats(nextStats);
      showToast(t('qsToastCacheCleared'));
    } finally {
      setClearing(false);
    }
  }, [clearing, showToast, t]);

  const handleResetAppearance = useCallback(() => {
    resetAppearance();
    void measureFullBrowserStorage().then(setStorageStats);
    showToast(t('qsToastAppearanceReset'));
  }, [resetAppearance, showToast, t]);

  const handleCheckPwaUpdate = useCallback(async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
          if (reg.installing || reg.waiting) {
            showToast(t('qsPwaUpdateFound'));
            return;
          }
        }
      }
      showToast(t('qsPwaUpToDate'));
    } catch {
      showToast(t('qsPwaUpToDate'));
    } finally {
      setCheckingUpdate(false);
    }
  }, [checkingUpdate, showToast, t]);

  const themeOptions: Array<{ value: ThemeMode; label: string; icon: typeof Sun }> = [
    { value: 'light', label: t('qsThemeLight'), icon: Sun },
    { value: 'dark', label: t('qsThemeDark'), icon: Moon },
    { value: 'system', label: t('qsThemeSystem'), icon: Monitor },
  ];

  const accentOptions: Array<{ value: AccentColor; label: string; swatch: string }> = [
    { value: 'indigo', label: t('qsAccentIndigo'), swatch: 'bg-[#4f46e5]' },
    { value: 'blue', label: t('qsAccentBlue'), swatch: 'bg-[#2563eb]' },
    { value: 'emerald', label: t('qsAccentEmerald'), swatch: 'bg-[#059669]' },
    { value: 'violet', label: t('qsAccentViolet'), swatch: 'bg-[#7c3aed]' },
    { value: 'amber', label: t('qsAccentAmber'), swatch: 'bg-[#d97706]' },
    { value: 'rose', label: t('qsAccentRose'), swatch: 'bg-[#e11d48]' },
  ];

  const sidebarModeOptions: Array<{
    value: SidebarMode;
    label: string;
    icon: typeof PanelLeftOpen;
  }> = [
    { value: 'expanded', label: t('qsSidebarExpanded'), icon: PanelLeftOpen },
    { value: 'rail', label: t('qsSidebarRail'), icon: PanelLeftClose },
    { value: 'hidden', label: t('qsSidebarHidden'), icon: PanelLeftDashed },
  ];

  const contentWidthOptions: Array<{ value: ContentWidthMode; label: string }> = [
    { value: 'standard', label: t('qsWidthStandard') },
    { value: 'wide', label: t('qsWidthWide') },
    { value: 'full', label: t('qsWidthFull') },
  ];

  const mobileHandOptions: Array<{ value: MobileHandMode; label: string }> = [
    { value: 'left', label: t('qsHandLeft') },
    { value: 'right', label: t('qsHandRight') },
  ];

  const densityOptions: Array<{ value: UiDensity; label: string }> = [
    { value: 'compact', label: t('qsDensityCompact') },
    { value: 'comfortable', label: t('qsDensityComfortable') },
    { value: 'spacious', label: t('qsDensitySpacious') },
  ];

  const fontScaleOptions: Array<{ value: FontScale; label: string }> = [
    { value: 'sm', label: t('qsFontSm') },
    { value: 'md', label: t('qsFontMd') },
    { value: 'lg', label: t('qsFontLg') },
  ];

  const radiusOptions: Array<{ value: PanelRadius; label: string }> = [
    { value: 'sharp', label: t('qsRadiusSharp') },
    { value: 'default', label: t('qsRadiusDefault') },
    { value: 'rounded', label: t('qsRadiusRounded') },
  ];

  const quotaPct =
    storageStats.quotaUsageBytes !== null &&
    storageStats.quotaTotalBytes !== null &&
    storageStats.quotaTotalBytes > 0
      ? Math.min(100, Math.max(1, (storageStats.quotaUsageBytes / storageStats.quotaTotalBytes) * 100))
      : null;

  return (
    <>
      <ResponsiveSlideover
        open={open}
        onClose={onClose}
        title={t('quickSettingsTitle')}
        description={t('quickSettingsDesc')}
        icon={SlidersHorizontal}
        size="md"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button variant="outline" size="md" onClick={handleResetAppearance}>
              <RotateCcw />
              <span>{t('qsCacheResetAppearance')}</span>
            </Button>
            <Button size="md" onClick={onClose} className="hidden lg:inline-flex">
              {t('close')}
            </Button>
          </div>
        }
      >
        <div className="space-y-6">
          {/* 1. Display Mode (Light / Dark / System) */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
              {t('qsSectionTheme')}
            </h3>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = appearance.theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ theme: opt.value })}
                    className={cn(
                      'flex h-8 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                      active
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Accent Color */}
          <section className="space-y-2.5 border-t border-slate-200/80 pt-5 dark:border-white/[0.07]">
            <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
              {t('qsSectionAccent')}
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {accentOptions.map((opt) => {
                const active = appearance.accent === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ accent: opt.value })}
                    className={cn(
                      'flex h-9 items-center justify-between gap-2 rounded-md border px-2.5 text-left text-xs font-normal transition-colors whitespace-nowrap',
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 text-slate-900 dark:border-indigo-400/60 dark:bg-indigo-500/12 dark:text-white'
                        : 'border-slate-200/90 bg-white/60 text-slate-700 hover:bg-slate-100/80 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300 dark:hover:bg-white/[0.06]'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={cn('h-3 w-3 shrink-0 rounded-full', opt.swatch)} />
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Interface Language */}
          <section className="space-y-2.5 border-t border-slate-200/80 pt-5 dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {t('qsSectionLanguage')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLanguages();
                }}
                className="inline-flex items-center gap-1 text-xs font-normal text-indigo-600 transition-colors hover:text-indigo-500 dark:text-indigo-400"
              >
                <Languages className="h-3.5 w-3.5" />
                <span>{t('qsManageLanguagesLink')}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { code: 'vi', label: 'Tiếng Việt', sub: 'VI' },
                  { code: 'en', label: 'English', sub: 'EN' },
                ] as const
              ).map((lang) => {
                const active = locale === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLocale(lang.code)}
                    className={cn(
                      'flex h-9 items-center justify-between gap-2 rounded-md border px-2.5 text-xs font-normal transition-colors whitespace-nowrap',
                      active
                        ? 'border-indigo-500 bg-indigo-50/70 text-slate-900 dark:border-indigo-400/60 dark:bg-indigo-500/12 dark:text-white'
                        : 'border-slate-200/90 bg-white/60 text-slate-700 hover:bg-slate-100/80 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-300 dark:hover:bg-white/[0.06]'
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 text-slate-400" />
                      <span>{lang.label}</span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">{lang.sub}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4. Layout & Ergonomics */}
          <section className="space-y-4 border-t border-slate-200/80 pt-5 dark:border-white/[0.07]">
            <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
              {t('qsSectionLayout')}
            </h3>

            {/* Desktop 3-Mode Sidebar */}
            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('qsSidebarModeLabel')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                {sidebarModeOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = appearance.sidebarMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateAppearance({ sidebarMode: opt.value })}
                      className={cn(
                        'flex h-8 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                        active
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Layered Content Width */}
            <div className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Maximize2 className="h-3 w-3" />
                <span>{t('qsContentWidthLabel')}</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                {contentWidthOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ contentWidth: opt.value })}
                    className={cn(
                      'h-8 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                      appearance.contentWidth === opt.value
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Mobile One-Hand Mode */}
            <div className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Hand className="h-3 w-3" />
                <span>{t('qsMobileHandLabel')}</span>
              </span>
              <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                {mobileHandOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ mobileHandMode: opt.value })}
                    className={cn(
                      'h-8 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                      appearance.mobileHandMode === opt.value
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Table Density */}
            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('qsDensityLabel')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                {densityOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ density: opt.value })}
                    className={cn(
                      'h-8 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                      appearance.density === opt.value
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Font Scale */}
            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('qsFontScaleLabel')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                {fontScaleOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ fontScale: opt.value })}
                    className={cn(
                      'h-8 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                      appearance.fontScale === opt.value
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Corner Radius */}
            <div className="space-y-1.5">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('qsRadiusLabel')}
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100/90 p-1 dark:bg-white/[0.05]">
                {radiusOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateAppearance({ radius: opt.value })}
                    className={cn(
                      'h-8 rounded-md px-2 text-xs font-normal transition-colors whitespace-nowrap',
                      appearance.radius === opt.value
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1a1f2b] dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Toggle Rows */}
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {[
                {
                  id: 'glass',
                  title: t('qsGlassTitle'),
                  desc: t('qsGlassDesc'),
                  checked: appearance.glassEffects,
                  onChange: () => updateAppearance({ glassEffects: !appearance.glassEffects }),
                },
                {
                  id: 'motion',
                  title: t('qsReduceMotionTitle'),
                  desc: t('qsReduceMotionDesc'),
                  checked: appearance.reduceMotion,
                  onChange: () => updateAppearance({ reduceMotion: !appearance.reduceMotion }),
                },
              ].map((row) => (
                <div
                  key={row.id}
                  className="flex items-start justify-between gap-4 py-3 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                      {row.title}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                      {row.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={row.checked}
                    onClick={row.onChange}
                    className={cn(
                      'relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors',
                      row.checked ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-white/15'
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform',
                        row.checked ? 'translate-x-5.5' : 'translate-x-1'
                      )}
                    />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* 5. Cache & Local Data */}
          <section className="space-y-3 border-t border-slate-200/80 pt-5 dark:border-white/[0.07]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                <span>{t('qsSectionCache')}</span>
              </h3>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {storageStats.entries} {t('qsCacheItemsUnit')} · {storageStats.sizeKb} KB
                {storageStats.cacheBuckets > 0
                  ? ` · ${storageStats.cacheBuckets} ${t('qsQuotaCacheBuckets')}`
                  : ''}
              </span>
            </div>

            {quotaPct !== null &&
              storageStats.quotaUsageBytes !== null &&
              storageStats.quotaTotalBytes !== null && (
                <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/50 p-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('qsQuotaLabel')}
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {formatBytes(storageStats.quotaUsageBytes)} /{' '}
                      {formatBytes(storageStats.quotaTotalBytes)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-400"
                      style={{ width: `${quotaPct}%` }}
                    />
                  </div>
                </div>
              )}

            <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              {t('qsCacheDesc')}
            </p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                variant="outline"
                size="md"
                disabled={reloading}
                onClick={() => void handleReloadData()}
                className="w-full"
              >
                <RefreshCw className={cn(reloading && 'animate-spin')} />
                <span>{t('qsCacheReloadData')}</span>
              </Button>
              <Button
                variant="destructive"
                size="md"
                disabled={clearing}
                onClick={() => setClearConfirmOpen(true)}
                className="w-full"
              >
                <Trash2 />
                <span>{t('qsCacheClearTemp')}</span>
              </Button>
            </div>
          </section>

          {/* 6. Installable App (PWA & Offline) */}
          <section className="space-y-2.5 border-t border-slate-200/80 pt-5 dark:border-white/[0.07]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                {locale === 'vi' ? 'Cài đặt ứng dụng (PWA)' : 'Install App (PWA)'}
              </h3>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px]',
                  isOnline
                    ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                )}
              >
                {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                <span>{isOnline ? t('qsPwaOnline') : t('qsPwaOffline')}</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton />
              <Button
                variant="outline"
                size="md"
                disabled={checkingUpdate}
                onClick={() => void handleCheckPwaUpdate()}
              >
                <RefreshCw className={cn(checkingUpdate && 'animate-spin')} />
                <span>{t('qsPwaCheckUpdate')}</span>
              </Button>
            </div>
          </section>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={clearConfirmOpen}
        onClose={() => setClearConfirmOpen(false)}
        onConfirm={handleClearCache}
        title={t('qsCacheConfirmTitle')}
        message={t('qsCacheConfirmDesc')}
        confirmLabel={t('qsCacheClearTemp')}
        variant="warning"
        icon={Trash2}
      />
    </>
  );
}
