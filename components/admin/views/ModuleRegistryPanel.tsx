'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Blocks,
  Lock,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import {
  MODULE_REGISTRY_BY_KEY,
  type ModuleSettingItemDTO,
  type RegistryModuleGroup,
} from '@/lib/moduleRegistry';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

interface ModuleRegistryPanelProps {
  showToast: (msg: string) => void;
  onModulesChanged?: (enabledMap: Record<string, boolean>, tenantCode: string) => void;
}

const GROUP_ORDER: readonly RegistryModuleGroup[] = [
  'core',
  'commerce',
  'supply',
  'finance',
  'content',
  'people',
];

export function ModuleRegistryPanel({
  showToast,
  onModulesChanged,
}: ModuleRegistryPanelProps) {
  const { locale, t } = useI18n();
  const { user } = useAuth();
  const canManage = user?.role === 'root' || user?.role === 'admin';

  const [loading, setLoading] = useState(true);
  const [tenantCode, setTenantCode] = useState('default');
  const [items, setItems] = useState<ModuleSettingItemDTO[]>([]);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<'all' | RegistryModuleGroup>('all');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const groupLabel = useCallback(
    (group: RegistryModuleGroup): string => {
      switch (group) {
        case 'core':
          return t('modRegGroupCore');
        case 'commerce':
          return t('modRegGroupCommerce');
        case 'supply':
          return t('modRegGroupSupply');
        case 'finance':
          return t('modRegGroupFinance');
        case 'content':
          return t('modRegGroupContent');
        case 'people':
          return t('modRegGroupPeople');
      }
    },
    [t]
  );

  const loadModules = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await apiFetch('/api/settings/modules', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as {
        tenantCode?: string;
        enabledMap?: Record<string, boolean>;
        items?: ModuleSettingItemDTO[];
        error?: string;
      } | null;

      if (!res.ok || !data || !Array.isArray(data.items)) {
        setErrorMessage(data?.error || t('modRegLoadError'));
        return;
      }

      const nextTenant = data.tenantCode || 'default';
      setTenantCode(nextTenant);
      setItems(data.items);
      if (data.enabledMap && onModulesChanged) {
        onModulesChanged(data.enabledMap, nextTenant);
      }
    } catch {
      setErrorMessage(t('modRegLoadError'));
    } finally {
      setLoading(false);
    }
  }, [onModulesChanged, t]);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const handleToggle = async (item: ModuleSettingItemDTO, nextEnabled: boolean) => {
    if (!canManage || item.locked || savingKey) return;
    setSavingKey(item.key);
    try {
      const res = await apiFetch('/api/settings/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ moduleKey: item.key, enabled: nextEnabled }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        tenantCode?: string;
        enabledMap?: Record<string, boolean>;
        items?: ModuleSettingItemDTO[];
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !Array.isArray(data.items)) {
        showToast(data?.error || t('modRegSaveError'));
        return;
      }

      const nextTenant = data.tenantCode || tenantCode;
      setTenantCode(nextTenant);
      setItems(data.items);
      if (data.enabledMap && onModulesChanged) {
        onModulesChanged(data.enabledMap, nextTenant);
      }
      const def = MODULE_REGISTRY_BY_KEY[item.key];
      const modTitle = def ? (locale === 'vi' ? def.title.vi : def.title.en) : item.key;
      showToast(
        nextEnabled
          ? `${t('modRegToastEnabled')}: ${modTitle}`
          : `${t('modRegToastDisabled')}: ${modTitle}`
      );
    } catch {
      showToast(t('modRegSaveError'));
    } finally {
      setSavingKey(null);
    }
  };

  const handleResetDefaults = async () => {
    if (!canManage || resetting) return;
    setResetting(true);
    try {
      const res = await apiFetch('/api/settings/modules', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resetDefaults: true }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        tenantCode?: string;
        enabledMap?: Record<string, boolean>;
        items?: ModuleSettingItemDTO[];
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !Array.isArray(data.items)) {
        showToast(data?.error || t('modRegSaveError'));
        return;
      }

      const nextTenant = data.tenantCode || tenantCode;
      setTenantCode(nextTenant);
      setItems(data.items);
      if (data.enabledMap && onModulesChanged) {
        onModulesChanged(data.enabledMap, nextTenant);
      }
      showToast(t('modRegToastReset'));
    } catch {
      showToast(t('modRegSaveError'));
    } finally {
      setResetting(false);
      setResetConfirmOpen(false);
    }
  };

  const enabledCount = useMemo(
    () => items.filter((item) => item.enabled).length,
    [items]
  );

  const disabledCount = useMemo(
    () => items.filter((item) => !item.enabled).length,
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (groupFilter !== 'all' && item.group !== groupFilter) return false;
      if (!q) return true;
      const def = MODULE_REGISTRY_BY_KEY[item.key];
      const hay = [
        item.key,
        def?.title.vi ?? '',
        def?.title.en ?? '',
        def?.description.vi ?? '',
        def?.description.en ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [groupFilter, items, searchQuery]);

  const groupedItems = useMemo(() => {
    return GROUP_ORDER.map((group) => ({
      group,
      items: filteredItems.filter((item) => item.group === group),
    })).filter((entry) => entry.items.length > 0);
  }, [filteredItems]);

  const hasFilters = searchQuery.trim().length > 0 || groupFilter !== 'all';

  return (
    <div className="space-y-4">
      <BentoCard solid bodyClassName="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Blocks className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100">
                {t('modRegTitle')}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('modRegSubtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-4 border-l border-[var(--tm-hairline)] pl-3">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('modRegTenantLabel')}
                </p>
                <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                  {tenantCode}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('modRegEnabledMetric')}
                </p>
                <p className="font-mono text-xs font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                  {enabledCount} / {items.length}
                </p>
              </div>
            </div>

            {canManage && disabledCount > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(true)}
                className="h-8 rounded-md font-normal"
              >
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                {t('modRegResetBtn')}
              </Button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5 border-t border-[var(--tm-hairline)] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <AppInput
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('modRegSearchPlaceholder')}
              className="h-8 pl-8 text-xs"
              maxLength={80}
            />
          </div>

          <div className="flex items-center gap-2">
            <AppSelect
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as 'all' | RegistryModuleGroup)}
              className="h-8 w-44 text-xs"
            >
              <option value="all">{t('modRegGroupAll')}</option>
              {GROUP_ORDER.map((g) => (
                <option key={g} value={g}>
                  {groupLabel(g)}
                </option>
              ))}
            </AppSelect>

            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setGroupFilter('all');
                }}
                className="h-8 rounded-md px-2.5 font-normal text-slate-600 dark:text-slate-300"
              >
                <X className="mr-1 h-3.5 w-3.5" />
                {t('modRegClearFilters')}
              </Button>
            )}
          </div>
        </div>
      </BentoCard>

      {errorMessage && (
        <BentoCard solid bodyClassName="flex items-center justify-between gap-3">
          <p className="text-xs text-rose-600 dark:text-rose-400">{errorMessage}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadModules()}
            className="h-7 rounded-md font-normal"
          >
            {t('modRegRetryBtn')}
          </Button>
        </BentoCard>
      )}

      {loading ? (
        <BentoCard solid bodyClassName="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="flex h-12 items-center justify-between gap-4 border-b border-[var(--tm-hairline)] last:border-b-0"
            >
              <div className="space-y-1.5">
                <div className="h-3.5 w-40 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-3 w-64 animate-pulse rounded bg-slate-100 dark:bg-white/5" />
              </div>
              <div className="h-5 w-9 animate-pulse rounded-full bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </BentoCard>
      ) : groupedItems.length === 0 ? (
        <BentoCard solid bodyClassName="flex flex-col items-center justify-center py-8 text-center">
          <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
            {t('modRegEmptyTitle')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('modRegEmptyDesc')}
          </p>
          {hasFilters && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setGroupFilter('all');
              }}
              className="mt-3 h-8 rounded-md font-normal"
            >
              {t('modRegClearFilters')}
            </Button>
          )}
        </BentoCard>
      ) : (
        <div className="space-y-4">
          {groupedItems.map(({ group, items: groupList }) => (
            <BentoCard key={group} solid flush>
              <div className="flex items-center justify-between border-b border-[var(--tm-hairline)] px-4 py-2.5 sm:px-5">
                <h3 className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  {groupLabel(group)}
                </h3>
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {groupList.filter((i) => i.enabled).length}/{groupList.length}
                </span>
              </div>

              <div className="divide-y divide-[var(--tm-hairline)]">
                {groupList.map((item) => {
                  const def = MODULE_REGISTRY_BY_KEY[item.key];
                  const title = def ? (locale === 'vi' ? def.title.vi : def.title.en) : item.key;
                  const desc = def
                    ? locale === 'vi'
                      ? def.description.vi
                      : def.description.en
                    : '';
                  const busy = savingKey === item.key;

                  return (
                    <div
                      key={item.key}
                      className={cn(
                        'flex items-center justify-between gap-4 px-4 py-3 transition-colors sm:px-5',
                        'hover:bg-[var(--tm-surface-hover)]',
                        !item.enabled && 'opacity-75'
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs sm:text-[13px] font-medium text-slate-900 dark:text-slate-100">
                            {title}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                            {item.key}
                          </span>
                          {item.locked && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                              <Lock className="h-3 w-3" />
                              {t('modRegCoreLocked')}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {desc}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <span
                          className={cn(
                            'hidden text-xs sm:inline-block',
                            item.enabled
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          )}
                        >
                          {item.enabled ? t('modRegStatusActive') : t('modRegStatusDisabled')}
                        </span>
                        <Switch
                          checked={item.enabled}
                          disabled={!canManage || item.locked || busy || resetting}
                          onCheckedChange={(checked) => void handleToggle(item, checked)}
                          aria-label={title}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </BentoCard>
          ))}
        </div>
      )}

      <ConfirmModal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => void handleResetDefaults()}
        variant="warning"
        icon={RotateCcw}
        title={t('modRegResetConfirmTitle')}
        message={t('modRegResetConfirmDesc')}
        confirmLabel={t('modRegResetBtn')}
      />
    </div>
  );
}
