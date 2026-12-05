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
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  PackagePlus,
  Plus,
  Printer,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { encodeCode39Bars } from '@/lib/barcode';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { parseProductImportText, SAMPLE_PRODUCTS_JSON } from '@/lib/csvImport';
import { CHROME_AI_ERROR_KEY_MAP, generateProductSeoHybrid } from '@/lib/hybridAi';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import {
  formatVnd,
  slugifyText,
  type CategoryItem,
  type ProductAttributeItem,
  type ProductItem,
  type ProductOptionItem,
  type ProductVariantItem,
} from '../types';
import { Button } from '@/components/ui/button';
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
  const { isRoot } = useAuth();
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
  const [modalTab, setModalTab] = useState<'general' | 'media' | 'variants' | 'seo'>('general');
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [draftSku, setDraftSku] = useState('');
  const [draftBarcode, setDraftBarcode] = useState('');
  const [draftUom, setDraftUom] = useState('');
  const [draftProductType, setDraftProductType] = useState<'simple' | 'variable'>('simple');
  const [draftName, setDraftName] = useState<LocalizedText>({});
  const [draftSlug, setDraftSlug] = useState<LocalizedText>({});
  const [draftDesc, setDraftDesc] = useState<LocalizedText>({});
  const [draftCategoryId, setDraftCategoryId] = useState('');
  const [draftPrice, setDraftPrice] = useState<number>(0);
  const [draftComparePrice, setDraftComparePrice] = useState<number>(0);
  const [draftCostPrice, setDraftCostPrice] = useState<number>(0);
  const [draftStock, setDraftStock] = useState<number>(0);
  const [draftLowStock, setDraftLowStock] = useState<number>(10);
  const [draftThumbnail, setDraftThumbnail] = useState('');
  const [draftGallery, setDraftGallery] = useState<string[]>([]);
  const [draftTags, setDraftTags] = useState('');
  const [draftAttributes, setDraftAttributes] = useState<ProductAttributeItem[]>([]);
  const [draftOptions, setDraftOptions] = useState<ProductOptionItem[]>([]);
  const [draftVariants, setDraftVariants] = useState<ProductVariantItem[]>([]);
  const [draftSeoTitle, setDraftSeoTitle] = useState<LocalizedText>({});
  const [draftSeoDesc, setDraftSeoDesc] = useState<LocalizedText>({});
  const [draftSeoKeywords, setDraftSeoKeywords] = useState('');
  const [draftStatus, setDraftStatus] = useState<ProductItem['status']>('active');
  const [draftEngine, setDraftEngine] = useState<EditorEngine>(defaultEditor);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductItem | null>(null);

  // Media Picker target
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    null | { mode: 'thumbnail' } | { mode: 'gallery' } | { mode: 'variant'; index: number }
  >(null);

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
    setModalTab('general');
    setEditLocale(defaultContentLocale);
    setDraftSku(`ST-${String(Math.floor(100 + Math.random() * 900))}`);
    setDraftBarcode('');
    setDraftUom('');
    setDraftProductType('simple');
    setDraftName({ [defaultContentLocale]: '' });
    setDraftSlug({ [defaultContentLocale]: '' });
    setDraftDesc({ [defaultContentLocale]: '' });
    setDraftCategoryId(productCategories[0]?.id ?? '');
    setDraftPrice(0);
    setDraftComparePrice(0);
    setDraftCostPrice(0);
    setDraftStock(10);
    setDraftLowStock(5);
    setDraftThumbnail('');
    setDraftGallery([]);
    setDraftTags('');
    setDraftAttributes([]);
    setDraftOptions([]);
    setDraftVariants([]);
    setDraftSeoTitle({});
    setDraftSeoDesc({});
    setDraftSeoKeywords('');
    setDraftStatus('active');
    setDraftEngine(defaultEditor);
    setModalOpen(true);
  };

  const openEdit = (item: ProductItem) => {
    setPreviewProduct(null);
    setEditing(item);
    setModalTab('general');
    setEditLocale(
      enabledLanguages.some((l) => l.code === locale) ? locale : defaultContentLocale
    );
    setDraftSku(item.sku);
    setDraftBarcode(item.barcode ?? '');
    setDraftUom(item.uom ?? '');
    setDraftProductType(
      item.productType === 'variable' || (item.variants && item.variants.length > 0)
        ? 'variable'
        : 'simple'
    );
    setDraftName({ ...item.name });
    setDraftSlug({ ...item.slug });
    setDraftDesc({ ...item.description });
    setDraftCategoryId(item.categoryId);
    setDraftPrice(item.price);
    setDraftComparePrice(item.compareAtPrice);
    setDraftCostPrice(item.costPrice ?? 0);
    setDraftStock(item.stock);
    setDraftLowStock(item.lowStockThreshold);
    setDraftThumbnail(item.thumbnail ?? '');
    setDraftGallery(Array.isArray(item.gallery) ? [...item.gallery] : []);
    setDraftTags(Array.isArray(item.tags) ? item.tags.join(', ') : '');
    setDraftAttributes(Array.isArray(item.attributes) ? item.attributes.map((a) => ({ ...a })) : []);
    setDraftOptions(
      Array.isArray(item.options)
        ? item.options.map((o) => ({ ...o, values: [...o.values] }))
        : []
    );
    setDraftVariants(
      Array.isArray(item.variants)
        ? item.variants.map((v) => ({
            ...v,
            attributes: v.attributes.map((a) => ({ ...a })),
          }))
        : []
    );
    setDraftSeoTitle({ ...(item.seo?.metaTitle ?? {}) });
    setDraftSeoDesc({ ...(item.seo?.metaDescription ?? {}) });
    setDraftSeoKeywords(Array.isArray(item.seo?.keywords) ? item.seo!.keywords.join(', ') : '');
    setDraftStatus(item.status);
    setDraftEngine(item.editorPreference);
    setModalOpen(true);
  };

  const handleGenerateVariantMatrix = () => {
    const validOpts = draftOptions
      .map((o) => ({
        title: o.title.trim(),
        code: slugifyText(o.code || o.title) || 'opt',
        values: o.values.map((v) => v.trim()).filter(Boolean),
      }))
      .filter((o) => o.title && o.values.length > 0);

    if (validOpts.length === 0) {
      showToast(
        locale === 'vi'
          ? 'Hãy thêm ít nhất 1 nhóm tùy chọn (VD: Kích thước, Màu sắc) kèm giá trị'
          : 'Add at least one option group with values first'
      );
      return;
    }

    let combos: Array<Array<{ k: string; v: string }>> = [[]];
    for (const opt of validOpts) {
      const next: Array<Array<{ k: string; v: string }>> = [];
      for (const prefix of combos) {
        for (const val of opt.values) {
          next.push([...prefix, { k: opt.title, v: val }]);
        }
      }
      combos = next;
      if (combos.length > 80) break;
    }

    const baseSku = draftSku.trim().toUpperCase() || 'SKU';
    const existingByLabel = new Map(draftVariants.map((v) => [v.label.toLowerCase(), v]));

    const generated: ProductVariantItem[] = combos.slice(0, 80).map((attrs, idx) => {
      const label = attrs.map((a) => a.v).join(' / ');
      const existing = existingByLabel.get(label.toLowerCase());
      if (existing) return existing;
      const suffix = attrs
        .map((a) => slugifyText(a.v).replace(/-/g, '').slice(0, 4).toUpperCase())
        .filter(Boolean)
        .join('-');
      return {
        sku: `${baseSku}-${suffix || String(idx + 1)}`,
        barcode: '',
        label,
        attributes: attrs,
        price: draftPrice,
        compareAtPrice: draftComparePrice,
        costPrice: draftCostPrice,
        stock: Math.max(0, Math.round(draftStock / Math.max(1, combos.length))),
        thumbnail: draftThumbnail,
      };
    });

    setDraftProductType('variable');
    setDraftVariants(generated);
    showToast(
      locale === 'vi'
        ? `Đã tạo ${generated.length} tổ hợp biến thể`
        : `Generated ${generated.length} variant combinations`
    );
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

    const cleanAttributes = draftAttributes
      .map((a) => ({ k: a.k.trim(), v: a.v.trim(), g: (a.g || '').trim() }))
      .filter((a) => a.k);

    const cleanOptions = draftOptions
      .map((o) => ({
        title: o.title.trim(),
        code: slugifyText(o.code || o.title) || 'opt',
        values: o.values.map((v) => v.trim()).filter(Boolean),
      }))
      .filter((o) => o.title && o.values.length > 0);

    const cleanVariants =
      draftProductType === 'variable'
        ? draftVariants
            .map((v) => ({
              ...v,
              sku: v.sku.trim().toUpperCase(),
              barcode: (v.barcode || '').trim(),
              label: v.label.trim() || v.sku.trim().toUpperCase(),
              price: Math.max(0, Math.round(v.price)),
              compareAtPrice: Math.max(0, Math.round(v.compareAtPrice)),
              costPrice: Math.max(0, Math.round(v.costPrice)),
              stock: Math.max(0, Math.round(v.stock)),
              thumbnail: (v.thumbnail || '').trim(),
            }))
            .filter((v) => v.sku)
        : [];

    const effectiveStock =
      draftProductType === 'variable' && cleanVariants.length > 0
        ? cleanVariants.reduce((sum, v) => sum + v.stock, 0)
        : Math.max(0, Math.round(draftStock));

    const computedStatus: ProductItem['status'] =
      effectiveStock <= 0 && draftStatus === 'active' ? 'out_of_stock' : draftStatus;

    const tags = draftTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const seoKeywords = draftSeoKeywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      sku: draftSku.trim().toUpperCase() || `ST-${Date.now().toString().slice(-4)}`,
      barcode: draftBarcode.trim(),
      uom: draftUom.trim(),
      productType: draftProductType,
      name: nextName,
      slug: nextSlug,
      description: nextDesc,
      categoryId: draftCategoryId,
      categoryName,
      price: Math.max(0, Math.round(draftPrice)),
      compareAtPrice: Math.max(0, Math.round(draftComparePrice)),
      costPrice: Math.max(0, Math.round(draftCostPrice)),
      stock: effectiveStock,
      lowStockThreshold: Math.max(0, Math.round(draftLowStock)),
      thumbnail: draftThumbnail.trim(),
      gallery: draftGallery.map((g) => g.trim()).filter(Boolean),
      tags,
      attributes: cleanAttributes,
      options: cleanOptions,
      variants: cleanVariants,
      seo: {
        metaTitle: draftSeoTitle,
        metaDescription: draftSeoDesc,
        keywords: seoKeywords,
      },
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
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]">
            {item.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.thumbnail}
                alt={resolveLocalized(item.name, locale, defaultContentLocale)}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImageIcon className="h-4 w-4 text-slate-400" />
            )}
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
          {filtered.length} / {products.length} {t('recordsCount')}
        </span>
      }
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
            <article className="glass-panel flex h-full flex-col justify-between overflow-hidden">
              <button
                type="button"
                onClick={() => setPreviewProduct(item)}
                className="relative flex aspect-[16/10] w-full items-center justify-center overflow-hidden bg-slate-100 dark:bg-white/[0.04]"
              >
                {item.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.thumbnail}
                    alt={resolveLocalized(item.name, locale, defaultContentLocale)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <ImageIcon className="h-7 w-7 text-slate-300 dark:text-slate-600" />
                )}
                {item.variants && item.variants.length > 0 && (
                  <span className="absolute top-2 left-2">
                    <StatusBadge
                      label={`${item.variants.length} ${locale === 'vi' ? 'biến thể' : 'variants'}`}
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
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
                  <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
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
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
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
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
              >
                <PackagePlus className="h-3.5 w-3.5" />
                <span>{t('actionAdjustStock')}</span>
              </button>
              <button
                type="button"
                onClick={() => openEdit(previewProduct)}
                className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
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
            {previewProduct.thumbnail && (
              <div className="space-y-2">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.03]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewProduct.thumbnail}
                    alt={resolveLocalized(previewProduct.name, locale, defaultContentLocale)}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                {previewProduct.gallery && previewProduct.gallery.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {previewProduct.gallery.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-[var(--tm-hairline)]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`Gallery ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3.5">
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colPrice')}</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(previewProduct.price, locale)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {locale === 'vi' ? 'Giá vốn' : 'Cost'}
                </p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {previewProduct.costPrice ? formatVnd(previewProduct.costPrice, locale) : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colStock')}</p>
                <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                  {previewProduct.stock} {previewProduct.uom || ''}
                </p>
              </div>
            </div>

            {previewProduct.variants && previewProduct.variants.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  {locale === 'vi' ? 'Biến thể sản phẩm' : 'Variants'} ({previewProduct.variants.length})
                </h4>
                <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)]">
                  {previewProduct.variants.map((v) => (
                    <div key={v.sku} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {v.label}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">{v.sku}</p>
                      </div>
                      <div className="shrink-0 text-right font-mono tabular-nums">
                        <p className="text-slate-900 dark:text-slate-100">
                          {formatVnd(v.price, locale)}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {t('colStock')}: {v.stock}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {previewProduct.attributes && previewProduct.attributes.length > 0 && (
              <div>
                <h4 className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  {locale === 'vi' ? 'Thông số kỹ thuật' : 'Specifications'}
                </h4>
                <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)] text-xs">
                  {previewProduct.attributes.map((a, idx) => (
                    <div key={`${a.k}-${idx}`} className="flex items-center justify-between gap-3 px-3 py-2">
                      <span className="text-slate-500 dark:text-slate-400">{a.k}</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{a.v}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('fieldDescription')} ({locale.toUpperCase()})
              </h4>
              <div
                className="tm-editor-prose rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-4 text-sm text-slate-700 dark:text-slate-200"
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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleAdjustStock()}
              className="btn-glass-primary min-h-[40px] px-4"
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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('close')}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="btn-glass-primary min-h-[40px] px-4"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Modal Section Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tm-hairline)] pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'general', label: locale === 'vi' ? 'Thông tin & Giá' : 'General', icon: Edit3 },
                  {
                    id: 'media',
                    label: `${locale === 'vi' ? 'Hình ảnh' : 'Media'} (${(draftThumbnail ? 1 : 0) + draftGallery.length})`,
                    icon: ImageIcon,
                  },
                  {
                    id: 'variants',
                    label: `${locale === 'vi' ? 'Biến thể & Thông số' : 'Variants & Specs'} (${draftVariants.length})`,
                    icon: Layers,
                  },
                  { id: 'seo', label: 'SEO', icon: Globe },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    size="sm"
                    variant={modalTab === tab.id ? 'default' : 'outline'}
                    onClick={() => setModalTab(tab.id)}
                    className="h-8 rounded-md font-normal"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </Button>
                );
              })}
            </div>

            {(modalTab === 'general' || modalTab === 'seo') && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={aiGenerating}
                  onClick={async () => {
                    const nameVi = (draftName.vi || draftName[editLocale] || '').trim();
                    const nameEn = (draftName.en || '').trim();
                    if (!nameVi && !nameEn) {
                      showToast(t('aiAssistNeedName'));
                      return;
                    }
                    setAiGenerating(true);
                    try {
                      const cat = categories.find((c) => c.id === draftCategoryId);
                      const categoryName = cat
                        ? resolveLocalized(cat.name, locale, defaultContentLocale)
                        : '';
                      const tagsList = draftTags
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean);
                      const res = await generateProductSeoHybrid({
                        nameVi: nameVi || nameEn,
                        nameEn: nameEn || undefined,
                        sku: draftSku.trim() || undefined,
                        categoryName: categoryName || undefined,
                        price: draftPrice > 0 ? draftPrice : undefined,
                        tags: tagsList.length > 0 ? tagsList : undefined,
                        currentDescription: draftDesc.vi || draftDesc.en || undefined,
                      });
                      if (!res.ok || !res.data) {
                        const errMsg =
                          res.error ||
                          (res.chromeErrorCode ? t(CHROME_AI_ERROR_KEY_MAP[res.chromeErrorCode]) : '') ||
                          t('aiAssistError');
                        showToast(errMsg);
                        return;
                      }
                      const r = res.data;
                      setDraftName((prev) => ({
                        ...prev,
                        vi: prev.vi?.trim() ? prev.vi : r.name.vi || prev.vi || '',
                        en: r.name.en || prev.en || '',
                      }));
                      setDraftSlug((prev) => ({
                        ...prev,
                        vi: prev.vi?.trim()
                          ? prev.vi
                          : slugifyText(r.name.vi || nameVi || nameEn),
                        en: prev.en?.trim()
                          ? prev.en
                          : slugifyText(r.name.en || nameEn || nameVi),
                      }));
                      setDraftDesc((prev) => ({
                        ...prev,
                        vi: r.description.vi || prev.vi || '',
                        en: r.description.en || prev.en || '',
                      }));
                      setDraftSeoTitle((prev) => ({
                        ...prev,
                        vi: r.seo.metaTitle.vi || prev.vi || '',
                        en: r.seo.metaTitle.en || prev.en || '',
                      }));
                      setDraftSeoDesc((prev) => ({
                        ...prev,
                        vi: r.seo.metaDescription.vi || prev.vi || '',
                        en: r.seo.metaDescription.en || prev.en || '',
                      }));
                      if (r.seo.keywords.length > 0) {
                        setDraftSeoKeywords(r.seo.keywords.join(', '));
                      }
                      const providerTag = res.providerLabel ? ` (${res.providerLabel})` : '';
                      showToast(`${t('aiAssistSuccess')}${providerTag}`);
                    } catch {
                      showToast(t('aiAssistError'));
                    } finally {
                      setAiGenerating(false);
                    }
                  }}
                  title={t('aiAssistProductHint')}
                  className="h-7 rounded-md border-indigo-200 bg-indigo-50/70 px-2.5 text-xs font-normal text-indigo-700 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
                >
                  {aiGenerating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{aiGenerating ? t('aiAssistGenerating') : t('aiAssistProductBtn')}</span>
                </Button>
                {enabledLanguages.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setEditLocale(lang.code)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-normal transition-colors',
                      editLocale === lang.code
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-[var(--tm-hairline)] text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                    )}
                  >
                    <span>{lang.nativeName}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {draftName[lang.code]?.trim() ? '✓' : '—'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* TAB 1: GENERAL & PRICING */}
          {modalTab === 'general' && (
            <div className="space-y-4">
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
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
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
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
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
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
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
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>{locale === 'vi' ? 'Giá vốn nhập' : 'Cost Price'}</span>
                    {draftPrice > 0 && draftCostPrice > 0 && (
                      <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                        {Math.round(((draftPrice - draftCostPrice) / draftPrice) * 100)}% biên LN
                      </span>
                    )}
                  </span>
                  <AppInput
                    type="number"
                    min={0}
                    value={draftCostPrice}
                    onChange={(e) => setDraftCostPrice(Number(e.target.value) || 0)}
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('fieldCategory')}
                  </span>
                  <AppSelect
                    value={draftCategoryId}
                    onChange={(e) => setDraftCategoryId(e.target.value)}
                    className="mt-1.5 h-9 w-full rounded-md text-xs"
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
                    Barcode / EAN
                  </span>
                  <AppInput
                    type="text"
                    value={draftBarcode}
                    onChange={(e) => setDraftBarcode(e.target.value)}
                    placeholder="8934567890123"
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {locale === 'vi' ? 'Đơn vị tính' : 'Unit (UOM)'}
                  </span>
                  <AppInput
                    type="text"
                    value={draftUom}
                    onChange={(e) => setDraftUom(e.target.value)}
                    placeholder="cái, bộ, chiếc..."
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('fieldStock')}
                    {draftProductType === 'variable' && draftVariants.length > 0 && (
                      <span className="ml-1 font-normal text-slate-400">(tổng biến thể)</span>
                    )}
                  </span>
                  <AppInput
                    type="number"
                    min={0}
                    disabled={draftProductType === 'variable' && draftVariants.length > 0}
                    value={
                      draftProductType === 'variable' && draftVariants.length > 0
                        ? draftVariants.reduce((sum, v) => sum + (v.stock || 0), 0)
                        : draftStock
                    }
                    onChange={(e) => setDraftStock(Number(e.target.value) || 0)}
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:bg-[#0d1017] dark:text-slate-100"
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
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('fieldStatus')}
                  </span>
                  <AppSelect
                    value={draftStatus}
                    onChange={(e) => setDraftStatus(e.target.value as ProductItem['status'])}
                    className="mt-1.5 h-9 w-full rounded-md text-xs"
                  >
                    <option value="active">{t('productStatusActive')}</option>
                    <option value="draft">{t('productStatusDraft')}</option>
                    <option value="out_of_stock">{t('productStatusOut')}</option>
                  </AppSelect>
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Tags (phân cách bằng dấu phẩy)
                </span>
                <AppInput
                  type="text"
                  value={draftTags}
                  onChange={(e) => setDraftTags(e.target.value)}
                  placeholder="hanvico, chan-ga, ban-chay"
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>

              <RichTextEditor
                key={editLocale}
                value={draftDesc[editLocale] ?? ''}
                onChange={(html) => setDraftDesc((prev) => ({ ...prev, [editLocale]: html }))}
                engine={draftEngine}
                onEngineChange={setDraftEngine}
                allowEngineSwitch={allowEditorSwitch}
                minHeightClass="min-h-[180px]"
              />
            </div>
          )}

          {/* TAB 2: MEDIA (THUMBNAIL + GALLERY VIA MEDIAPICKERMODAL) */}
          {modalTab === 'media' && (
            <div className="space-y-5">
              <div className="rounded-lg border border-[var(--tm-hairline)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {locale === 'vi' ? 'Ảnh đại diện sản phẩm (Thumbnail)' : 'Product Thumbnail'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {locale === 'vi'
                        ? 'Chọn từ Local, Lịch sử Link, Cloudinary hoặc tải trực tiếp từ máy'
                        : 'Pick from Local, Link History, Cloudinary or upload directly'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setMediaPickerTarget({ mode: 'thumbnail' })}
                      className="h-8 rounded-md font-normal"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{locale === 'vi' ? 'Chọn từ Media' : 'Pick Media'}</span>
                    </Button>
                    {draftThumbnail && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setDraftThumbnail('')}
                        className="h-8 rounded-md font-normal text-rose-600"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{locale === 'vi' ? 'Gỡ' : 'Clear'}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="flex h-28 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]">
                    {draftThumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={draftThumbnail}
                        alt="Thumbnail preview"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1">
                    <AppInput
                      type="text"
                      value={draftThumbnail}
                      onChange={(e) => setDraftThumbnail(e.target.value)}
                      placeholder="https://... hoặc /api/media/file/..."
                      className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--tm-hairline)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {locale === 'vi' ? 'Thư viện ảnh sản phẩm (Gallery)' : 'Product Gallery'} ({draftGallery.length}/20)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {locale === 'vi'
                        ? 'Bấm ngôi sao trên ảnh để đặt làm ảnh đại diện chính'
                        : 'Click star on any image to promote as primary thumbnail'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMediaPickerTarget({ mode: 'gallery' })}
                    className="h-8 rounded-md font-normal"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{locale === 'vi' ? 'Thêm ảnh từ Media' : 'Add from Media'}</span>
                  </Button>
                </div>

                {draftGallery.length === 0 ? (
                  <p className="mt-3 rounded-md border border-dashed border-[var(--tm-hairline-strong)] py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'vi' ? 'Chưa có ảnh trong bộ sưu tập.' : 'No gallery images yet.'}
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {draftGallery.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`Gallery ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            title={locale === 'vi' ? 'Đặt làm ảnh đại diện' : 'Set as thumbnail'}
                            onClick={() => setDraftThumbnail(imgUrl)}
                            className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/70 text-amber-300 hover:bg-slate-900"
                          >
                            <Star className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title={locale === 'vi' ? 'Xóa ảnh' : 'Remove'}
                            onClick={() =>
                              setDraftGallery((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/70 text-rose-300 hover:bg-rose-600 hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: VARIANTS, OPTIONS & TECHNICAL ATTRIBUTES */}
          {modalTab === 'variants' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] p-3">
                <div>
                  <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {locale === 'vi' ? 'Loại sản phẩm & Biến thể' : 'Product Type & Variants'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {locale === 'vi'
                      ? 'Dùng cho sản phẩm nhiều kích thước, màu sắc, chất liệu có SKU/giá/tồn kho riêng'
                      : 'Enable per-SKU pricing, barcode & stock for size/color combinations'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setDraftProductType('simple')}
                    className={cn(
                      'h-7 rounded px-2.5 text-xs font-normal',
                      draftProductType === 'simple'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {locale === 'vi' ? 'Sản phẩm đơn' : 'Simple'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftProductType('variable')}
                    className={cn(
                      'h-7 rounded px-2.5 text-xs font-normal',
                      draftProductType === 'variable'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {locale === 'vi' ? 'Có biến thể' : 'Variable'}
                  </button>
                </div>
              </div>

              {draftProductType === 'variable' && (
                <div className="space-y-4 rounded-lg border border-[var(--tm-hairline)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {locale === 'vi' ? '1. Nhóm tùy chọn (Options)' : '1. Variant Options'}
                    </h4>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDraftOptions((prev) => [
                            ...prev,
                            { title: '', code: '', values: [] },
                          ])
                        }
                        className="h-7 rounded-md text-xs font-normal"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{locale === 'vi' ? 'Thêm nhóm' : 'Add Option'}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleGenerateVariantMatrix}
                        className="h-7 rounded-md text-xs font-normal"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{locale === 'vi' ? 'Tạo tổ hợp biến thể' : 'Generate Variants'}</span>
                      </Button>
                    </div>
                  </div>

                  {draftOptions.map((opt, idx) => (
                    <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-4">
                        <AppInput
                          type="text"
                          showCount={false}
                          value={opt.title}
                          onChange={(e) =>
                            setDraftOptions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, title: e.target.value, code: slugifyText(e.target.value) }
                                  : item
                              )
                            )
                          }
                          placeholder="VD: Kích thước / Màu sắc"
                          className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 text-xs dark:bg-[#0d1017]"
                        />
                      </div>
                      <div className="sm:col-span-7">
                        <AppInput
                          type="text"
                          showCount={false}
                          value={opt.values.join(', ')}
                          onChange={(e) =>
                            setDraftOptions((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      values: e.target.value
                                        .split(',')
                                        .map((s) => s.trim()),
                                    }
                                  : item
                              )
                            )
                          }
                          placeholder="Giá trị cách nhau bằng dấu phẩy (VD: 1m6x2m, 1m8x2m, 2mx2m2)"
                          className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 text-xs dark:bg-[#0d1017]"
                        />
                      </div>
                      <div className="flex items-center justify-end sm:col-span-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDraftOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="h-8 w-8 rounded-md p-0 text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}

                  {/* Variant Table */}
                  <div className="pt-2">
                    <div className="mb-2 flex items-center justify-between">
                      <h4 className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {locale === 'vi' ? '2. Danh sách biến thể' : '2. Variants'} ({draftVariants.length})
                      </h4>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDraftVariants((prev) => [
                            ...prev,
                            {
                              sku: `${draftSku || 'SKU'}-V${prev.length + 1}`,
                              barcode: '',
                              label: `Biến thể ${prev.length + 1}`,
                              attributes: [],
                              price: draftPrice,
                              compareAtPrice: draftComparePrice,
                              costPrice: draftCostPrice,
                              stock: 0,
                              thumbnail: draftThumbnail,
                            },
                          ])
                        }
                        className="h-7 rounded-md text-xs font-normal"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{locale === 'vi' ? 'Thêm dòng biến thể' : 'Add Variant'}</span>
                      </Button>
                    </div>

                    {draftVariants.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-[var(--tm-hairline)]">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 text-[11px] font-medium text-slate-500">
                              <th className="px-2.5 py-2">Ảnh</th>
                              <th className="px-2.5 py-2">Biến thể</th>
                              <th className="px-2.5 py-2">SKU</th>
                              <th className="px-2.5 py-2">Giá bán</th>
                              <th className="px-2.5 py-2">Giá vốn</th>
                              <th className="px-2.5 py-2">Tồn kho</th>
                              <th className="px-2 py-2" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--tm-hairline)]">
                            {draftVariants.map((v, vIdx) => (
                              <tr key={vIdx}>
                                <td className="px-2 py-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMediaPickerTarget({ mode: 'variant', index: vIdx })
                                    }
                                    className="flex h-8 w-8 items-center justify-center overflow-hidden rounded border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]"
                                  >
                                    {v.thumbnail ? (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={v.thumbnail}
                                        alt={v.label}
                                        referrerPolicy="no-referrer"
                                        className="h-full w-full object-cover"
                                      />
                                    ) : (
                                      <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
                                    )}
                                  </button>
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    value={v.label}
                                    onChange={(e) =>
                                      setDraftVariants((prev) =>
                                        prev.map((item, i) =>
                                          i === vIdx ? { ...item, label: e.target.value } : item
                                        )
                                      )
                                    }
                                    className="h-7 w-28 rounded border border-[var(--tm-hairline)] bg-transparent px-2 text-xs"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="text"
                                    value={v.sku}
                                    onChange={(e) =>
                                      setDraftVariants((prev) =>
                                        prev.map((item, i) =>
                                          i === vIdx
                                            ? { ...item, sku: e.target.value.toUpperCase() }
                                            : item
                                        )
                                      )
                                    }
                                    className="h-7 w-28 rounded border border-[var(--tm-hairline)] bg-transparent px-2 font-mono text-xs"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={v.price}
                                    onChange={(e) =>
                                      setDraftVariants((prev) =>
                                        prev.map((item, i) =>
                                          i === vIdx
                                            ? { ...item, price: Number(e.target.value) || 0 }
                                            : item
                                        )
                                      )
                                    }
                                    className="h-7 w-24 rounded border border-[var(--tm-hairline)] bg-transparent px-2 font-mono text-xs tabular-nums"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={v.costPrice}
                                    onChange={(e) =>
                                      setDraftVariants((prev) =>
                                        prev.map((item, i) =>
                                          i === vIdx
                                            ? { ...item, costPrice: Number(e.target.value) || 0 }
                                            : item
                                        )
                                      )
                                    }
                                    className="h-7 w-24 rounded border border-[var(--tm-hairline)] bg-transparent px-2 font-mono text-xs tabular-nums"
                                  />
                                </td>
                                <td className="px-2 py-1.5">
                                  <input
                                    type="number"
                                    min={0}
                                    value={v.stock}
                                    onChange={(e) =>
                                      setDraftVariants((prev) =>
                                        prev.map((item, i) =>
                                          i === vIdx
                                            ? { ...item, stock: Number(e.target.value) || 0 }
                                            : item
                                        )
                                      )
                                    }
                                    className="h-7 w-16 rounded border border-[var(--tm-hairline)] bg-transparent px-2 font-mono text-xs tabular-nums"
                                  />
                                </td>
                                <td className="px-2 py-1.5 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDraftVariants((prev) => prev.filter((_, i) => i !== vIdx))
                                    }
                                    className="text-slate-400 hover:text-rose-500"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TECHNICAL SPECIFICATIONS (ATTRIBUTES) */}
              <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {locale === 'vi' ? 'Thông số kỹ thuật (Attributes)' : 'Technical Specifications'}
                  </h4>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDraftAttributes((prev) => [...prev, { k: '', v: '', g: '' }])
                    }
                    className="h-7 rounded-md text-xs font-normal"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{locale === 'vi' ? 'Thêm thông số' : 'Add Spec'}</span>
                  </Button>
                </div>

                {draftAttributes.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {locale === 'vi'
                      ? 'VD: Chất liệu: Cotton Tencel 100%, Xuất xứ: Việt Nam, Bảo hành: 12 tháng'
                      : 'e.g. Material: 100% Cotton, Origin: Vietnam'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {draftAttributes.map((attr, idx) => (
                      <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <AppInput
                            type="text"
                            showCount={false}
                            value={attr.k}
                            onChange={(e) =>
                              setDraftAttributes((prev) =>
                                prev.map((a, i) => (i === idx ? { ...a, k: e.target.value } : a))
                              )
                            }
                            placeholder="Tên thông số (VD: Chất liệu)"
                            className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 text-xs dark:bg-[#0d1017]"
                          />
                        </div>
                        <div className="sm:col-span-7">
                          <AppInput
                            type="text"
                            showCount={false}
                            value={attr.v}
                            onChange={(e) =>
                              setDraftAttributes((prev) =>
                                prev.map((a, i) => (i === idx ? { ...a, v: e.target.value } : a))
                              )
                            }
                            placeholder="Giá trị (VD: Cotton 100%)"
                            className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 text-xs dark:bg-[#0d1017]"
                          />
                        </div>
                        <div className="flex items-center justify-end sm:col-span-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setDraftAttributes((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="h-8 w-8 rounded-md p-0 text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: SEO METADATA */}
          {modalTab === 'seo' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3.5">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {locale === 'vi' ? 'Xem trước hiển thị tìm kiếm' : 'Search Preview'}
                </p>
                <p className="mt-1 truncate text-sm font-medium text-indigo-600 dark:text-indigo-400">
                  {draftSeoTitle[editLocale] || draftName[editLocale] || 'Tên sản phẩm'}
                </p>
                <p className="truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  /products/{draftSlug[editLocale] || slugifyText(draftName[editLocale] || 'san-pham')}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                  {draftSeoDesc[editLocale] ||
                    (locale === 'vi'
                      ? 'Mô tả ngắn chuẩn SEO giúp tăng tỷ lệ click từ Google...'
                      : 'SEO meta description preview...')}
                </p>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Slug URL ({editLocale.toUpperCase()})
                </span>
                <AppInput
                  type="text"
                  value={draftSlug[editLocale] ?? ''}
                  onChange={(e) =>
                    setDraftSlug((prev) => ({ ...prev, [editLocale]: e.target.value }))
                  }
                  placeholder="tu-dong-tao-tu-ten-san-pham"
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs dark:bg-[#0d1017]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Meta Title ({editLocale.toUpperCase()})
                </span>
                <AppInput
                  type="text"
                  maxLength={120}
                  value={draftSeoTitle[editLocale] ?? ''}
                  onChange={(e) =>
                    setDraftSeoTitle((prev) => ({ ...prev, [editLocale]: e.target.value }))
                  }
                  placeholder="Tiêu đề hiển thị trên Google (khuyên dùng 50-60 ký tự)"
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs dark:bg-[#0d1017]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Meta Description ({editLocale.toUpperCase()})
                </span>
                <AppTextarea
                  rows={3}
                  maxLength={320}
                  value={draftSeoDesc[editLocale] ?? ''}
                  onChange={(e) =>
                    setDraftSeoDesc((prev) => ({ ...prev, [editLocale]: e.target.value }))
                  }
                  placeholder="Mô tả tóm tắt nội dung sản phẩm (khuyên dùng 140-160 ký tự)"
                  className="mt-1.5 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white p-3 text-xs dark:bg-[#0d1017]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Keywords SEO (phân cách bằng dấu phẩy)
                </span>
                <AppInput
                  type="text"
                  value={draftSeoKeywords}
                  onChange={(e) => setDraftSeoKeywords(e.target.value)}
                  placeholder="ruot goi hanvico, chan ga goi dem, sen tuan"
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs dark:bg-[#0d1017]"
                />
              </label>
            </div>
          )}
        </div>
      </ResponsiveModal>

      <MediaPickerModal
        open={Boolean(mediaPickerTarget)}
        onClose={() => setMediaPickerTarget(null)}
        multiple={mediaPickerTarget?.mode === 'gallery'}
        defaultFolder="products"
        selectedUrls={
          mediaPickerTarget?.mode === 'thumbnail'
            ? draftThumbnail
              ? [draftThumbnail]
              : []
            : mediaPickerTarget?.mode === 'gallery'
              ? draftGallery
              : mediaPickerTarget?.mode === 'variant'
                ? draftVariants[mediaPickerTarget.index]?.thumbnail
                  ? [draftVariants[mediaPickerTarget.index].thumbnail!]
                  : []
                : []
        }
        onSelect={(picked) => {
          if (!mediaPickerTarget || picked.length === 0) return;
          if (mediaPickerTarget.mode === 'thumbnail') {
            setDraftThumbnail(picked[0].url);
          } else if (mediaPickerTarget.mode === 'gallery') {
            const urls = picked.map((p) => p.url);
            setDraftGallery((prev) => Array.from(new Set([...prev, ...urls])).slice(0, 20));
          } else if (mediaPickerTarget.mode === 'variant') {
            const idx = mediaPickerTarget.index;
            setDraftVariants((prev) =>
              prev.map((v, i) => (i === idx ? { ...v, thumbnail: picked[0].url } : v))
            );
          }
          setMediaPickerTarget(null);
        }}
      />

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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={validCsvRows.length === 0 || importingCsv}
              onClick={() => void handleConfirmCsvImport()}
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4 disabled:opacity-45"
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
            <label className="btn-glass-primary min-h-[38px] cursor-pointer gap-2 px-3.5">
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
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t('importCsvDownloadTemplate')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJsonTemplate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:bg-white/10"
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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('close')}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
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
