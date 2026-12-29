'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowUpDown,
  Barcode,
  Download,
  Edit3,
  Eye,
  FileJson,
  Image as ImageIcon,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { resolveInventoryCapabilities } from '@/lib/inventoryPolicy';
import type { InventoryPolicyConfig } from '@/lib/systemConfig';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { FloatingBulkBar } from '@/components/tm-ui/FloatingBulkBar';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page, type PageActiveFilter } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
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
const ProductFormWorkspace = dynamic(
  () => import('./products/ProductFormWorkspace').then((m) => m.ProductFormWorkspace),
  { ssr: false }
);
const ProductVariantsSlideover = dynamic(
  () => import('./products/ProductVariantsSlideover').then((m) => m.ProductVariantsSlideover),
  { ssr: false }
);

interface ProductsViewProps {
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  inventoryPolicy?: InventoryPolicyConfig;
  dbConnected: boolean;
  loading?: boolean;
  showToast: (msg: string) => void;
}

export function ProductsView({
  products,
  setProducts: setParentProducts,
  categories,
  defaultEditor,
  allowEditorSwitch,
  inventoryPolicy,
  dbConnected,
  loading = false,
  showToast,
}: ProductsViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const { isRoot, isAdminOrRoot, can } = useAuth();
  const invCaps = useMemo(
    () =>
      resolveInventoryCapabilities({
        policy: inventoryPolicy,
        isAdmin: isAdminOrRoot,
        canInventoryView: can('inventory', 'view'),
        canInventoryCreate: can('inventory', 'create'),
        canInventoryEdit: can('inventory', 'edit'),
        canInventoryDelete: can('inventory', 'delete'),
        canProductEdit: can('products', 'edit'),
      }),
    [inventoryPolicy, isAdminOrRoot, can]
  );
  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product'),
    [categories]
  );
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductItem['status']>('all');
  const [productTypeFilter, setProductTypeFilter] = useState<'all' | 'variable' | 'simple'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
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

  // Preview, Stock, Barcode & Variants Slideovers
  const [previewProduct, setPreviewProduct] = useState<ProductItem | null>(null);
  const [stockTarget, setStockTarget] = useState<ProductItem | null>(null);
  const [barcodeTarget, setBarcodeTarget] = useState<ProductItem | null>(null);
  const [variantsTarget, setVariantsTarget] = useState<ProductItem | null>(null);
  const [savingVariants, setSavingVariants] = useState(false);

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

  const handleSaveVariantsDirect = async (next: {
    productType: 'simple' | 'variable';
    options: ProductItem['options'];
    variants: ProductItem['variants'];
  }) => {
    if (!variantsTarget || savingVariants) return;
    setSavingVariants(true);
    try {
      const nextVariants = next.productType === 'variable' ? (next.variants ?? []) : [];
      const nextOptions = next.productType === 'variable' ? (next.options ?? []) : [];
      const nextStock =
        next.productType === 'variable' && nextVariants.length > 0
          ? nextVariants.reduce((sum, v) => sum + (v.stock || 0), 0)
          : variantsTarget.stock;
      const payload = {
        productType: next.productType,
        options: nextOptions,
        variants: nextVariants,
        stock: nextStock,
      };
      if (dbConnected) {
        const res = await apiFetch(`/api/products/${encodeURIComponent(variantsTarget.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          showToast(data?.error || t('errorGeneric'));
          return;
        }
        if (data?.item) {
          setProducts((prev) =>
            prev.map((p) => (p.id === variantsTarget.id ? data.item : p))
          );
          showToast(t('toastSavedProduct'));
          setVariantsTarget(null);
          return;
        }
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === variantsTarget.id ? { ...p, ...payload } : p))
      );
      showToast(t('toastSavedProduct'));
      setVariantsTarget(null);
    } finally {
      setSavingVariants(false);
    }
  };

  const productFilters = useMemo(
    () => ({
      status: statusFilter,
      productType: productTypeFilter,
      categoryId: categoryFilter,
    }),
    [statusFilter, productTypeFilter, categoryFilter]
  );
  const paginatedProducts = useServerPaginatedResource<ProductItem>({
    endpoint: '/api/products',
    enabled: dbConnected,
    fallbackItems: products,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: productFilters,
    sortKey,
    sortDir,
    accumulate: true,
  });

  const productAutocomplete = useSearchAutocomplete<ProductItem>({
    endpoint: '/api/products',
    enabled: dbConnected,
    query: search,
    submittedQuery: submittedSearch,
    filters: productFilters,
    limit: 8,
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
    const list = products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (productTypeFilter === 'variable' && (p.variants?.length ?? 0) === 0 && p.productType !== 'variable') {
        return false;
      }
      if (productTypeFilter === 'simple' && ((p.variants?.length ?? 0) > 0 || p.productType === 'variable')) {
        return false;
      }
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      return matchesSearch(search, p.sku, p.categoryName, ...Object.values(p.name));
    });
    return [...list].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'price') return (a.price - b.price) * dir;
      if (sortKey === 'stock') return (a.stock - b.stock) * dir;
      return a.updatedAt.localeCompare(b.updatedAt) * dir;
    });
  }, [
    dbConnected,
    paginatedProducts.items,
    products,
    search,
    statusFilter,
    productTypeFilter,
    categoryFilter,
    sortKey,
    sortDir,
  ]);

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

  const activeFilterChips = useMemo<PageActiveFilter[]>(() => {
    const chips: PageActiveFilter[] = [];
    if (statusFilter !== 'all') {
      chips.push({
        id: 'status',
        label: `${t('colStatus')}: ${statusMeta[statusFilter].text}`,
        onRemove: () => setStatusFilter('all'),
      });
    }
    if (productTypeFilter !== 'all') {
      chips.push({
        id: 'productType',
        label: `${t('prodTypeLabel')}: ${
          productTypeFilter === 'variable' ? t('prodTypeVariable') : t('prodTypeSimple')
        }`,
        onRemove: () => setProductTypeFilter('all'),
      });
    }
    if (categoryFilter !== 'all') {
      const cat = productCategories.find((c) => c.id === categoryFilter);
      const catLabel = cat
        ? resolveLocalized(cat.name, locale, defaultContentLocale)
        : categoryFilter;
      chips.push({
        id: 'category',
        label: `${t('colCategory')}: ${catLabel}`,
        onRemove: () => setCategoryFilter('all'),
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, productTypeFilter, categoryFilter, productCategories, locale, defaultContentLocale]);

  const resetAllFilters = () => {
    setStatusFilter('all');
    setProductTypeFilter('all');
    setCategoryFilter('all');
  };

  const previewIndex = useMemo(
    () => (previewProduct ? filtered.findIndex((p) => p.id === previewProduct.id) : -1),
    [previewProduct, filtered]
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
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setVariantsTarget(item);
                  }}
                  title={t('prodManageVariantsAction')}
                >
                  <StatusBadge label={`${item.variants.length} ${t('prodVariantsSuffix')}`} tone="accent" />
                </button>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <CopyableText
                value={item.sku}
                label={t('fieldSku')}
                revealOnHover
                textClassName="text-[11px]"
              />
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
      widthClass: 'w-44',
      render: (item) => {
        const varPrices = (item.variants ?? []).map((v) => v.price).filter((p) => p > 0);
        const minPrice = varPrices.length > 0 ? Math.min(...varPrices) : item.price;
        const maxPrice = varPrices.length > 0 ? Math.max(...varPrices) : item.price;
        const hasRange = varPrices.length > 1 && minPrice < maxPrice;
        return (
          <div>
            <div className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {hasRange
                ? `${formatVnd(minPrice, locale)} – ${formatVnd(maxPrice, locale)}`
                : formatVnd(minPrice, locale)}
            </div>
          {item.compareAtPrice > minPrice && !hasRange && (
            <div className="font-mono text-[11px] tabular-nums text-slate-400 line-through">
              {formatVnd(item.compareAtPrice, locale)}
            </div>
          )}
        </div>
        );
      },
    },
    ...(invCaps.trackingEnabled
      ? [
          {
            key: 'stock',
            label: t('colStock'),
            align: 'right' as const,
            sortable: true,
            widthClass: 'w-28',
            render: (item: ProductItem) => {
              if (item.manageStock === false) {
                return (
                  <span className="font-mono text-xs text-slate-400 dark:text-slate-500">
                    ∞
                  </span>
                );
              }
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
        ]
      : []),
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

  if (modalOpen) {
    return (
      <ProductFormWorkspace
        key={editing?.id ?? 'new'}
        editing={editing}
        categories={categories}
        defaultEditor={defaultEditor}
        allowEditorSwitch={allowEditorSwitch}
        inventoryPolicy={inventoryPolicy}
        dbConnected={dbConnected}
        onBack={() => {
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
    );
  }

  return (
    <Page
      title={t('productsTitle')}
      subtitle={t('productsSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected ? productAutocomplete.loading : false}
      searchSuggestions={(dbConnected ? productAutocomplete.items : filtered).slice(0, 8).map((p) => {
        const name = resolveLocalized(p.name, locale, defaultContentLocale) || p.sku;
        return {
          id: p.id,
          label: name,
          sublabel: [p.sku, p.categoryName].filter(Boolean).join(' · '),
          value: p.sku || name,
          meta: formatVnd(p.price, locale),
        };
      })}
      searchPlaceholder={t('productsSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filterPopover
      activeFilters={activeFilterChips}
      onResetFilters={resetAllFilters}
      filters={
        <div className="space-y-2.5">
          <div>
            <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('colStatus')}
            </p>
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

          <div>
            <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {t('prodTypeLabel')}
            </p>
            <AppSelect
              value={productTypeFilter}
              onValueChange={(v) => setProductTypeFilter(v as 'all' | 'variable' | 'simple')}
            >
              <option value="all">{t('filterAll')}</option>
              <option value="variable">{t('prodTypeVariable')}</option>
              <option value="simple">{t('prodTypeSimple')}</option>
            </AppSelect>
          </div>

          {productCategories.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('colCategory')}
              </p>
              <AppSelect value={categoryFilter} onValueChange={setCategoryFilter}>
                <option value="all">{t('filterAll')}</option>
                {productCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {resolveLocalized(c.name, locale, defaultContentLocale)}
                  </option>
                ))}
              </AppSelect>
            </div>
          )}
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {paginatedProducts.total} {t('recordsCount')}
        </span>
      }
      loading={loading || paginatedProducts.loading}
      fill
    >
      <FloatingBulkBar
        selectedCount={selectedIds.length}
        disabled={bulkRunning}
        onClear={() => {
          setSelectedIds([]);
          setBulkAction('');
        }}
      >
        <div className="w-48">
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
          <div className="w-44">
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
            <div className="w-36">
              <AppSelect
                value={bulkPriceMode}
                onValueChange={(v) => setBulkPriceMode(v as 'percent' | 'fixed')}
              >
                <option value="percent">{t('bulkPriceModePercent')}</option>
                <option value="fixed">{t('bulkPriceModeFixed')}</option>
              </AppSelect>
            </div>
            <div className="w-28">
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

        <Button
          size="sm"
          variant={bulkAction === 'delete' ? 'destructive' : 'default'}
          disabled={!canTriggerBulk || bulkRunning}
          onClick={() => setBulkConfirmOpen(true)}
          className="ml-auto"
        >
          {bulkRunning ? t('bulkProcessing') : t('bulkApplyBtn')}
        </Button>
      </FloatingBulkBar>

      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        loading={loading || (paginatedProducts.loading && filtered.length === 0)}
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
        isRowExpandable={(item) => Boolean(item.variants && item.variants.length > 0)}
        renderExpandedRow={(item) => {
          const itemVariants = item.variants ?? [];
          const visibleVariants = itemVariants.slice(0, 8);
          const remainingCount = itemVariants.length - visibleVariants.length;
          return (
            <div className="pl-7">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <Layers className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {itemVariants.length} {t('prodVariantsSuffix')}
                  </span>
                  {item.options && item.options.length > 0 && (
                    <span>· {item.options.map((o) => o.title).join(' / ')}</span>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setVariantsTarget(item)}
                  className="h-7"
                >
                  <Layers className="h-3 w-3" />
                  <span>{t('prodManageVariantsAction')}</span>
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                {visibleVariants.map((v) => (
                  <div
                    key={v.sku}
                    className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                        {v.label}
                      </p>
                      <CopyableText
                        value={v.sku}
                        label={t('fieldSku')}
                        revealOnHover
                        textClassName="text-[10px] text-slate-500 dark:text-slate-400"
                      />
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p className="text-[11px] font-medium text-slate-900 dark:text-slate-100">
                        {formatVnd(v.price, locale)}
                      </p>
                      {invCaps.trackingEnabled && (
                        <p
                          className={cn(
                            'text-[10px]',
                            item.manageStock === false
                              ? 'text-slate-400 dark:text-slate-500'
                              : v.stock === 0
                                ? 'text-rose-500 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          )}
                        >
                          {t('colStock')}: {item.manageStock === false ? '∞' : v.stock}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVariantsTarget(item)}
                  className="mt-2 text-[11px] text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  +{remainingCount} {t('prodVariantsSuffix')} →
                </button>
              )}
            </div>
          );
        }}
        rowActions={(item) => [
          {
            id: 'preview',
            label: t('prodQuickView'),
            icon: Eye,
            onSelect: () => setPreviewProduct(item),
          },
          {
            id: 'variants',
            label: t('prodManageVariantsAction'),
            icon: Layers,
            onSelect: () => setVariantsTarget(item),
          },
          ...(invCaps.canQuickAdjustStock && item.manageStock !== false
            ? [
                {
                  id: 'stock',
                  label: t('actionAdjustStock'),
                  icon: ArrowUpDown,
                  onSelect: () => setStockTarget(item),
                },
              ]
            : []),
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
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      setVariantsTarget(item);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        e.stopPropagation();
                        setVariantsTarget(item);
                      }
                    }}
                    title={t('prodManageVariantsAction')}
                    className="absolute top-2 left-2"
                  >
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
                    {(() => {
                      const vPrices = (item.variants ?? [])
                        .map((v) => v.price)
                        .filter((p) => p > 0);
                      const minP = vPrices.length > 0 ? Math.min(...vPrices) : item.price;
                      const maxP = vPrices.length > 0 ? Math.max(...vPrices) : item.price;
                      const hasRange = vPrices.length > 1 && minP < maxP;
                      return (
                        <>
                          <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                            {hasRange
                              ? `${formatVnd(minP, locale)} – ${formatVnd(maxP, locale)}`
                              : formatVnd(minP, locale)}
                          </span>
                          {!hasRange && item.compareAtPrice > minP && (
                            <span className="ml-1.5 font-mono text-[10px] text-slate-400 line-through">
                              {formatVnd(item.compareAtPrice, locale)}
                            </span>
                          )}
                        </>
                      );
                    })()}
                  </div>
                  {invCaps.trackingEnabled && (
                    <span
                      className={cn(
                        'font-mono tabular-nums',
                        item.manageStock === false
                          ? 'text-slate-400 dark:text-slate-500'
                          : item.stock === 0
                            ? 'text-red-600 dark:text-red-400'
                            : isLow
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {t('colStock')}: {item.manageStock === false ? '∞' : item.stock}
                    </span>
                  )}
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
          dbConnected={dbConnected}
          trackingEnabled={invCaps.trackingEnabled}
          canAdjustStock={invCaps.canQuickAdjustStock && previewProduct.manageStock !== false}
          navigation={
            previewIndex >= 0
              ? {
                  currentIndex: previewIndex,
                  total: filtered.length,
                  onPrev: () => {
                    if (previewIndex > 0) setPreviewProduct(filtered[previewIndex - 1]);
                  },
                  onNext: () => {
                    if (previewIndex < filtered.length - 1) {
                      setPreviewProduct(filtered[previewIndex + 1]);
                    }
                  },
                }
              : undefined
          }
          onClose={() => setPreviewProduct(null)}
          onBarcode={(p) => setBarcodeTarget(p)}
          onAdjustStock={(p) => setStockTarget(p)}
          onManageVariants={(p) => {
            setPreviewProduct(null);
            setVariantsTarget(p);
          }}
          onEdit={(p) => {
            setPreviewProduct(null);
            openEdit(p);
          }}
        />
      )}

      {stockTarget && invCaps.canQuickAdjustStock && stockTarget.manageStock !== false && (
        <ProductStockSlideover
          key={stockTarget.id}
          target={stockTarget}
          onClose={() => setStockTarget(null)}
          onApply={handleAdjustStock}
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

      {variantsTarget && (
        <ProductVariantsSlideover
          open={Boolean(variantsTarget)}
          onClose={() => setVariantsTarget(null)}
          productName={resolveLocalized(variantsTarget.name, locale, defaultContentLocale)}
          baseSku={variantsTarget.sku ?? ''}
          basePrice={variantsTarget.price ?? 0}
          baseCompareAtPrice={variantsTarget.compareAtPrice ?? 0}
          baseCostPrice={variantsTarget.costPrice ?? 0}
          baseStock={variantsTarget.stock ?? 0}
          baseThumbnail={variantsTarget.thumbnail ?? ''}
          productType={variantsTarget.productType ?? 'simple'}
          options={variantsTarget.options ?? []}
          variants={variantsTarget.variants ?? []}
          dbConnected={dbConnected}
          saving={savingVariants}
          onApply={handleSaveVariantsDirect}
          showToast={showToast}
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
