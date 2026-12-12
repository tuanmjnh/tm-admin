'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeDollarSign,
  Download,
  Edit3,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { downloadCsv } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { GridList } from '@/components/tm-ui/GridList';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { formatVnd, type ProductItem } from '../types';

interface PricingConfig {
  id: string;
  code: string;
  title: { vi: string; en: string };
  group: 'default' | 'prices';
  sort: number;
  updatedAt: number;
  meta: {
    columns: string[];
    price_columns: string[];
    status: string[];
  };
}

interface PriceType {
  id: string;
  code: string;
  title: { vi: string; en: string };
  sort: number;
}

interface ConfigFormState {
  titleVi: string;
  titleEn: string;
  group: 'default' | 'prices';
  columns: string[];
  priceColumns: string[];
  statuses: string[];
  sort: string;
}

const COLUMN_KEYS = [
  'barcode',
  'basePrice',
  'salePrice',
  'lastImportPrice',
  'stock',
  'status',
  'type',
  'isActive',
  'createdAt',
  'sku',
] as const;

const STATUS_KEYS = ['active', 'draft', 'out_of_stock'] as const;

const DEFAULT_FORM: ConfigFormState = {
  titleVi: '',
  titleEn: '',
  group: 'default',
  columns: ['basePrice', 'salePrice', 'lastImportPrice', 'stock'],
  priceColumns: [],
  statuses: ['active', 'draft'],
  sort: '',
};

const STATUS_TONE: Record<string, 'success' | 'neutral' | 'danger'> = {
  active: 'success',
  draft: 'neutral',
  out_of_stock: 'danger',
};

function normalizeStatuses(statuses: string[]): Set<string> {
  const out = new Set<string>();
  for (const status of statuses) {
    if (status === 'published') out.add('active');
    else if (status === 'active' || status === 'draft' || status === 'out_of_stock') {
      out.add(status);
    }
  }
  return out;
}

