'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Barcode,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  PackagePlus,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { encodeCode39Bars } from '@/lib/barcode';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { parseProductImportText, SAMPLE_PRODUCTS_JSON } from '@/lib/csvImport';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import {
  formatVnd,
  slugifyText,
  type CategoryItem,
  type ProductItem,
} from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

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
  setProducts,
  categories,
  defaultEditor,
  allowEditorSwitch,
  dbConnected,
  showToast,
}: ProductsViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Preview, Stock & Barcode Label Slideovers
  const [previewProduct, setPreviewProduct] = useState<ProductItem | null>(null);
  const [stockTarget, setStockTarget] = useState<ProductItem | null>(null);
  const [stockDelta, setStockDelta] = useState<number>(10);
  const [barcodeTarget, setBarcodeTarget] = useState<ProductItem | null>(null);
  const [labelCopies, setLabelCopies] = useState<number>(4);
  const [labelShowPrice, setLabelShowPrice] = useState<boolean>(true);
  const [labelShowSku, setLabelShowSku] = useState<boolean>(true);

  const barcodeBars = useMemo(
    () => (barcodeTarget ? encodeCode39Bars(barcodeTarget.sku) : []),
    [barcodeTarget]
  );

  // Full Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [draftSku, setDraftSku] = useState('');
  const [draftName, setDraftName] = useState<LocalizedText>({});
  const [draftSlug, setDraftSlug] = useState<LocalizedText>({});
  const [draftDesc, setDraftDesc] = useState<LocalizedText>({});
  const [draftCategoryId, setDraftCategoryId] = useState('');
  const [draftPrice, setDraftPrice] = useState<number>(0);
  const [draftComparePrice, setDraftComparePrice] = useState<number>(0);
  const [draftStock, setDraftStock] = useState<number>(0);
  const [draftLowStock, setDraftLowStock] = useState<number>(10);
  const [draftStatus, setDraftStatus] = useState<ProductItem['status']>('active');
  const [draftEngine, setDraftEngine] = useState<EditorEngine>(defaultEditor);
  const [deleteTarget, setDeleteTarget] = useState<ProductItem | null>(null);

  // Bulk CSV Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [csvRaw, setCsvRaw] = useState('');
  const [importingCsv, setImportingCsv] = useState(false);

  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product'),
    [categories]
  );

  const parsedImport = useMemo(() => parseProductImportText(csvRaw), [csvRaw]);
  const parsedCsvRows = parsedImport.rows;
  const detectedFormat = parsedImport.format;
  const validCsvRows = useMemo(
    () => parsedCsvRows.filter((r) => r.valid),
    [parsedCsvRows]
  );
  const errorCsvRows = useMemo(
    () => parsedCsvRows.filter((r) => !r.valid),
    [parsedCsvRows]
  );

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvRaw(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    downloadCsv(
      'tm-products-template.csv',
      ['SKU', 'Tên sản phẩm (VI)', 'Product Name (EN)', 'Giá bán', 'Tồn kho', 'Ngưỡng tồn thấp'],
      [
        ['ST-201', 'Máy in mã vạch nhiệt XPrinter XP-365B', 'XPrinter XP-365B Barcode Printer', 1450000, 18, 5],
        ['ST-202', 'Két đựng tiền thu ngân 5 ngăn thép', '5-Slot Steel Cash Drawer', 890000, 24, 6],
      ]
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleDownloadJsonTemplate = () => {
    downloadJson('tm-products-template.json', SAMPLE_PRODUCTS_JSON);
    showToast(t('toastJsonDownloaded'));
  };

  const handleConfirmCsvImport = async () => {
    if (validCsvRows.length === 0 || importingCsv) return;
    setImportingCsv(true);

    const defaultCat = productCategories[0];
    const defaultCatId = defaultCat?.id ?? '';
    const defaultCatName = defaultCat
      ? resolveLocalized(defaultCat.name, defaultContentLocale, defaultContentLocale)
      : '';

    const createdItems: ProductItem[] = [];
    const batchKey = new Date().getTime();

    for (const row of validCsvRows) {
      const payload = {
        sku: row.sku,
        name: { vi: row.nameVi, en: row.nameEn },
        slug: { vi: slugifyText(row.nameVi), en: slugifyText(row.nameEn) },
        description: { vi: '', en: '' },
        categoryId: defaultCatId,
        categoryName: defaultCatName,
        price: row.price,
        compareAtPrice: 0,
        stock: row.stock,
        lowStockThreshold: row.lowStockThreshold,
        status: (row.stock > 0 ? 'active' : 'out_of_stock') as ProductItem['status'],
        editorPreference: defaultEditor,
      };

      let savedFromApi: ProductItem | null = null;
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) savedFromApi = data.item;
          }
        } catch {
          // Fall back locally per row
        }
      }

      createdItems.push(
        savedFromApi ?? {
          id: `prod-csv-${batchKey}-${row.rowNumber}`,
          ...payload,
          updatedAt: '25/11/2026',
        }
      );
    }

    setProducts((prev) => [...createdItems, ...prev]);
    setImportingCsv(false);
    setCsvRaw('');
    setImportOpen(false);
    showToast(`${t('toastImportedProducts')} (${createdItems.length})`);
  };

  const statusMeta: Record<ProductItem['status'], { text: string; color: string }> = {
    active: { text: t('productStatusActive'), color: 'text-emerald-600 dark:text-emerald-400' },
    draft: { text: t('productStatusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    out_of_stock: { text: t('productStatusOut'), color: 'text-red-600 dark:text-red-400' },
  };

  const openCreate = () => {
    setEditing(null);
    setEditLocale(defaultContentLocale);
    setDraftSku(`ST-${String(Math.floor(100 + Math.random() * 900))}`);
    setDraftName({ [defaultContentLocale]: '' });
    setDraftSlug({ [defaultContentLocale]: '' });
    setDraftDesc({ [defaultContentLocale]: '' });
    setDraftCategoryId(productCategories[0]?.id ?? '');
    setDraftPrice(0);
    setDraftComparePrice(0);
    setDraftStock(10);
    setDraftLowStock(5);
    setDraftStatus('active');
    setDraftEngine(defaultEditor);
    setModalOpen(true);
  };

  const openEdit = (item: ProductItem) => {
    setPreviewProduct(null);
    setEditing(item);
    setEditLocale(
      enabledLanguages.some((l) => l.code === locale) ? locale : defaultContentLocale
    );
    setDraftSku(item.sku);
    setDraftName({ ...item.name });
    setDraftSlug({ ...item.slug });
    setDraftDesc({ ...item.description });
    setDraftCategoryId(item.categoryId);
    setDraftPrice(item.price);
    setDraftComparePrice(item.compareAtPrice);
    setDraftStock(item.stock);
    setDraftLowStock(item.lowStockThreshold);
    setDraftStatus(item.status);
    setDraftEngine(item.editorPreference);
    setModalOpen(true);
  };

  const handleSave = async () => {
    const nextName: LocalizedText = { ...draftName };
    const nextSlug: LocalizedText = { ...draftSlug };
    const nextDesc: LocalizedText = { ...draftDesc };
    if (!Object.values(nextName).some((v) => v.trim())) {
      nextName[defaultContentLocale] = locale === 'vi' ? 'Sản phẩm mới' : 'New product';
    }
    for (const lang of enabledLanguages) {
      const n = nextName[lang.code]?.trim();
      if (n && !nextSlug[lang.code]?.trim()) {
        nextSlug[lang.code] = slugifyText(n);
      }
    }

    const matchedCat = productCategories.find((c) => c.id === draftCategoryId);
    const categoryName = matchedCat
      ? resolveLocalized(matchedCat.name, defaultContentLocale, defaultContentLocale)
      : '';

    const computedStatus: ProductItem['status'] =
      draftStock <= 0 && draftStatus === 'active' ? 'out_of_stock' : draftStatus;

    const payload = {
      sku: draftSku.trim().toUpperCase() || `ST-${Date.now().toString().slice(-4)}`,
      name: nextName,
      slug: nextSlug,
      description: nextDesc,
      categoryId: draftCategoryId,
      categoryName,
      price: Math.max(0, Math.round(draftPrice)),
      compareAtPrice: Math.max(0, Math.round(draftComparePrice)),
      stock: Math.max(0, Math.round(draftStock)),
      lowStockThreshold: Math.max(0, Math.round(draftLowStock)),
      status: computedStatus,
      editorPreference: draftEngine,
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/products/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setProducts((prev) => prev.map((p) => (p.id === editing.id ? data.item : p)));
              showToast(t('toastSavedProduct'));
              setModalOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setProducts((prev) =>
        prev.map((p) =>
          p.id === editing.id ? { ...p, ...payload, updatedAt: '25/11/2026' } : p
        )
      );
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setProducts((prev) => [data.item, ...prev]);
              showToast(t('toastSavedProduct'));
              setModalOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setProducts((prev) => [
        { id: `prod-${Date.now()}`, ...payload, updatedAt: '25/11/2026' },
        ...prev,
      ]);
    }

    showToast(t('toastSavedProduct'));
    setModalOpen(false);
  };

  const handleAdjustStock = async () => {
    if (!stockTarget || stockDelta === 0) return;
    const nextStock = stockTarget.stock + stockDelta;
    if (nextStock < 0) {
      showToast(t('toastInsufficientStock'));
      return;
    }

    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/products/${encodeURIComponent(stockTarget.id)}`, {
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
            setProducts((prev) => prev.map((p) => (p.id === stockTarget.id ? data.item : p)));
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
        if (p.id !== stockTarget.id) return p;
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

  const filtered = useMemo(() => {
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
  }, [products, search, statusFilter, sortKey, sortDir]);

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
        onSelect: () => {
          setCsvRaw('');
          setImportOpen(true);
        },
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
    [locale, defaultEditor, productCategories.length, filtered]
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
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {resolveLocalized(item.name, locale, defaultContentLocale)}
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/85 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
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
          {filtered.length} / {products.length} {t('recordsCount')}
        </span>
      }
    >
      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(item) => setPreviewProduct(item)}
        rowActions={(item) => [
          {
            id: 'preview',
            label: locale === 'vi' ? 'Xem nhanh' : 'Quick view',
            icon: Eye,
            onSelect: () => setPreviewProduct(item),
          },
          {
            id: 'stock',
            label: t('actionAdjustStock'),
            icon: ArrowUpDown,
            onSelect: () => {
              setStockTarget(item);
              setStockDelta(10);
            },
          },
          {
            id: 'barcode',
            label: t('actionBarcodeLabel'),
            icon: Barcode,
            onSelect: () => {
              setBarcodeTarget(item);
              setLabelCopies(4);
            },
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
          return (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewProduct(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <h3 className="font-display line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {resolveLocalized(item.name, locale, defaultContentLocale)}
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {item.sku} · {item.categoryName}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {formatVnd(item.price, locale)}
                </span>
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
            </article>
          );
        }}
      />

      {/* Quick View Slideover */}
      <ResponsiveSlideover
        open={Boolean(previewProduct)}
        onClose={() => setPreviewProduct(null)}
        title={
          previewProduct
            ? resolveLocalized(previewProduct.name, locale, defaultContentLocale)
            : ''
        }
        description={
          previewProduct
            ? `${previewProduct.sku} · ${statusMeta[previewProduct.status].text}`
            : undefined
        }
        size="md"
        footer={
          previewProduct && (
            <>
              <button
                type="button"
                onClick={() => {
                  const p = previewProduct;
                  setPreviewProduct(null);
                  setBarcodeTarget(p);
                  setLabelCopies(4);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
              >
                <Barcode className="h-3.5 w-3.5" />
                <span>{t('actionBarcodeLabel')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = previewProduct;
                  setPreviewProduct(null);
                  setStockTarget(p);
                  setStockDelta(10);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                <span>{t('actionAdjustStock')}</span>
              </button>
              <button
                type="button"
                onClick={() => openEdit(previewProduct)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('actionEdit')}</span>
              </button>
            </>
          )
        }
      >
        {previewProduct && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-white/[0.02]">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('colPrice')}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(previewProduct.price, locale)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t('colStock')}</p>
                <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-white">
                  {previewProduct.stock}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('fieldDescription')} ({locale.toUpperCase()})
              </h4>
              <div
                className="tm-editor-prose rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-200"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRichHtml(
                    resolveLocalized(
                      previewProduct.description,
                      locale,
                      defaultContentLocale,
                      `<p>${t('missingTranslationHint')}</p>`
                    )
                  ),
                }}
              />
            </div>
          </div>
        )}
      </ResponsiveSlideover>

      {/* Quick Stock Adjustment Slideover */}
      <ResponsiveSlideover
        open={Boolean(stockTarget)}
        onClose={() => setStockTarget(null)}
        title={t('stockAdjustTitle')}
        description={t('stockAdjustDesc')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setStockTarget(null)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleAdjustStock()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('stockApplyBtn')}
            </button>
          </>
        }
      >
        {stockTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-white/10">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {resolveLocalized(stockTarget.name, locale, defaultContentLocale)}
              </p>
              <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
                {stockTarget.sku} · {t('stockCurrent')}: {stockTarget.stock}
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[-5, -1, 10, 50].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStockDelta(preset)}
                  className={cn(
                    'h-9 rounded-lg border font-mono text-xs font-medium transition-colors',
                    stockDelta === preset
                      ? 'border-indigo-500 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5'
                  )}
                >
                  {preset > 0 ? `+${preset}` : preset}
                </button>
              ))}
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('stockDeltaLabel')}
              </span>
              <AppInput
                type="number"
                value={stockDelta}
                onChange={(e) => setStockDelta(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>
        )}
      </ResponsiveSlideover>

      {/* Full Multi-Language Product Editor Modal */}
      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('editProduct') : t('createProduct')}
        description={t('productModalDesc')}
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('close')}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.025]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('editingLocaleHint')}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {enabledLanguages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setEditLocale(lang.code)}
                  className={cn(
                    'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                    editLocale === lang.code
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/12'
                  )}
                >
                  <span>{lang.nativeName}</span>
                  <span className="font-mono text-[10px] opacity-80">
                    {draftName[lang.code]?.trim() ? '✓' : '—'}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldProductName')} ({editLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftName[editLocale] ?? ''}
                onChange={(e) =>
                  setDraftName((prev) => ({ ...prev, [editLocale]: e.target.value }))
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldSku')}
              </span>
              <AppInput
                type="text"
                value={draftSku}
                onChange={(e) => setDraftSku(e.target.value.toUpperCase())}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPrice')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftPrice}
                onChange={(e) => setDraftPrice(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldComparePrice')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftComparePrice}
                onChange={(e) => setDraftComparePrice(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldCategory')}
              </span>
              <AppSelect
                value={draftCategoryId}
                onChange={(e) => setDraftCategoryId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="">—</option>
                {productCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {resolveLocalized(c.name, locale, defaultContentLocale)}
                  </option>
                ))}
              </AppSelect>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldStock')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftStock}
                onChange={(e) => setDraftStock(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldLowStock')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftLowStock}
                onChange={(e) => setDraftLowStock(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldStatus')}
              </span>
              <AppSelect
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as ProductItem['status'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="active">{t('productStatusActive')}</option>
                <option value="draft">{t('productStatusDraft')}</option>
                <option value="out_of_stock">{t('productStatusOut')}</option>
              </AppSelect>
            </label>
          </div>

          <RichTextEditor
            key={editLocale}
            value={draftDesc[editLocale] ?? ''}
            onChange={(html) => setDraftDesc((prev) => ({ ...prev, [editLocale]: html }))}
            engine={draftEngine}
            onEngineChange={setDraftEngine}
            allowEngineSwitch={allowEditorSwitch}
            minHeightClass="min-h-[190px]"
          />
        </div>
      </ResponsiveModal>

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

      {/* BULK CSV IMPORT MODAL */}
      <ResponsiveModal
        open={importOpen}
        onClose={() => !importingCsv && setImportOpen(false)}
        title={t('importCsvTitle')}
        description={t('importCsvDesc')}
        size="xl"
        footer={
          <>
            <button
              type="button"
              disabled={importingCsv}
              onClick={() => setImportOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={validCsvRows.length === 0 || importingCsv}
              onClick={() => void handleConfirmCsvImport()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>
                {t('importCsvConfirmBtn')} ({validCsvRows.length})
              </span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
            <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-500">
              <Upload className="h-3.5 w-3.5" />
              <span>{t('importCsvChooseFile')}</span>
              <AppInput
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleCsvFileUpload}
                className="sr-only"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('importCsvDownloadTemplate')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJsonTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>{t('importJsonDownloadTemplate')}</span>
              </button>
            </div>
          </div>

          <label className="block">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('importCsvPasteLabel')}
              </span>
              {csvRaw.trim().length > 0 && (
                <span className="font-mono text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
                  {t('importDetectedFormat')}: {detectedFormat.toUpperCase()}
                </span>
              )}
            </div>
            <AppTextarea
              rows={5}
              value={csvRaw}
              onChange={(e) => setCsvRaw(e.target.value)}
              placeholder={'ST-201,Máy in mã vạch XPrinter,XPrinter Barcode Printer,1450000,18,5\n— hoặc dán JSON: [{"sku":"ST-201","name":{"vi":"...","en":"..."},"price":1450000,"stock":18}]'}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          {parsedCsvRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {t('importCsvPreviewTitle')}
                </span>
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    {validCsvRows.length} {t('importCsvValidCount')}
                  </span>
                  {errorCsvRows.length > 0 && (
                    <span className="text-red-600 dark:text-red-400">
                      {errorCsvRows.length} {t('importCsvErrorCount')}
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-56 overflow-auto rounded-xl border border-slate-200/80 dark:border-white/10">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.03] dark:text-slate-400">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">{t('colProduct')}</th>
                      <th className="px-3 py-2 text-right">{t('colPrice')}</th>
                      <th className="px-3 py-2 text-right">{t('colStock')}</th>
                      <th className="px-3 py-2">{t('colStatus')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/[0.05]">
                    {parsedCsvRows.slice(0, 50).map((row) => (
                      <tr key={row.rowNumber} className="h-9">
                        <td className="px-3 py-1.5 font-mono text-slate-400 tabular-nums">
                          {row.rowNumber}
                        </td>
                        <td className="px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100">
                          {row.sku || '—'}
                        </td>
                        <td className="max-w-[220px] truncate px-3 py-1.5 text-slate-700 dark:text-slate-200">
                          {row.nameVi || row.nameEn || '—'}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
                          {formatVnd(row.price, locale)}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {row.stock}
                        </td>
                        <td className="px-3 py-1.5 font-medium">
                          {row.valid ? (
                            <span className="text-emerald-600 dark:text-emerald-400">OK</span>
                          ) : (
                            <span className="text-red-600 dark:text-red-400">{row.error}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </ResponsiveModal>

      {/* Code-39 Barcode & Printable Price Label Slideover */}
      <ResponsiveSlideover
        open={Boolean(barcodeTarget)}
        onClose={() => setBarcodeTarget(null)}
        title={t('barcodeSlideoverTitle')}
        description={t('barcodeSlideoverDesc')}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBarcodeTarget(null)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('close')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t('barcodePrintBtn')}</span>
            </button>
          </>
        }
      >
        {barcodeTarget && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/10 dark:bg-white/[0.03] sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('barcodeCopiesLabel')}
                </span>
                <AppInput
                  type="number"
                  min={1}
                  max={24}
                  value={labelCopies}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setLabelCopies(Number.isFinite(n) ? Math.max(1, Math.min(24, Math.round(n))) : 1);
                  }}
                  className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>

              <label className="flex cursor-pointer items-center gap-2 pt-5 text-xs text-slate-700 dark:text-slate-200">
                <AppInput
                  type="checkbox"
                  checked={labelShowSku}
                  onChange={(e) => setLabelShowSku(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{t('barcodeShowSku')}</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 pt-5 text-xs text-slate-700 dark:text-slate-200">
                <AppInput
                  type="checkbox"
                  checked={labelShowPrice}
                  onChange={(e) => setLabelShowPrice(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>{t('barcodeShowPrice')}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 print:grid-cols-2">
              {Array.from({ length: labelCopies }).map((_, idx) => (
                <div
                  key={`${barcodeTarget.id}-lbl-${idx}`}
                  className="flex flex-col justify-between rounded-xl border border-slate-300 bg-white p-3.5 text-slate-950 shadow-xs"
                >
                  <div className="truncate text-xs font-semibold text-slate-900">
                    {resolveLocalized(barcodeTarget.name, locale, defaultContentLocale)}
                  </div>

                  <div
                    className="my-2.5 flex h-12 w-full items-stretch bg-white px-1"
                    aria-label={`Code-39 ${barcodeTarget.sku}`}
                  >
                    {barcodeBars.map((bar, bIdx) => (
                      <div
                        key={bIdx}
                        style={{ flexGrow: bar.units }}
                        className={bar.dark ? 'bg-slate-950' : 'bg-white'}
                      />
                    ))}
                  </div>

                  <div className="flex items-baseline justify-between gap-2 border-t border-slate-200 pt-1.5">
                    {labelShowSku ? (
                      <span className="font-mono text-[11px] font-medium tracking-wider text-slate-700">
                        *{barcodeTarget.sku.toUpperCase()}*
                      </span>
                    ) : (
                      <span />
                    )}
                    {labelShowPrice && (
                      <span className="font-mono text-xs font-bold tabular-nums text-slate-950">
                        {formatVnd(barcodeTarget.price, locale)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </ResponsiveSlideover>
    </Page>
  );
}
