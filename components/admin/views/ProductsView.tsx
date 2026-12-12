'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowUpDown,
  Barcode,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import {
  formatVnd,
  type CategoryItem,
  type ProductItem,
} from '../types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

const ProductPreviewSlideover = dynamic(
  () => import('./products/ProductPreviewSlideover').then((m) => m.ProductPreviewSlideover),
  { ssr: false }
);
const ProductStockSlideover = dynamic(
  () => import('./products/ProductStockSlideover').then((m) => m.ProductStockSlideover),
  { ssr: false }
);
const ProductImportModal = dynamic(
  () => import('./products/ProductImportModal').then((m) => m.ProductImportModal),
  { ssr: false }
);
const ProductBarcodeSlideover = dynamic(
  () => import('./products/ProductBarcodeSlideover').then((m) => m.ProductBarcodeSlideover),
  { ssr: false }
);
const ProductFormModal = dynamic(
  () => import('./products/ProductFormModal').then((m) => m.ProductFormModal),
  { ssr: false }
);

interface ProductsViewProps {
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function ProductsView({
  products,
  setProducts: setParentProducts,
  categories,
  defaultEditor,
  allowEditorSwitch,
  dbConnected,
  showToast,
}: ProductsViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const { isRoot } = useAuth();
  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product'),
    [categories]
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Bulk selection & batch action state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkAction, setBulkAction] = useState<
    '' | 'active' | 'draft' | 'out_of_stock' | 'category' | 'price' | 'delete'
  >('');
  const [bulkCategoryId, setBulkCategoryId] = useState('');
  const [bulkPriceMode, setBulkPriceMode] = useState<'percent' | 'fixed'>('percent');
  const [bulkPriceDelta, setBulkPriceDelta] = useState<string>('10');
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);

  // Preview, Stock & Barcode Label Slideovers
  const [previewProduct, setPreviewProduct] = useState<ProductItem | null>(null);
  const [stockTarget, setStockTarget] = useState<ProductItem | null>(null);
  const [barcodeTarget, setBarcodeTarget] = useState<ProductItem | null>(null);

  // Create/Edit Modal & Delete Confirmation
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductItem | null>(null);

  // Bulk CSV Import Modal
  const [importOpen, setImportOpen] = useState(false);

  const statusMeta: Record<ProductItem['status'], { text: string; color: string }> = {
    active: { text: t('productStatusActive'), color: 'text-emerald-600 dark:text-emerald-400' },
    draft: { text: t('productStatusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    out_of_stock: { text: t('productStatusOut'), color: 'text-red-600 dark:text-red-400' },
  };

  const openCreate = () => {
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = (item: ProductItem) => {
    setPreviewProduct(null);
    setEditing(item);
    setModalOpen(true);
  };

  const handleAdjustStock = async (target: ProductItem, stockDelta: number) => {
    if (stockDelta === 0) return;
    const nextStock = target.stock + stockDelta;
    if (nextStock < 0) {
      showToast(t('toastInsufficientStock'));
      return;
    }

    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/products/${encodeURIComponent(target.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stockDelta }),
        });
        if (res.status === 409) {
          showToast(t('toastInsufficientStock'));
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setProducts((prev) => prev.map((p) => (p.id === target.id ? data.item : p)));
            showToast(t('toastAdjustedStock'));
            setStockTarget(null);
            return;
          }
        }
      } catch {
        // Fall back locally
      }
    }

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== target.id) return p;
        const computedStatus: ProductItem['status'] =
          nextStock === 0 && p.status === 'active'
            ? 'out_of_stock'
            : nextStock > 0 && p.status === 'out_of_stock'
              ? 'active'
              : p.status;
        return { ...p, stock: nextStock, status: computedStatus, updatedAt: '25/11/2026' };
      })
    );
    showToast(t('toastAdjustedStock'));
    setStockTarget(null);
  };

  const productFilters = useMemo(() => ({ status: statusFilter }), [statusFilter]);
  const paginatedProducts = useServerPaginatedResource<ProductItem>({
    endpoint: '/api/products',
    enabled: dbConnected,
    fallbackItems: products,
    defaultLimit: 50,
    query: search,
    filters: productFilters,
    sortKey,
    sortDir,
    accumulate: true,
  });

  const { setItems: setPaginatedProductItems } = paginatedProducts;
  const setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>> = useCallback(
    (updater) => {
      setParentProducts(updater);
      setPaginatedProductItems(updater);
    },
    [setParentProducts, setPaginatedProductItems]
  );

  const filtered = useMemo(() => {
    if (dbConnected) return paginatedProducts.items;
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        Object.values(p.name).some((v) => v.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'price') return (a.price - b.price) * dir;
      if (sortKey === 'stock') return (a.stock - b.stock) * dir;
      return a.updatedAt.localeCompare(b.updatedAt) * dir;
    });
  }, [dbConnected, paginatedProducts.items, products, search, statusFilter, sortKey, sortDir]);

  const handleSort = (key: string) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-product',
        label: t('actionCreateProduct'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'import-products-csv',
        label: t('actionImportCsv'),
        icon: Upload,
        onSelect: () => setImportOpen(true),
      },
      {
        id: 'export-products-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-products.csv',
            [
              'SKU',
              t('colProduct'),
              t('colCategory'),
              t('colPrice'),
              t('colStock'),
              t('colStatus'),
            ],
            filtered.map((p) => [
              p.sku,
              resolveLocalized(p.name, locale, defaultContentLocale),
              p.categoryName,
              p.price,
              p.stock,
              statusMeta[p.status].text,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-products-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-products.json', {
            format: 'tm-admin-products',
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, defaultEditor, filtered]
  );

  const filterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'active', label: t('productStatusActive'), onSelect: () => setStatusFilter('active') },
      { id: 'draft', label: t('productStatusDraft'), onSelect: () => setStatusFilter('draft') },
      {
        id: 'out_of_stock',
        label: t('productStatusOut'),
        onSelect: () => setStatusFilter('out_of_stock'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<ProductItem>[] = [
    {
      key: 'name',
      label: t('colProduct'),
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
                  ? [
                      item.thumbnail,
                      ...(item.gallery ?? []).filter((g) => g !== item.thumbnail),
                    ]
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
    {
      key: 'price',
      label: t('colPrice'),
      align: 'right',
      sortable: true,
      widthClass: 'w-36',
      render: (item) => (
        <div>
          <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
            {formatVnd(item.price, locale)}
          </div>
          {item.compareAtPrice > item.price && (
            <div className="text-[11px] text-slate-400 line-through">
              {formatVnd(item.compareAtPrice, locale)}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'stock',
      label: t('colStock'),
      align: 'right',
      sortable: true,
      widthClass: 'w-28',
      render: (item) => {
        const isLow = item.stock > 0 && item.stock <= item.lowStockThreshold;
        return (
          <div className="text-xs">
            <span
              className={cn(
                'font-medium',
                item.stock === 0
                  ? 'text-red-600 dark:text-red-400'
                  : isLow
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-800 dark:text-slate-200'
              )}
            >
              {item.stock}
            </span>
            {isLow && (
              <span className="ml-1.5 font-sans text-[11px] text-amber-600 dark:text-amber-400">
                · {t('lowStockBadge')}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-28',
      render: (item) => (
        <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
          {statusMeta[item.status].text}
        </span>
      ),
    },
    {
      key: 'updatedAt',
      label: t('colUpdated'),
      align: 'right',
      sortable: true,
      widthClass: 'w-28',
      render: (item) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">{item.updatedAt}</span>
      ),
    },
  ];

  const activeFilterLabel =
    statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text;

  const canTriggerBulk =
    selectedIds.length > 0 &&
    Boolean(bulkAction) &&
    (bulkAction !== 'category' || Boolean(bulkCategoryId)) &&
    (bulkAction !== 'price' || (bulkPriceDelta.trim() !== '' && Number.isFinite(Number(bulkPriceDelta))));

  const handleExecuteBulkProducts = async () => {
    if (!canTriggerBulk || bulkRunning) return;
    setBulkRunning(true);
    try {
      let body: Record<string, unknown>;
      if (bulkAction === 'active' || bulkAction === 'draft' || bulkAction === 'out_of_stock') {
        body = { action: 'set_status', ids: selectedIds, status: bulkAction };
      } else if (bulkAction === 'category') {
        const matchedCat = productCategories.find((c) => c.id === bulkCategoryId);
        const catName = matchedCat
          ? resolveLocalized(matchedCat.name, defaultContentLocale, defaultContentLocale)
          : '';
        body = {
          action: 'set_category',
          ids: selectedIds,
          categoryId: bulkCategoryId,
          categoryName: catName,
        };
      } else if (bulkAction === 'price') {
        body = {
          action: 'adjust_price',
          ids: selectedIds,
          mode: bulkPriceMode,
          delta: Number(bulkPriceDelta),
        };
      } else {
        body = { action: 'delete', ids: selectedIds };
      }

      if (dbConnected) {
        const res = await apiFetch('/api/products/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          showToast(data?.error || t('bulkToastFailed'));
          return;
        }
        if (bulkAction === 'delete') {
          const removed = new Set<string>(Array.isArray(data.deletedIds) ? data.deletedIds : selectedIds);
          setProducts((prev) => prev.filter((p) => !removed.has(p.id)));
        } else if (Array.isArray(data.items)) {
          const updatedMap = new Map<string, ProductItem>(
            (data.items as ProductItem[]).map((item) => [item.id, item])
          );
          setProducts((prev) => prev.map((p) => updatedMap.get(p.id) ?? p));
        }
      } else {
        const idSet = new Set(selectedIds);
        if (bulkAction === 'delete') {
          setProducts((prev) => prev.filter((p) => !idSet.has(p.id)));
        } else if (bulkAction === 'active' || bulkAction === 'draft' || bulkAction === 'out_of_stock') {
          setProducts((prev) => prev.map((p) => (idSet.has(p.id) ? { ...p, status: bulkAction } : p)));
        } else if (bulkAction === 'category') {
          const matchedCat = productCategories.find((c) => c.id === bulkCategoryId);
          const catName = matchedCat
            ? resolveLocalized(matchedCat.name, defaultContentLocale, defaultContentLocale)
            : '';
          setProducts((prev) =>
            prev.map((p) =>
              idSet.has(p.id) ? { ...p, categoryId: bulkCategoryId, categoryName: catName } : p
            )
          );
        } else if (bulkAction === 'price') {
          const delta = Number(bulkPriceDelta);
          setProducts((prev) =>
            prev.map((p) => {
              if (!idSet.has(p.id)) return p;
              const raw = bulkPriceMode === 'percent' ? p.price * (1 + delta / 100) : p.price + delta;
              return { ...p, price: Math.max(0, Math.round(raw)) };
            })
          );
        }
      }

      showToast(`${t('bulkToastSuccess')} (${selectedIds.length})`);
      setSelectedIds([]);
      setBulkAction('');
    } catch {
      showToast(t('bulkToastFailed'));
    } finally {
      setBulkRunning(false);
    }
  };

  return (
    <Page
      title={t('productsTitle')}
      subtitle={t('productsSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('productsSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={filterActions}
          align="left"
          sheetTitle={t('colStatus')}
          widthClass="w-44"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {t('colStatus')}: {activeFilterLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {paginatedProducts.total} {t('recordsCount')}
        </span>
      }
      loading={paginatedProducts.loading}
      fill
    >
      {selectedIds.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-md border border-indigo-500/30 bg-indigo-500/[0.06] px-3 py-2 text-xs dark:bg-indigo-500/[0.1]">
          <span className="font-mono font-medium tabular-nums text-indigo-700 dark:text-indigo-300">
            {t('bulkSelectedPrefix')}: {selectedIds.length}
          </span>
          <div className="w-52">
            <AppSelect
              value={bulkAction}
              onValueChange={(v) =>
                setBulkAction(
                  v as '' | 'active' | 'draft' | 'out_of_stock' | 'category' | 'price' | 'delete'
                )
              }
            >
              <option value="">{t('bulkProductActionPlaceholder')}</option>
              <option value="active">{t('bulkProductSetActive')}</option>
              <option value="draft">{t('bulkProductSetDraft')}</option>
              <option value="out_of_stock">{t('bulkProductSetOutOfStock')}</option>
              {productCategories.length > 0 && (
                <option value="category">{t('bulkProductSetCategory')}</option>
              )}
              <option value="price">{t('bulkProductAdjustPrice')}</option>
              {isRoot && <option value="delete">{t('bulkProductDelete')}</option>}
            </AppSelect>
          </div>

          {bulkAction === 'category' && (
            <div className="w-48">
              <AppSelect value={bulkCategoryId} onValueChange={setBulkCategoryId}>
                <option value="">{t('fieldCategory')}...</option>
                {productCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {resolveLocalized(c.name, locale, defaultContentLocale)}
                  </option>
                ))}
              </AppSelect>
            </div>
          )}

          {bulkAction === 'price' && (
            <>
              <div className="w-40">
                <AppSelect
                  value={bulkPriceMode}
                  onValueChange={(v) => setBulkPriceMode(v as 'percent' | 'fixed')}
                >
                  <option value="percent">{t('bulkPriceModePercent')}</option>
                  <option value="fixed">{t('bulkPriceModeFixed')}</option>
                </AppSelect>
              </div>
              <div className="w-32">
                <AppInput
                  type="number"
                  value={bulkPriceDelta}
                  onChange={(e) => setBulkPriceDelta(e.target.value)}
                  placeholder={t('bulkPriceDeltaPlaceholder')}
                  className="h-8 font-mono text-xs tabular-nums"
                />
              </div>
            </>
          )}

          <div className="ml-auto flex items-center gap-1.5">
            <Button
              size="sm"
              variant={bulkAction === 'delete' ? 'destructive' : 'default'}
              disabled={!canTriggerBulk || bulkRunning}
              onClick={() => setBulkConfirmOpen(true)}
            >
              {bulkRunning ? t('bulkProcessing') : t('bulkApplyBtn')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={bulkRunning}
              onClick={() => {
                setSelectedIds([]);
                setBulkAction('');
              }}
            >
              {t('bulkClearBtn')}
            </Button>
          </div>
        </div>
      )}

      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        loading={paginatedProducts.loading && filtered.length === 0}
        scrollable
        hasMore={dbConnected && paginatedProducts.hasMore}
        loadingMore={paginatedProducts.loadingMore}
        onLoadMore={paginatedProducts.loadMore}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(item) => setPreviewProduct(item)}
        rowActions={(item) => [
          {
            id: 'preview',
            label: t('prodQuickView'),
            icon: Eye,
            onSelect: () => setPreviewProduct(item),
          },
          {
            id: 'stock',
            label: t('actionAdjustStock'),
            icon: ArrowUpDown,
            onSelect: () => setStockTarget(item),
          },
          {
            id: 'barcode',
            label: t('actionBarcodeLabel'),
            icon: Barcode,
            onSelect: () => setBarcodeTarget(item),
          },
          {
            id: 'edit',
            label: t('actionEdit'),
            icon: Edit3,
            onSelect: () => openEdit(item),
          },
          {
            id: 'delete',
            label: t('deleteConfirmBtn'),
            icon: Trash2,
            tone: 'danger',
            onSelect: () => setDeleteTarget(item),
          },
        ]}
        renderCard={(item, actionsMenu) => {
          const isLow = item.stock > 0 && item.stock <= item.lowStockThreshold;
          const plainDescription = resolveLocalized(item.description, locale, defaultContentLocale)
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          return (
            <article className="glass-panel flex h-full flex-col justify-between overflow-hidden">
              <button
                type="button"
                onClick={() => setPreviewProduct(item)}
                className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden bg-slate-100 dark:bg-white/[0.04]"
              >
                <SmartImage
                  src={item.thumbnail}
                  alt={resolveLocalized(item.name, locale, defaultContentLocale)}
                  preset="card"
                  fit="cover"
                  containerClassName="h-full w-full"
                  fallbackIcon={<ImageIcon className="h-7 w-7 text-slate-300 dark:text-slate-600" />}
                />
                {item.variants && item.variants.length > 0 && (
                  <span className="absolute top-2 left-2">
                    <StatusBadge
                      label={`${item.variants.length} ${t('prodVariantsSuffix')}`}
                      tone="accent"
                    />
                  </span>
                )}
              </button>
              <div className="flex flex-1 flex-col justify-between p-4">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewProduct(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <h3 className="line-clamp-2 text-xs font-medium text-slate-900 dark:text-slate-100">
                      {resolveLocalized(item.name, locale, defaultContentLocale)}
                    </h3>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {item.sku} · {item.categoryName}
                    </p>
                    {plainDescription && (
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-400 dark:text-slate-500">
                        {plainDescription}
                      </p>
                    )}
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>

                {(item.tags ?? []).filter(Boolean).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(item.tags ?? []).filter(Boolean).slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-slate-200/80 px-2 py-0.5 text-[10px] text-slate-500 dark:border-white/10 dark:text-slate-400"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                  <div>
                    <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(item.price, locale)}
                    </span>
                    {item.compareAtPrice > item.price && (
                      <span className="ml-1.5 font-mono text-[10px] text-slate-400 line-through">
                        {formatVnd(item.compareAtPrice, locale)}
                      </span>
                    )}
                  </div>
                  <span
                    className={cn(
                      'font-mono tabular-nums',
                      item.stock === 0
                        ? 'text-red-600 dark:text-red-400'
                        : isLow
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {t('colStock')}: {item.stock}
                  </span>
                </div>
              </div>
            </article>
          );
        }}
      />

      {previewProduct && (
        <ProductPreviewSlideover
          product={previewProduct}
          statusLabel={statusMeta[previewProduct.status].text}
          onClose={() => setPreviewProduct(null)}
          onBarcode={(p) => setBarcodeTarget(p)}
          onAdjustStock={(p) => setStockTarget(p)}
          onEdit={(p) => {
            setPreviewProduct(null);
            openEdit(p);
          }}
        />
      )}

      {stockTarget && (
        <ProductStockSlideover
          key={stockTarget.id}
          target={stockTarget}
          onClose={() => setStockTarget(null)}
          onApply={handleAdjustStock}
        />
      )}

      {modalOpen && (
        <ProductFormModal
          key={editing?.id ?? 'new'}
          open={modalOpen}
          editing={editing}
          categories={categories}
          defaultEditor={defaultEditor}
          allowEditorSwitch={allowEditorSwitch}
          dbConnected={dbConnected}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
          onSaved={(saved, isEdit) => {
            if (isEdit) {
              setProducts((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
            } else {
              setProducts((prev) => [saved, ...prev]);
            }
          }}
          showToast={showToast}
        />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setProducts((prev) => prev.filter((p) => p.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          showToast(t('toastDeletedProduct'));
          setDeleteTarget(null);
        }}
        title={t('deleteProductConfirmTitle')}
        message={
          deleteTarget ? resolveLocalized(deleteTarget.name, locale, defaultContentLocale) : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      {importOpen && (
        <ProductImportModal
          open={importOpen}
          categories={categories}
          defaultEditor={defaultEditor}
          dbConnected={dbConnected}
          onClose={() => setImportOpen(false)}
          onImported={(created) => setProducts((prev) => [...created, ...prev])}
          showToast={showToast}
        />
      )}

      {barcodeTarget && (
        <ProductBarcodeSlideover
          key={barcodeTarget.id}
          target={barcodeTarget}
          onClose={() => setBarcodeTarget(null)}
        />
      )}

      <ConfirmModal
        open={bulkConfirmOpen}
        onClose={() => setBulkConfirmOpen(false)}
        onConfirm={() => {
          setBulkConfirmOpen(false);
          void handleExecuteBulkProducts();
        }}
        variant={bulkAction === 'delete' ? 'danger' : 'warning'}
        icon={bulkAction === 'delete' ? Trash2 : Layers}
        title={`${t('bulkConfirmTitle')} (${selectedIds.length})`}
        message={
          bulkAction === 'delete'
            ? t('bulkConfirmDeleteProductsDesc')
            : t('bulkConfirmProductsDesc')
        }
        danger={bulkAction === 'delete'}
      />
    </Page>
  );
}