export function PricingView({ showToast }: { showToast: (msg: string) => void }) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [configs, setConfigs] = useState<PricingConfig[]>([]);
  const [priceTypes, setPriceTypes] = useState<PriceType[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeConfigId, setActiveConfigId] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortKey, setSortKey] = useState('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [configsOpen, setConfigsOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<PricingConfig | null>(null);
  const [form, setForm] = useState<ConfigFormState>(DEFAULT_FORM);
  const [deleteTarget, setDeleteTarget] = useState<PricingConfig | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [configRes, productRes] = await Promise.all([
        apiFetch('/api/pricing/configs', { cache: 'no-store' }),
        apiFetch('/api/products?limit=500', { cache: 'no-store' }),
      ]);
      const configJson = (await configRes.json()) as {
        configs?: PricingConfig[];
        priceTypes?: PriceType[];
        error?: string;
      };
      const productJson = (await productRes.json()) as { items?: ProductItem[]; error?: string };
      if (!configRes.ok || !productRes.ok) {
        showToast(configJson.error || productJson.error || t('pricingLoadFailed'));
        return;
      }
      const nextConfigs = configJson.configs ?? [];
      setConfigs(nextConfigs);
      setPriceTypes(configJson.priceTypes ?? []);
      setProducts(productJson.items ?? []);
      setActiveConfigId((current) => {
        if (current && nextConfigs.some((c) => c.id === current)) return current;
        const stored =
          typeof window !== 'undefined' ? window.localStorage.getItem('tm-admin-pricing-config') : null;
        if (stored && nextConfigs.some((c) => c.id === stored)) return stored;
        return nextConfigs[0]?.id ?? '';
      });
    } catch {
      showToast(t('pricingLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (activeConfigId && typeof window !== 'undefined') {
      window.localStorage.setItem('tm-admin-pricing-config', activeConfigId);
    }
  }, [activeConfigId]);

  const activeConfig = configs.find((c) => c.id === activeConfigId) ?? null;
  const activeMeta = activeConfig?.meta;
  const allowedStatuses = useMemo(
    () => (activeMeta?.status?.length ? normalizeStatuses(activeMeta.status) : null),
    [activeMeta]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let rows = products.filter((item) => {
      if (allowedStatuses && !allowedStatuses.has(item.status)) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      const name = resolveLocalized(item.name, locale, defaultContentLocale).toLowerCase();
      return (
        name.includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.barcode ?? '').toLowerCase().includes(q)
      );
    });
    rows = [...rows].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      const read = (item: ProductItem): string | number => {
        if (sortKey === 'name') {
          return resolveLocalized(item.name, locale, defaultContentLocale);
        }
        if (sortKey === 'createdAt') return item.createdAt ?? '';
        if (sortKey === 'updatedAt') return item.updatedAt ?? '';
        const value = (item as unknown as Record<string, unknown>)[sortKey];
        return typeof value === 'number' ? value : 0;
      };
      const av = read(a);
      const bv = read(b);
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      return String(av).localeCompare(String(bv), locale) * dir;
    });
    return rows;
  }, [products, search, statusFilter, allowedStatuses, sortKey, sortDir, locale, defaultContentLocale]);

  const resolvePrice = (item: ProductItem, key: string): number => {
    if (key === 'basePrice') return item.price;
    if (key === 'salePrice') return item.compareAtPrice;
    if (key === 'lastImportPrice') return item.costPrice ?? 0;
    if (key.startsWith('price:')) {
      const code = key.slice(6);
      return item.prices?.find((p) => p.k === code)?.v ?? 0;
    }
    return 0;
  };

  const columnLabel = (key: string): string => {
    switch (key) {
      case 'basePrice':
        return t('pricingColumnBasePrice');
      case 'salePrice':
        return t('pricingColumnSalePrice');
      case 'lastImportPrice':
        return t('pricingColumnImportPrice');
      case 'stock':
        return t('pricingColumnStock');
      case 'status':
        return t('pricingColumnStatus');
      case 'type':
        return t('pricingColumnType');
      case 'barcode':
        return t('pricingColumnBarcode');
      case 'createdAt':
        return t('pricingColumnCreatedAt');
      case 'isActive':
        return t('pricingColumnActive');
      case 'sku':
        return t('pricingColumnSku');
      default:
        if (key.startsWith('price:')) {
          const code = key.slice(6);
          const priceType = priceTypes.find((p) => p.code.toLowerCase() === code.toLowerCase());
          return priceType
            ? resolveLocalized(priceType.title, locale, defaultContentLocale, code)
            : code.toUpperCase();
        }
        return key.toUpperCase();
    }
  };

  const columns: GridColumn<ProductItem>[] = useMemo(() => {
    const base: GridColumn<ProductItem>[] = [
      {
        key: 'name',
        label: t('pricingColumnProduct'),
        sortable: true,
        render: (item) => (
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[var(--tm-hairline)]">
              <SmartImage
                src={item.thumbnail}
                alt={resolveLocalized(item.name, locale, defaultContentLocale)}
                title={resolveLocalized(item.name, locale, defaultContentLocale)}
                preset="xs"
                fit="cover"
                zoomable={Boolean(item.thumbnail)}
                showZoomHint={false}
                lightboxItems={
                  item.thumbnail
                    ? [item.thumbnail, ...(item.gallery ?? []).filter((g) => g !== item.thumbnail)]
                    : undefined
                }
                containerClassName="h-full w-full"
                fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {resolveLocalized(item.name, locale, defaultContentLocale)}
                </span>
                {item.variants && item.variants.length > 0 && (
                  <StatusBadge label={`${item.variants.length} BT`} tone="accent" />
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono text-[11px]">{item.sku}</span>
                {item.categoryName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{item.categoryName}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        ),
      },
    ];

    const configured = activeMeta?.columns ?? [];
    const priceColumnKeys =
      activeConfig?.group === 'prices'
        ? (activeMeta?.price_columns ?? []).map((code) => `price:${code}`)
        : [];

    for (const key of [...configured, ...priceColumnKeys]) {
      if (key === 'createdAt') {
        base.push({
          key,
          label: columnLabel(key),
          sortable: true,
          hideOnMobileCard: true,
          render: (item) => (
            <span className="font-mono text-xs tabular-nums text-slate-500">
              {item.createdAt ? new Date(item.createdAt).toLocaleDateString(locale) : '—'}
            </span>
          ),
        });
        continue;
      }
      if (key === 'status') {
        base.push({
          key,
          label: columnLabel(key),
          render: (item) => (
            <StatusBadge
              label={
                item.status === 'active'
                  ? t('productStatusActive')
                  : item.status === 'draft'
                    ? t('productStatusDraft')
                    : t('productStatusOut')
              }
              tone={STATUS_TONE[item.status] ?? 'neutral'}
              dot
            />
          ),
        });
        continue;
      }
      if (key === 'isActive') {
        base.push({
          key,
          label: columnLabel(key),
          render: (item) => (
            <StatusBadge
              label={item.status === 'active' ? t('commonActive') : t('commonInactive')}
              tone={item.status === 'active' ? 'success' : 'neutral'}
            />
          ),
        });
        continue;
      }
      if (key === 'type') {
        base.push({
          key,
          label: columnLabel(key),
          render: (item) => (
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {item.productType === 'variable' ? 'Variable' : 'Simple'}
            </span>
          ),
        });
        continue;
      }
      if (key === 'stock') {
        base.push({
          key,
          label: columnLabel(key),
          sortable: true,
          align: 'right',
          render: (item) => (
            <span
              className={
                item.stock <= item.lowStockThreshold
                  ? 'font-mono text-xs font-medium tabular-nums text-rose-600 dark:text-rose-400'
                  : 'font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200'
              }
            >
              {item.stock} {item.uom || ''}
            </span>
          ),
        });
        continue;
      }
      if (key === 'sku' || key === 'barcode') {
        base.push({
          key,
          label: columnLabel(key),
          hideOnMobileCard: true,
          render: (item) => (
            <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {(key === 'sku' ? item.sku : item.barcode) || '—'}
            </span>
          ),
        });
        continue;
      }
      const isPrice = ['basePrice', 'salePrice', 'lastImportPrice'].includes(key) || key.startsWith('price:');
      base.push({
        key,
        label: columnLabel(key),
        sortable: isPrice,
        align: 'right',
        render: (item) => {
          const value = resolvePrice(item, key);
          return value > 0 ? (
            <span className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-white">
              {formatVnd(value, locale)}
            </span>
          ) : (
            <span className="text-xs text-slate-400">{t('pricingPriceUnset')}</span>
          );
        },
      });
    }
    return base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConfig, activeMeta, priceTypes, locale, defaultContentLocale, t]);

  const handleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const exportCsv = () => {
    if (!filtered.length) return;
    const headers = columns.map((c) => c.label);
    const rows = filtered.map((item) =>
      columns.map((col) => {
        if (col.key === 'name') {
          return resolveLocalized(item.name, locale, defaultContentLocale);
        }
        if (col.key === 'status') return item.status;
        if (col.key === 'type') return item.productType ?? 'simple';
        if (col.key === 'isActive') return item.status === 'active' ? 1 : 0;
        if (col.key === 'stock') return item.stock;
        if (col.key === 'sku') return item.sku;
        if (col.key === 'barcode') return item.barcode ?? '';
        if (col.key === 'createdAt') return item.createdAt ?? '';
        const value = resolvePrice(item, col.key);
        return value > 0 ? value : '';
      })
    );
    downloadCsv(`price-list-${new Date().toISOString().slice(0, 10)}`, headers, rows);
    showToast(t('toastCsvDownloaded'));
  };

  const openCreate = () => {
    setEditingConfig(null);
    setForm(DEFAULT_FORM);
    setFormOpen(true);
  };

  const openEdit = (config: PricingConfig) => {
    setEditingConfig(config);
    setForm({
      titleVi: config.title.vi,
      titleEn: config.title.en,
      group: config.group,
      columns: config.meta.columns.filter((c) => COLUMN_KEYS.includes(c as (typeof COLUMN_KEYS)[number])),
      priceColumns: [...config.meta.price_columns],
      statuses: Array.from(
        new Set(
          config.meta.status
            .map((s) => (s === 'published' ? 'active' : s))
            .filter((s) => STATUS_KEYS.includes(s as (typeof STATUS_KEYS)[number]))
        )
      ),
      sort: String(config.sort),
    });
    setFormOpen(true);
  };

  const toggleFormValue = (field: 'columns' | 'priceColumns' | 'statuses', value: string) => {
    setForm((prev) => {
      const list = prev[field];
      return {
        ...prev,
        [field]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
      };
    });
  };

  const saveConfig = async () => {
    if (!form.titleVi.trim()) {
      showToast(t('pricingConfigNameRequired'));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        titleVi: form.titleVi.trim(),
        titleEn: form.titleEn.trim(),
        group: form.group,
        columns: form.columns,
        priceColumns: form.group === 'prices' ? form.priceColumns : [],
        statuses: form.statuses,
        ...(form.sort.trim() ? { sort: Number(form.sort) } : {}),
      };
      const res = await apiFetch(
        editingConfig
          ? `/api/pricing/configs/${encodeURIComponent(editingConfig.id)}`
          : '/api/pricing/configs',
        {
          method: editingConfig ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(json.error || t('pricingSaveFailed'));
        return;
      }
      showToast(t('pricingConfigSaved'));
      setFormOpen(false);
      await load();
    } catch {
      showToast(t('pricingSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const deleteConfig = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/pricing/configs/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        showToast(json.error || t('pricingSaveFailed'));
        return;
      }
      showToast(t('pricingConfigDeleted'));
      setDeleteTarget(null);
      if (activeConfigId === deleteTarget.id) setActiveConfigId('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const pageActions: PageAction[] = [
    {
      id: 'refresh',
      label: t('pricingRefresh'),
      icon: RefreshCw,
      tone: 'neutral',
      onSelect: () => void load(),
      primary: true,
    },
    {
      id: 'export',
      label: t('pricingExport'),
      icon: Download,
      tone: 'neutral',
      disabled: filtered.length === 0,
      onSelect: exportCsv,
    },
    {
      id: 'configs',
      label: t('pricingManageConfigs'),
      icon: Settings2,
      tone: 'neutral',
      onSelect: () => setConfigsOpen(true),
    },
    {
      id: 'create',
      label: t('pricingCreateConfig'),
      icon: Plus,
      onSelect: openCreate,
    },
  ];

  const configLabel = (config: PricingConfig) =>
    `${resolveLocalized(config.title, locale, defaultContentLocale, config.code)} · ${
      config.group === 'prices' ? t('pricingModePrices') : t('pricingModeDefault')
    }`;

  return (
    <Page
      title={t('pricingTitle')}
      subtitle={t('pricingSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('pricingSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-56">
            <AppSelect
              value={activeConfigId}
              onValueChange={setActiveConfigId}
              disabled={configs.length === 0}
            >
              {configs.length === 0 && <option value="">{t('pricingNoConfig')}</option>}
              {configs.map((config) => (
                <option key={config.id} value={config.id}>
                  {configLabel(config)}
                </option>
              ))}
            </AppSelect>
          </div>
          <div className="w-40">
            <AppSelect
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as 'all' | ProductItem['status'])}
            >
              <option value="all">{t('filterAll')}</option>
              <option value="active">{t('productStatusActive')}</option>
              <option value="draft">{t('productStatusDraft')}</option>
              <option value="out_of_stock">{t('productStatusOut')}</option>
            </AppSelect>
          </div>
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} {t('recordsCount')}
        </span>
      }
      loading={loading}
      fill
    >
      {!loading && configs.length === 0 ? (
        <div className="glass-panel flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
          <BadgeDollarSign className="h-10 w-10 text-indigo-500" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-white">{t('pricingNoConfig')}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{t('pricingNoConfigDesc')}</p>
          </div>
          <Button className="h-8 rounded-md font-normal" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t('pricingCreateConfig')}
          </Button>
        </div>
      ) : (
        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          loading={loading && filtered.length === 0}
          scrollable
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          emptyTitle={t('pricingEmptyTitle')}
          emptyDescription={t('pricingEmptyDesc')}
          renderCard={(item) => (
            <article className="glass-panel flex h-full flex-col overflow-hidden">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-white/[0.04]">
                <SmartImage
                  src={item.thumbnail}
                  alt={resolveLocalized(item.name, locale, defaultContentLocale)}
                  title={resolveLocalized(item.name, locale, defaultContentLocale)}
                  preset="card"
                  fit="cover"
                  zoomable={Boolean(item.thumbnail)}
                  lightboxItems={
                    item.thumbnail
                      ? [item.thumbnail, ...(item.gallery ?? []).filter((g) => g !== item.thumbnail)]
                      : undefined
                  }
                  containerClassName="h-full w-full"
                  fallbackIcon={<ImageIcon className="h-7 w-7 text-slate-400" />}
                />
              </div>
              <div className="flex flex-1 flex-col gap-2 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {resolveLocalized(item.name, locale, defaultContentLocale)}
                    </p>
                    <p className="font-mono text-[11px] text-slate-500">{item.sku}</p>
                  </div>
                  <StatusBadge
                    label={
                      item.status === 'active'
                        ? t('productStatusActive')
                        : item.status === 'draft'
                          ? t('productStatusDraft')
                          : t('productStatusOut')
                    }
                    tone={STATUS_TONE[item.status] ?? 'neutral'}
                    dot
                  />
                </div>
                <div className="mt-auto flex items-end justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2">
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatVnd(item.price, locale)}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {t('colStock')}: {item.stock}
                  </span>
                </div>
              </div>
            </article>
          )}
        />
      )}

      <ResponsiveSlideover
        open={configsOpen}
        onClose={() => setConfigsOpen(false)}
        title={t('pricingManageConfigs')}
        description={t('pricingActiveConfig')}
        size="md"
        footer={
          <Button className="h-9 rounded-md font-normal" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            {t('pricingCreateConfig')}
          </Button>
        }
      >
        <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)]">
          {configs.length === 0 && (
            <p className="px-4 py-6 text-center text-xs text-slate-500">{t('pricingNoConfigDesc')}</p>
          )}
          {configs.map((config) => (
            <div key={config.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <button
                type="button"
                className="min-w-0 text-left"
                onClick={() => {
                  setActiveConfigId(config.id);
                  setConfigsOpen(false);
                }}
              >
                <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                  {resolveLocalized(config.title, locale, defaultContentLocale, config.code)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {config.group === 'prices' ? t('pricingModePrices') : t('pricingModeDefault')} ·{' '}
                  {config.meta.columns.length} {t('pricingColumns').toLowerCase()}
                </p>
              </button>
              <div className="flex items-center gap-1">
                {config.id === activeConfigId && (
                  <StatusBadge label={t('pricingActiveConfig')} tone="accent" />
                )}
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-md"
                  title={t('pricingEditConfig')}
                  onClick={() => openEdit(config)}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7 rounded-md text-rose-600 dark:text-rose-400"
                  title={t('pricingDeleteConfig')}
                  onClick={() => setDeleteTarget(config)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </ResponsiveSlideover>

      <ResponsiveModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingConfig ? t('pricingEditConfig') : t('pricingCreateConfig')}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              className="h-9 rounded-md font-normal"
              onClick={() => setFormOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              className="h-9 rounded-md font-normal"
              disabled={saving}
              onClick={() => void saveConfig()}
            >
              {saving ? t('loading') : t('save')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {t('pricingConfigNameVi')}
              </span>
              <AppInput
                value={form.titleVi}
                onChange={(e) => setForm((prev) => ({ ...prev, titleVi: e.target.value }))}
                maxLength={100}
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {t('pricingConfigNameEn')}
              </span>
              <AppInput
                value={form.titleEn}
                onChange={(e) => setForm((prev) => ({ ...prev, titleEn: e.target.value }))}
                maxLength={100}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                {t('pricingMode')}
              </span>
              <AppSelect
                value={form.group}
                onValueChange={(v) =>
                  setForm((prev) => ({ ...prev, group: v as 'default' | 'prices' }))
                }
              >
                <option value="default">{t('pricingModeDefault')}</option>
                <option value="prices">{t('pricingModePrices')}</option>
              </AppSelect>
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Sort</span>
              <AppInput
                type="number"
                value={form.sort}
                min={0}
                onChange={(e) => setForm((prev) => ({ ...prev, sort: e.target.value }))}
              />
            </label>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('pricingColumns')}
            </legend>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {COLUMN_KEYS.map((key) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--tm-hairline)] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-indigo-600"
                    checked={form.columns.includes(key)}
                    onChange={() => toggleFormValue('columns', key)}
                  />
                  {columnLabel(key)}
                </label>
              ))}
            </div>
          </fieldset>

          {form.group === 'prices' && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('pricingPriceColumns')}
              </legend>
              {priceTypes.length === 0 ? (
                <p className="text-xs text-slate-500">{t('pricingNoPriceTypes')}</p>
              ) : (
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {priceTypes.map((priceType) => (
                    <label
                      key={priceType.id}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--tm-hairline)] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                    >
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-indigo-600"
                        checked={form.priceColumns.includes(priceType.code)}
                        onChange={() => toggleFormValue('priceColumns', priceType.code)}
                      />
                      {resolveLocalized(priceType.title, locale, defaultContentLocale, priceType.code)}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          <fieldset className="space-y-2">
            <legend className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('pricingStatuses')}
            </legend>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
              {STATUS_KEYS.map((status) => (
                <label
                  key={status}
                  className="flex cursor-pointer items-center gap-2 rounded-md border border-[var(--tm-hairline)] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200"
                >
                  <input
                    type="checkbox"
                    className="h-3.5 w-3.5 accent-indigo-600"
                    checked={form.statuses.includes(status)}
                    onChange={() => toggleFormValue('statuses', status)}
                  />
                  {status === 'active'
                    ? t('productStatusActive')
                    : status === 'draft'
                      ? t('productStatusDraft')
                      : t('productStatusOut')}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </ResponsiveModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void deleteConfig()}
        title={t('pricingDeleteConfigTitle')}
        message={t('pricingDeleteConfigDesc')}
        confirmLabel={t('pricingDeleteConfig')}
        cancelLabel={t('cancel')}
        danger
      />
    </Page>
  );
}
