'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  BarChart3,
  Box,
  ChevronRight,
  CircleDollarSign,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { CHROME_AI_ERROR_KEY_MAP, generateProductSeoHybrid } from '@/lib/hybridAi';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { EditLocaleDropdown } from '@/components/tm-ui/EditLocaleDropdown';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaGalleryField } from '@/components/tm-ui/MediaGalleryField';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { SeoPreviewUrl } from '@/components/tm-ui/SeoPreviewUrl';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { EditorEngine } from '@/components/tm-ui/types';
import { resolveInventoryCapabilities } from '@/lib/inventoryPolicy';
import type { InventoryPolicyConfig } from '@/lib/systemConfig';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { AppTextarea } from '@/components/ui/textarea';
import {
  formatVnd,
  slugifyText,
  type CategoryItem,
  type ProductAttributeItem,
  type ProductItem,
  type ProductModel3DItem,
  type ProductOptionItem,
  type ProductVariantItem,
} from '../../types';
import { ProductVariantsSlideover } from './ProductVariantsSlideover';

const LazyModel3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[16/10] w-full items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-[#0e1118]">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
    </div>
  ),
});

interface WarehouseBalanceRow {
  warehouseId: string;
  warehouseCode: string;
  warehouseName: string;
  isDefault: boolean;
  quantity: number;
}

interface GlobalAttributeTemplate {
  id: string;
  title: string;
  values?: string[];
}

export interface ProductFormWorkspaceProps {
  editing: ProductItem | null;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  inventoryPolicy?: InventoryPolicyConfig;
  dbConnected: boolean;
  onBack: () => void;
  onSaved: (item: ProductItem, isEdit: boolean) => void;
  showToast: (msg: string) => void;
}

export function ProductFormWorkspace({
  editing,
  categories,
  defaultEditor,
  allowEditorSwitch,
  inventoryPolicy,
  dbConnected,
  onBack,
  onSaved,
  showToast,
}: ProductFormWorkspaceProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const invCaps = useMemo(
    () => resolveInventoryCapabilities({ policy: inventoryPolicy }),
    [inventoryPolicy]
  );
  const directStockLocked =
    invCaps.trackingEnabled &&
    invCaps.requireVoucherForStockAdjustment &&
    Boolean(editing);

  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product'),
    [categories]
  );

  const [editLocale, setEditLocale] = useState<string>(() =>
    editing
      ? enabledLanguages.some((l) => l.code === locale)
        ? locale
        : defaultContentLocale
      : defaultContentLocale
  );
  const [saving, setSaving] = useState(false);

  // Core Identity & Copy
  const [draftSku, setDraftSku] = useState(() =>
    editing ? editing.sku : `ST-${String(Math.floor(100 + Math.random() * 900))}`
  );
  const [draftBarcode, setDraftBarcode] = useState(() => editing?.barcode ?? '');
  const [draftUom, setDraftUom] = useState(() => editing?.uom ?? '');
  const [draftProductType, setDraftProductType] = useState<'simple' | 'variable'>(() =>
    editing &&
    (editing.productType === 'variable' || (editing.variants && editing.variants.length > 0))
      ? 'variable'
      : 'simple'
  );
  const [draftName, setDraftName] = useState<LocalizedText>(() =>
    editing ? { ...editing.name } : { [defaultContentLocale]: '' }
  );
  const [draftSlug, setDraftSlug] = useState<LocalizedText>(() =>
    editing ? { ...editing.slug } : { [defaultContentLocale]: '' }
  );
  const [draftDesc, setDraftDesc] = useState<LocalizedText>(() =>
    editing ? { ...editing.description } : { [defaultContentLocale]: '' }
  );
  const [draftCategoryId, setDraftCategoryId] = useState(() =>
    editing ? editing.categoryId : productCategories[0]?.id ?? ''
  );

  // Pricing & Inventory & Shipping
  const [draftPrice, setDraftPrice] = useState<number>(() => editing?.price ?? 0);
  const [draftComparePrice, setDraftComparePrice] = useState<number>(
    () => editing?.compareAtPrice ?? 0
  );
  const [draftCostPrice, setDraftCostPrice] = useState<number>(() => editing?.costPrice ?? 0);
  const [draftLastImportPrice, setDraftLastImportPrice] = useState<number>(
    () => editing?.lastImportPrice ?? 0
  );
  const [draftStock, setDraftStock] = useState<number>(() => (editing ? editing.stock : 10));
  const [draftLowStock, setDraftLowStock] = useState<number>(() =>
    editing ? editing.lowStockThreshold : invCaps.defaultLowStockThreshold
  );
  const [draftManageStock, setDraftManageStock] = useState<boolean>(
    () => editing?.manageStock !== false
  );
  const [draftHasImei, setDraftHasImei] = useState<boolean>(() => Boolean(editing?.hasImei));
  const [draftWeight, setDraftWeight] = useState<number>(() => editing?.shipping?.weight ?? 0);
  const [draftLength, setDraftLength] = useState<number>(() => editing?.shipping?.length ?? 0);
  const [draftWidth, setDraftWidth] = useState<number>(() => editing?.shipping?.width ?? 0);
  const [draftHeight, setDraftHeight] = useState<number>(() => editing?.shipping?.height ?? 0);

  // Media
  const [draftThumbnail, setDraftThumbnail] = useState(() => editing?.thumbnail ?? '');
  const [draftGallery, setDraftGallery] = useState<string[]>(() =>
    editing && Array.isArray(editing.gallery) ? [...editing.gallery] : []
  );

  // Organization & Specs & Variants
  const [draftTags, setDraftTags] = useState<string[]>(() =>
    editing && Array.isArray(editing.tags) ? editing.tags.filter(Boolean) : []
  );
  const [tagInput, setTagInput] = useState('');
  const [draftAttributes, setDraftAttributes] = useState<ProductAttributeItem[]>(() =>
    editing && Array.isArray(editing.attributes)
      ? editing.attributes.map((a) => ({ ...a }))
      : []
  );
  const [draftOptions, setDraftOptions] = useState<ProductOptionItem[]>(() =>
    editing && Array.isArray(editing.options)
      ? editing.options.map((o) => ({ ...o, values: [...o.values] }))
      : []
  );
  const [draftVariants, setDraftVariants] = useState<ProductVariantItem[]>(() =>
    editing && Array.isArray(editing.variants)
      ? editing.variants.map((v) => ({
          ...v,
          attributes: v.attributes.map((a) => ({ ...a })),
        }))
      : []
  );

  // SEO & Status
  const [draftSeoTitle, setDraftSeoTitle] = useState<LocalizedText>(() => ({
    ...(editing?.seo?.metaTitle ?? {}),
  }));
  const [draftSeoDesc, setDraftSeoDesc] = useState<LocalizedText>(() => ({
    ...(editing?.seo?.metaDescription ?? {}),
  }));
  const [draftSeoKeywords, setDraftSeoKeywords] = useState<string[]>(() =>
    editing && Array.isArray(editing.seo?.keywords) ? editing.seo.keywords.filter(Boolean) : []
  );
  const [seoKeywordInput, setSeoKeywordInput] = useState('');
  const [draftStatus, setDraftStatus] = useState<ProductItem['status']>(() =>
    editing ? editing.status : 'active'
  );
  const [draftEngine, setDraftEngine] = useState<EditorEngine>(() =>
    editing ? editing.editorPreference : defaultEditor
  );

  // 3D Model
  const [draftModel3dUrl, setDraftModel3dUrl] = useState(() => editing?.model3d?.url ?? '');
  const [draftModel3dFormat, setDraftModel3dFormat] = useState<'glb' | 'gltf'>(() =>
    editing?.model3d?.format === 'gltf' ? 'gltf' : 'glb'
  );
  const [draftModel3dPosterUrl, setDraftModel3dPosterUrl] = useState(
    () => editing?.model3d?.posterUrl ?? ''
  );
  const [draftModel3dUsdzUrl, setDraftModel3dUsdzUrl] = useState(
    () => editing?.model3d?.usdzUrl ?? ''
  );
  const [draftModel3dAssetId, setDraftModel3dAssetId] = useState(
    () => editing?.model3d?.assetId ?? ''
  );
  const [draftModel3dPosterAssetId, setDraftModel3dPosterAssetId] = useState(
    () => editing?.model3d?.posterAssetId ?? ''
  );
  const [draftModel3dUsdzAssetId, setDraftModel3dUsdzAssetId] = useState(
    () => editing?.model3d?.usdzAssetId ?? ''
  );
  const [draftModel3dAutoRotate, setDraftModel3dAutoRotate] = useState(
    () => Boolean(editing?.model3d?.autoRotate)
  );
  const [draftModel3dCameraControls, setDraftModel3dCameraControls] = useState(
    () => editing?.model3d?.cameraControls !== false
  );
  const [draftModel3dAutoPlay, setDraftModel3dAutoPlay] = useState(
    () => Boolean(editing?.model3d?.autoPlayAnimation)
  );
  const [draftModel3dFileSize, setDraftModel3dFileSize] = useState<number | undefined>(
    () => editing?.model3d?.fileSizeBytes
  );
  const [draftModel3dChecksum, setDraftModel3dChecksum] = useState(
    () => editing?.model3d?.checksum ?? ''
  );
  const [show3dLivePreview, setShow3dLivePreview] = useState(false);

  // Focused Config Modals & Slideovers (keeps main form clean & scannable)
  const [variantsSlideoverOpen, setVariantsSlideoverOpen] = useState(false);
  const [specsSlideoverOpen, setSpecsSlideoverOpen] = useState(false);
  const [shippingModalOpen, setShippingModalOpen] = useState(false);
  const [model3dSlideoverOpen, setModel3dSlideoverOpen] = useState(false);
  const [seoSlideoverOpen, setSeoSlideoverOpen] = useState(false);

  // Global attributes catalog for 1-click import inside Specs Slideover
  const [globalAttrs, setGlobalAttrs] = useState<GlobalAttributeTemplate[]>([]);
  const [loadingGlobalAttrs, setLoadingGlobalAttrs] = useState(false);

  // Per-warehouse stock breakdown (real DB read when editing)
  const [warehouseBalances, setWarehouseBalances] = useState<WarehouseBalanceRow[]>([]);
  const [loadingBalances, setLoadingBalances] = useState(false);

  const [aiGenerating, setAiGenerating] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    | null
    | { mode: 'model3d' }
    | { mode: 'model3dPoster' }
    | { mode: 'model3dUsdz' }
  >(null);

  // Hydrate full product media & per-warehouse balances when editing an existing product
  useEffect(() => {
    if (!editing?.id || !dbConnected) return;
    let cancelled = false;

    const loadDetails = async () => {
      try {
        const res = await apiFetch(`/api/products/${encodeURIComponent(editing.id)}`);
        if (res.ok) {
          const data = await res.json();
          const fresh = data?.item as ProductItem | undefined;
          if (!cancelled && fresh) {
            if (fresh.thumbnail && !draftThumbnail) {
              setDraftThumbnail(fresh.thumbnail);
            }
            if (Array.isArray(fresh.gallery) && fresh.gallery.length > 0 && draftGallery.length === 0) {
              setDraftGallery(fresh.gallery);
            }
          }
        }
      } catch {
        // Non-blocking hydration
      }

      setLoadingBalances(true);
      try {
        const balRes = await apiFetch('/api/inventory/balances');
        if (balRes.ok) {
          const balData = await balRes.json();
          const warehouses = Array.isArray(balData?.warehouses)
            ? (balData.warehouses as Array<{
                id: string;
                code: string;
                name: string;
                isDefault?: boolean;
              }>)
            : [];
          const items = Array.isArray(balData?.items)
            ? (balData.items as Array<{
                productId: string;
                byWarehouse?: Record<string, number>;
              }>)
            : [];
          const match = items.find((it) => it.productId === editing.id);
          if (!cancelled && match && warehouses.length > 0) {
            setWarehouseBalances(
              warehouses.map((w) => ({
                warehouseId: w.id,
                warehouseCode: w.code,
                warehouseName: w.name,
                isDefault: Boolean(w.isDefault),
                quantity: Number(match.byWarehouse?.[w.id] ?? 0) || 0,
              }))
            );
          }
        }
      } catch {
        // Quietly skip if inventory permission not granted
      } finally {
        if (!cancelled) setLoadingBalances(false);
      }
    };

    void loadDetails();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing?.id, dbConnected]);

  // Lazy-load global attributes when Specs Slideover opens
  useEffect(() => {
    if (!specsSlideoverOpen || !dbConnected || globalAttrs.length > 0) return;
    let cancelled = false;
    setLoadingGlobalAttrs(true);
    apiFetch('/api/attributes?type=item&limit=50')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setGlobalAttrs(data.items as GlobalAttributeTemplate[]);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingGlobalAttrs(false);
      });
    return () => {
      cancelled = true;
    };
  }, [specsSlideoverOpen, dbConnected, globalAttrs.length]);

  const effectiveStockPreview =
    draftProductType === 'variable' && draftVariants.length > 0
      ? draftVariants.reduce((sum, v) => sum + (v.stock || 0), 0)
      : draftStock;

  const variantPriceRange = useMemo(() => {
    if (draftProductType !== 'variable' || draftVariants.length === 0) {
      return formatVnd(draftPrice, locale);
    }
    const prices = draftVariants.map((v) => Number(v.price) || 0);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max
      ? formatVnd(min, locale)
      : `${formatVnd(min, locale)} – ${formatVnd(max, locale)}`;
  }, [draftProductType, draftVariants, draftPrice, locale]);

  const grossProfit = draftPrice > 0 && draftCostPrice > 0 ? draftPrice - draftCostPrice : 0;
  const profitMarginPct =
    draftPrice > 0 && draftCostPrice > 0
      ? Math.round(((draftPrice - draftCostPrice) / draftPrice) * 100)
      : null;

  const volumetricWeightG = useMemo(() => {
    if (draftLength <= 0 || draftWidth <= 0 || draftHeight <= 0) return 0;
    return Math.round(((draftLength * draftWidth * draftHeight) / 5000) * 1000);
  }, [draftLength, draftWidth, draftHeight]);

  const hasShippingConfigured =
    draftWeight > 0 || draftLength > 0 || draftWidth > 0 || draftHeight > 0;

  const hasSeoConfigured = Boolean(
    draftSeoTitle[editLocale]?.trim() ||
      draftSeoDesc[editLocale]?.trim() ||
      draftSeoKeywords.length > 0
  );

  const addTagChip = (raw: string) => {
    const tokens = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setDraftTags((prev) => {
      const seen = new Set(prev.map((x) => x.toLowerCase()));
      const next = [...prev];
      for (const tok of tokens) {
        if (!seen.has(tok.toLowerCase())) {
          seen.add(tok.toLowerCase());
          next.push(tok);
        }
      }
      return next;
    });
    setTagInput('');
  };

  const addSeoKeywordChip = (raw: string) => {
    const tokens = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setDraftSeoKeywords((prev) => {
      const seen = new Set(prev.map((x) => x.toLowerCase()));
      const next = [...prev];
      for (const tok of tokens) {
        if (!seen.has(tok.toLowerCase())) {
          seen.add(tok.toLowerCase());
          next.push(tok);
        }
      }
      return next;
    });
    setSeoKeywordInput('');
  };

  const handleAiAssist = async () => {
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
      const res = await generateProductSeoHybrid({
        nameVi: nameVi || nameEn,
        nameEn: nameEn || undefined,
        sku: draftSku.trim() || undefined,
        categoryName: categoryName || undefined,
        price: draftPrice > 0 ? draftPrice : undefined,
        tags: draftTags.length > 0 ? draftTags : undefined,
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
        vi: prev.vi?.trim() ? prev.vi : slugifyText(r.name.vi || nameVi || nameEn),
        en: prev.en?.trim() ? prev.en : slugifyText(r.name.en || nameEn || nameVi),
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
        setDraftSeoKeywords(r.seo.keywords);
      }
      const providerTag = res.providerLabel ? ` (${res.providerLabel})` : '';
      showToast(`${t('aiAssistSuccess')}${providerTag}`);
    } catch {
      showToast(t('aiAssistError'));
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    const cleanModel3dUrl = draftModel3dUrl.trim();
    const cleanModel3dPosterUrl = draftModel3dPosterUrl.trim();
    if (cleanModel3dUrl && !cleanModel3dPosterUrl) {
      showToast(t('prod3dPosterRequiredError'));
      setModel3dSlideoverOpen(true);
      return;
    }

    setSaving(true);
    try {
      const nextName: LocalizedText = { ...draftName };
      const nextSlug: LocalizedText = { ...draftSlug };
      const nextDesc: LocalizedText = { ...draftDesc };
      if (!Object.values(nextName).some((v) => v.trim())) {
        nextName[defaultContentLocale] = t('prodDefaultNameFallback');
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
        draftManageStock && effectiveStock <= 0 && draftStatus === 'active'
          ? 'out_of_stock'
          : draftStatus;

      const nextModel3d: ProductModel3DItem | null = cleanModel3dUrl
        ? {
            url: cleanModel3dUrl,
            format: draftModel3dFormat,
            posterUrl: cleanModel3dPosterUrl,
            ...(draftModel3dUsdzUrl.trim() ? { usdzUrl: draftModel3dUsdzUrl.trim() } : {}),
            ...(draftModel3dAssetId.trim() ? { assetId: draftModel3dAssetId.trim() } : {}),
            ...(draftModel3dPosterAssetId.trim()
              ? { posterAssetId: draftModel3dPosterAssetId.trim() }
              : {}),
            ...(draftModel3dUsdzAssetId.trim()
              ? { usdzAssetId: draftModel3dUsdzAssetId.trim() }
              : {}),
            autoRotate: draftModel3dAutoRotate,
            cameraControls: draftModel3dCameraControls,
            autoPlayAnimation: draftModel3dAutoPlay,
            ...(draftModel3dFileSize !== undefined ? { fileSizeBytes: draftModel3dFileSize } : {}),
            ...(draftModel3dChecksum.trim() ? { checksum: draftModel3dChecksum.trim() } : {}),
          }
        : null;

      const cleanGallery = draftGallery.map((g) => g.trim()).filter(Boolean);
      const cleanThumbnail = draftThumbnail.trim() || cleanGallery[0] || '';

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
        lastImportPrice: Math.max(0, Math.round(draftLastImportPrice)),
        stock: effectiveStock,
        lowStockThreshold: Math.max(0, Math.round(draftLowStock)),
        manageStock: draftManageStock,
        hasImei: draftHasImei,
        shipping: {
          weight: Math.max(0, Number(draftWeight) || 0),
          length: Math.max(0, Number(draftLength) || 0),
          width: Math.max(0, Number(draftWidth) || 0),
          height: Math.max(0, Number(draftHeight) || 0),
        },
        thumbnail: cleanThumbnail,
        gallery: cleanGallery,
        model3d: nextModel3d,
        tags: draftTags,
        attributes: cleanAttributes,
        options: cleanOptions,
        variants: cleanVariants,
        seo: {
          metaTitle: draftSeoTitle,
          metaDescription: draftSeoDesc,
          keywords: draftSeoKeywords,
        },
        status: computedStatus,
        editorPreference: draftEngine,
      };

      if (editing) {
        if (dbConnected) {
          const res = await apiFetch(`/api/products/${encodeURIComponent(editing.id)}`, {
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
            onSaved(data.item, true);
            showToast(t('toastSavedProduct'));
            onBack();
            return;
          }
        }
        onSaved({ ...editing, ...payload, updatedAt: new Date().toLocaleDateString('vi-VN') }, true);
      } else {
        if (dbConnected) {
          const res = await apiFetch('/api/products', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            showToast(data?.error || t('errorGeneric'));
            return;
          }
          if (data?.item) {
            onSaved(data.item, false);
            showToast(t('toastSavedProduct'));
            onBack();
            return;
          }
        }
        onSaved(
          { id: `prod-${Date.now()}`, ...payload, updatedAt: new Date().toLocaleDateString('vi-VN') },
          false
        );
      }

      showToast(t('toastSavedProduct'));
      onBack();
    } catch {
      showToast(t('errorGeneric'));
    } finally {
      setSaving(false);
    }
  };

  const totalImagesCount = new Set(
    [draftThumbnail, ...draftGallery].map((u) => u.trim()).filter(Boolean)
  ).size;

  const headerControls = (
    <div className="flex shrink-0 items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={aiGenerating}
        onClick={() => void handleAiAssist()}
        title={t('aiAssistProductHint')}
        aria-label={aiGenerating ? t('aiAssistGenerating') : t('aiAssistProductBtn')}
        className="h-7 w-7 shrink-0 rounded-md border-indigo-200 bg-indigo-50/70 p-0 text-xs font-normal text-indigo-700 hover:bg-indigo-100 sm:w-auto sm:gap-1.5 sm:px-2.5 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/20"
      >
        {aiGenerating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" />
        )}
        <span className="hidden sm:inline">
          {aiGenerating ? t('aiAssistGenerating') : t('aiAssistProductBtn')}
        </span>
      </Button>
      <EditLocaleDropdown
        value={editLocale}
        languages={enabledLanguages}
        onChange={setEditLocale}
        filledMap={Object.fromEntries(
          enabledLanguages.map((l) => [l.code, Boolean(draftName[l.code]?.trim())])
        )}
      />
    </div>
  );

  return (
    <>
      <FormWorkspace
        title={
          editing
            ? resolveLocalized(editing.name, locale, defaultContentLocale) || t('editProduct')
            : t('createProduct')
        }
        subtitle={
          editing
            ? `${editing.sku} · ${t('productModalDesc')}`
            : t('productModalDesc')
        }
        onBack={onBack}
        onSave={handleSave}
        saving={saving}
        headerExtra={headerControls}
        sidebar={
          <>
            {/* SIDEBAR 1: STATUS & ORGANIZATION */}
            <FormSection title={t('prodSectionPublishTitle')} icon={Tag}>
              <FormField label={t('fieldStatus')}>
                <AppSelect
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ProductItem['status'])}
                  className="h-9 w-full rounded-md text-xs"
                >
                  <option value="active">{t('productStatusActive')}</option>
                  <option value="draft">{t('productStatusDraft')}</option>
                  <option value="out_of_stock">{t('productStatusOut')}</option>
                </AppSelect>
              </FormField>

              <FormField label={t('fieldCategory')}>
                <AppSelect
                  value={draftCategoryId}
                  onChange={(e) => setDraftCategoryId(e.target.value)}
                  className="h-9 w-full rounded-md text-xs"
                >
                  <option value="">—</option>
                  {productCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {resolveLocalized(c.name, locale, defaultContentLocale)}
                    </option>
                  ))}
                </AppSelect>
              </FormField>

              <FormField label={t('prodTagsLabel')}>
                <div className="space-y-2">
                  {draftTags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {draftTags.map((tag, idx) => (
                        <span
                          key={`${tag}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-200"
                        >
                          <span>#{tag}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftTags((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="text-slate-400 hover:text-rose-500"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5">
                    <AppInput
                      type="text"
                      showCount={false}
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addTagChip(tagInput);
                        }
                      }}
                      placeholder="hanvico, ban-chay..."
                      className="h-8 flex-1 text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 shrink-0 rounded-md font-normal"
                      onClick={() => addTagChip(tagInput)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </FormField>
            </FormSection>

            {/* SIDEBAR 2: PRODUCT MEDIA (THUMBNAIL + GALLERY) */}
            <FormSection title={t('prodSectionMediaTitle')} icon={ImageIcon}>
              <MediaGalleryField
                thumbnail={draftThumbnail}
                onThumbnailChange={setDraftThumbnail}
                gallery={draftGallery}
                onGalleryChange={setDraftGallery}
                defaultFolder="products"
              />
            </FormSection>

            {/* SIDEBAR 3: QUICK SUMMARY */}
            <FormSection title={t('prodSectionSummaryTitle')} icon={BarChart3}>
              <dl className="divide-y divide-[var(--tm-hairline)] text-xs">
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-500 dark:text-slate-400">{t('fieldPrice')}</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {variantPriceRange}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-500 dark:text-slate-400">{t('prodGrossProfitLabel')}</dt>
                  <dd
                    className={cn(
                      'font-mono font-medium tabular-nums',
                      grossProfit > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : grossProfit < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500'
                    )}
                  >
                    {profitMarginPct !== null
                      ? `${formatVnd(grossProfit, locale)} (${profitMarginPct}%)`
                      : '—'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-500 dark:text-slate-400">{t('colStock')}</dt>
                  <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {draftManageStock ? `${effectiveStockPreview} ${draftUom || ''}` : '∞'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-500 dark:text-slate-400">
                    {t('prodSummaryVariantsCount')}
                  </dt>
                  <dd>
                    <button
                      type="button"
                      onClick={() => setVariantsSlideoverOpen(true)}
                      className="inline-flex items-center gap-1 font-mono tabular-nums text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <span>{draftProductType === 'variable' ? draftVariants.length : 0}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2">
                  <dt className="text-slate-500 dark:text-slate-400">
                    {t('prodSummaryImagesCount')}
                  </dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {totalImagesCount}
                  </dd>
                </div>
              </dl>
            </FormSection>
          </>
        }
      >
        {/* SECTION 1: GENERAL INFO & DESCRIPTION */}
        <FormSection
          title={t('prodSectionGeneralTitle')}
          description={t('prodSectionGeneralDesc')}
          icon={FileText}
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <FormField
              label={`${t('fieldProductName')} (${editLocale.toUpperCase()})`}
              required
              className="sm:col-span-2"
            >
              <AppInput
                type="text"
                value={draftName[editLocale] ?? ''}
                onChange={(e) =>
                  setDraftName((prev) => ({ ...prev, [editLocale]: e.target.value }))
                }
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>

            <FormField label={t('fieldSku')} required>
              <div className="flex items-center gap-1.5">
                <AppInput
                  type="text"
                  showCount={false}
                  value={draftSku}
                  onChange={(e) => setDraftSku(e.target.value.toUpperCase())}
                  className="h-9 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  title={t('prodAutoSkuBtn')}
                  onClick={() =>
                    setDraftSku(`ST-${String(Math.floor(1000 + Math.random() * 9000))}`)
                  }
                  className="h-9 w-9 shrink-0 rounded-md p-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </FormField>

            <FormField label="Barcode / EAN">
              <AppInput
                type="text"
                showCount={false}
                value={draftBarcode}
                onChange={(e) => setDraftBarcode(e.target.value)}
                placeholder="8934567890123"
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>

            <FormField label={t('prodUomLabel')}>
              <AppInput
                type="text"
                showCount={false}
                value={draftUom}
                onChange={(e) => setDraftUom(e.target.value)}
                placeholder={t('prodUomPlaceholder')}
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>

            <FormField label={`Slug URL (${editLocale.toUpperCase()})`}>
              <div className="flex items-center gap-1.5">
                <AppInput
                  type="text"
                  showCount={false}
                  value={draftSlug[editLocale] ?? ''}
                  onChange={(e) =>
                    setDraftSlug((prev) => ({ ...prev, [editLocale]: e.target.value }))
                  }
                  placeholder={t('prodSlugPlaceholder')}
                  className="h-9 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  title={t('autoGenerateSlug')}
                  onClick={() => {
                    const src = draftName[editLocale] || draftName[defaultContentLocale] || '';
                    if (src.trim()) {
                      setDraftSlug((prev) => ({ ...prev, [editLocale]: slugifyText(src) }));
                    }
                  }}
                  className="h-9 w-9 shrink-0 rounded-md p-0"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                </Button>
              </div>
            </FormField>
          </div>

          <FormField label={`${t('fieldDescription')} (${editLocale.toUpperCase()})`}>
            <RichTextEditor
              key={editLocale}
              value={draftDesc[editLocale] ?? ''}
              onChange={(html) => setDraftDesc((prev) => ({ ...prev, [editLocale]: html }))}
              engine={draftEngine}
              onEngineChange={setDraftEngine}
              allowEngineSwitch={allowEditorSwitch}
              minHeightClass="min-h-[200px]"
            />
          </FormField>
        </FormSection>

        {/* SECTION 2: PRICING & PROFIT MARGIN */}
        <FormSection
          title={t('prodSectionPricingTitle')}
          description={t('prodSectionPricingDesc')}
          icon={CircleDollarSign}
        >
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <FormField label={t('fieldPrice')} required>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftPrice}
                onChange={(e) => setDraftPrice(Number(e.target.value) || 0)}
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>

            <FormField label={t('fieldComparePrice')}>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftComparePrice}
                onChange={(e) => setDraftComparePrice(Number(e.target.value) || 0)}
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>

            <FormField
              label={t('prodCostPriceLabel')}
              labelRight={
                profitMarginPct !== null ? (
                  <span
                    className={cn(
                      'font-mono text-[11px] tabular-nums',
                      profitMarginPct >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {profitMarginPct}% {t('prodMarginSuffix')}
                  </span>
                ) : null
              }
            >
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftCostPrice}
                onChange={(e) => setDraftCostPrice(Number(e.target.value) || 0)}
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>

            <FormField label={t('prodLastImportPriceLabel')}>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftLastImportPrice}
                onChange={(e) => setDraftLastImportPrice(Number(e.target.value) || 0)}
                className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </FormField>
          </div>
        </FormSection>

        {/* SECTION 3: VARIANTS & OPTIONS SUMMARY (OPENS DEDICATED SLIDEOVER) */}
        <FormSection
          title={t('prodTypeTitle')}
          description={t('prodTypeHint')}
          icon={Layers}
          action={
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md text-xs font-normal"
              onClick={() => setVariantsSlideoverOpen(true)}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{t('prodConfigureVariantsBtn')}</span>
            </Button>
          }
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-3 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={
                  draftProductType === 'variable' ? t('prodTypeVariable') : t('prodTypeSimple')
                }
                tone={draftProductType === 'variable' ? 'accent' : 'neutral'}
                dot
              />
              {draftProductType === 'variable' && draftOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  {draftOptions.map((opt, idx) => (
                    <span
                      key={idx}
                      className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-1.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      {opt.title}: <strong className="font-mono font-normal">{opt.values.length}</strong>
                    </span>
                  ))}
                </div>
              )}
            </div>
            <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              {draftProductType === 'variable'
                ? `${draftVariants.length} ${t('prodVariantsSuffix')} · ${t('colStock')}: ${effectiveStockPreview}`
                : t('prodVariantsSimpleSummaryHint')}
            </span>
          </div>

          {draftProductType === 'variable' && draftVariants.length > 0 && (
            <div className="space-y-1.5">
              {draftVariants.slice(0, 5).map((v, idx) => (
                <div
                  key={`${v.sku}-${idx}`}
                  onClick={() => setVariantsSlideoverOpen(true)}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-3 py-2 text-xs transition-colors hover:border-indigo-500/40"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="h-8 w-8 shrink-0 overflow-hidden rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]">
                      <SmartImage
                        src={v.thumbnail}
                        alt={v.label}
                        preset="xs"
                        fit="cover"
                        containerClassName="h-full w-full"
                        fallbackIcon={<ImageIcon className="h-3.5 w-3.5 text-slate-400" />}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {v.label}
                      </p>
                      <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {v.sku}
                        {v.barcode ? ` · ${v.barcode}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-4 font-mono tabular-nums">
                    <span className="text-slate-900 dark:text-slate-100">
                      {formatVnd(v.price, locale)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('colStock')}: {v.stock}
                    </span>
                  </div>
                </div>
              ))}
              {draftVariants.length > 5 && (
                <button
                  type="button"
                  onClick={() => setVariantsSlideoverOpen(true)}
                  className="w-full rounded-md border border-dashed border-[var(--tm-hairline-strong)] py-1.5 text-center text-xs text-indigo-600 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-indigo-400"
                >
                  {t('prodVariantsViewAllBtn').replace('{n}', String(draftVariants.length))}
                </button>
              )}
            </div>
          )}
        </FormSection>

        {/* SECTION 4: INVENTORY & PER-WAREHOUSE STOCK */}
        <FormSection
          title={t('prodSectionInventoryTitle')}
          description={t('prodSectionInventoryDesc')}
          icon={Warehouse}
        >
          {!invCaps.trackingEnabled ? (
            <div className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/40 p-3 text-xs text-slate-600 dark:text-slate-300">
              {t('invPolicyOffNotice')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] p-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prodManageStockLabel')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {t('prodManageStockDesc')}
                  </p>
                </div>
                <Switch
                  checked={draftManageStock}
                  onCheckedChange={(checked) => setDraftManageStock(Boolean(checked))}
                />
              </div>

              <div className="flex items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] p-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prodHasImeiLabel')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {t('prodHasImeiDesc')}
                  </p>
                </div>
                <Switch
                  checked={draftHasImei}
                  onCheckedChange={(checked) => setDraftHasImei(Boolean(checked))}
                />
              </div>
            </div>
          )}

          {invCaps.trackingEnabled && draftManageStock && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <FormField
                label={t('fieldStock')}
                hint={
                  directStockLocked
                    ? t('invStockVoucherOnlyHint')
                    : draftProductType === 'variable' && draftVariants.length > 0
                      ? t('prodStockVariantsHint')
                      : undefined
                }
              >
                <AppInput
                  type="number"
                  min={0}
                  showCount={false}
                  disabled={
                    directStockLocked ||
                    (draftProductType === 'variable' && draftVariants.length > 0)
                  }
                  value={effectiveStockPreview}
                  onChange={(e) => setDraftStock(Number(e.target.value) || 0)}
                  className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 disabled:opacity-60 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </FormField>

              <FormField label={t('fieldLowStock')}>
                <AppInput
                  type="number"
                  min={0}
                  showCount={false}
                  value={draftLowStock}
                  onChange={(e) => setDraftLowStock(Number(e.target.value) || 0)}
                  className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs tabular-nums text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </FormField>
            </div>
          )}

          {invCaps.trackingEnabled && editing && (
            <div className="border-t border-[var(--tm-hairline)] pt-3">
              <h3 className="mb-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('prodStockByWarehouseTitle')}
              </h3>
              {loadingBalances ? (
                <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{t('loading')}</span>
                </div>
              ) : warehouseBalances.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('prodStockByWarehouseEmpty')}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border border-[var(--tm-hairline)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 text-[11px] font-medium text-slate-500">
                        <th className="px-3 py-2">Code</th>
                        <th className="px-3 py-2">{t('warehouseLabel')}</th>
                        <th className="px-3 py-2 text-right">{t('colStock')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--tm-hairline)]">
                      {warehouseBalances.map((row) => (
                        <tr key={row.warehouseId}>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                            {row.warehouseCode}
                          </td>
                          <td className="px-3 py-2 text-slate-800 dark:text-slate-200">
                            {row.warehouseName}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                            {row.quantity} {draftUom || ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </FormSection>

        {/* SECTION 5: ICON-DRIVEN ADVANCED CONFIGURATION HUB (MODALS & SLIDEOVERS) */}
        <FormSection
          title={t('prodAdvancedConfigTitle')}
          description={t('prodAdvancedConfigDesc')}
          icon={SlidersHorizontal}
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* Technical Specs Card -> Slideover */}
            <button
              type="button"
              onClick={() => setSpecsSlideoverOpen(true)}
              className="group flex items-start justify-between gap-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 text-left transition-colors hover:border-indigo-500/45 hover:bg-[var(--tm-surface-subtle)]/40"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-indigo-600 dark:text-indigo-400">
                  <SlidersHorizontal className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prodSpecsTitle')}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {draftAttributes.length > 0
                      ? `${draftAttributes.length} ${t('prodSpecsCountUnit')}`
                      : t('prodConfigNotSet')}
                  </p>
                </div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500" />
            </button>

            {/* Shipping & Dimensions Card -> Modal */}
            <button
              type="button"
              onClick={() => setShippingModalOpen(true)}
              className="group flex items-start justify-between gap-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 text-left transition-colors hover:border-indigo-500/45 hover:bg-[var(--tm-surface-subtle)]/40"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-emerald-600 dark:text-emerald-400">
                  <Truck className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prodSectionShippingTitle')}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {hasShippingConfigured
                      ? `${draftWeight}g · ${draftLength}×${draftWidth}×${draftHeight}cm`
                      : t('prodConfigNotSet')}
                  </p>
                </div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500" />
            </button>

            {/* 3D Model Card -> Slideover */}
            <button
              type="button"
              onClick={() => setModel3dSlideoverOpen(true)}
              className="group flex items-start justify-between gap-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 text-left transition-colors hover:border-indigo-500/45 hover:bg-[var(--tm-surface-subtle)]/40"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-amber-600 dark:text-amber-400">
                  <Box className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prod3dSectionTitle')}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {draftModel3dUrl
                      ? `${draftModel3dFormat.toUpperCase()} · ${t('prodConfigReady')}`
                      : t('prodConfigNotSet')}
                  </p>
                </div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500" />
            </button>

            {/* SEO & SERP Card -> Slideover */}
            <button
              type="button"
              onClick={() => setSeoSlideoverOpen(true)}
              className="group flex items-start justify-between gap-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 text-left transition-colors hover:border-indigo-500/45 hover:bg-[var(--tm-surface-subtle)]/40"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-sky-600 dark:text-sky-400">
                  <Globe className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prodSectionSeoTitle')}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {hasSeoConfigured
                      ? `${draftSeoKeywords.length} ${t('prodSeoKeywordsUnit')} · ${t('prodConfigReady')}`
                      : t('prodConfigAutoFallback')}
                  </p>
                </div>
              </div>
              <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500" />
            </button>
          </div>
        </FormSection>
      </FormWorkspace>

      {/* DEDICATED VARIANTS SLIDEOVER */}
      <ProductVariantsSlideover
        open={variantsSlideoverOpen}
        onClose={() => setVariantsSlideoverOpen(false)}
        productName={draftName[editLocale] || draftName[defaultContentLocale] || ''}
        baseSku={draftSku}
        basePrice={draftPrice}
        baseCompareAtPrice={draftComparePrice}
        baseCostPrice={draftCostPrice}
        baseStock={draftStock}
        baseThumbnail={draftThumbnail}
        productType={draftProductType}
        options={draftOptions}
        variants={draftVariants}
        dbConnected={dbConnected}
        showToast={showToast}
        onApply={(next) => {
          setDraftProductType(next.productType);
          setDraftOptions(next.options);
          setDraftVariants(next.variants);
          setVariantsSlideoverOpen(false);
          showToast(t('prodVariantsAppliedDraftToast'));
        }}
      />

      {/* TECHNICAL SPECS SLIDEOVER */}
      <ResponsiveSlideover
        open={specsSlideoverOpen}
        onClose={() => setSpecsSlideoverOpen(false)}
        title={t('prodSpecsTitle')}
        subtitle={t('prodSpecsSlideoverDesc')}
        maxWidthClass="max-w-2xl"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 rounded-md font-normal"
              onClick={() =>
                setDraftAttributes((prev) => [...prev, { k: '', v: '', g: '' }])
              }
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('prodAddSpecBtn')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={() => setSpecsSlideoverOpen(false)}
            >
              {t('close')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {(loadingGlobalAttrs || globalAttrs.length > 0) && (
            <div className="space-y-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('prodSpecsGlobalQuickAdd')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {loadingGlobalAttrs ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                ) : (
                  globalAttrs.slice(0, 12).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() =>
                        setDraftAttributes((prev) => [
                          ...prev,
                          { k: tpl.title, v: tpl.values?.[0] ?? '', g: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2 py-0.5 text-[11px] text-slate-700 transition-colors hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
                    >
                      <Plus className="h-2.5 w-2.5" />
                      <span>{tpl.title}</span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {draftAttributes.length === 0 ? (
            <div className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] py-10 text-center">
              <SlidersHorizontal className="mx-auto mb-2 h-6 w-6 text-slate-400" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('prodSpecsEmptyHint')}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {draftAttributes.map((attr, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-2.5 sm:grid-cols-12"
                >
                  <div className="sm:col-span-3">
                    <AppInput
                      type="text"
                      showCount={false}
                      value={attr.g ?? ''}
                      onChange={(e) =>
                        setDraftAttributes((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, g: e.target.value } : a))
                        )
                      }
                      placeholder={t('prodSpecGroupPlaceholder')}
                      className="h-8 w-full text-xs"
                    />
                  </div>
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
                      placeholder={t('prodSpecKeyPlaceholder')}
                      className="h-8 w-full text-xs"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <AppInput
                      type="text"
                      showCount={false}
                      value={attr.v}
                      onChange={(e) =>
                        setDraftAttributes((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, v: e.target.value } : a))
                        )
                      }
                      placeholder={t('prodSpecValuePlaceholder')}
                      className="h-8 w-full text-xs"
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
      </ResponsiveSlideover>

      {/* SHIPPING & DIMENSIONS MODAL */}
      <ResponsiveModal
        open={shippingModalOpen}
        onClose={() => setShippingModalOpen(false)}
        title={t('prodSectionShippingTitle')}
        description={t('prodSectionShippingDesc')}
        size="md"
        footer={
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={() => setShippingModalOpen(false)}
            >
              {t('close')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3.5">
            <FormField label={t('prodWeightLabel')}>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftWeight}
                onChange={(e) => setDraftWeight(Number(e.target.value) || 0)}
                className="h-9 w-full font-mono text-xs tabular-nums"
              />
            </FormField>
            <FormField label={t('prodLengthLabel')}>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftLength}
                onChange={(e) => setDraftLength(Number(e.target.value) || 0)}
                className="h-9 w-full font-mono text-xs tabular-nums"
              />
            </FormField>
            <FormField label={t('prodWidthLabel')}>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftWidth}
                onChange={(e) => setDraftWidth(Number(e.target.value) || 0)}
                className="h-9 w-full font-mono text-xs tabular-nums"
              />
            </FormField>
            <FormField label={t('prodHeightLabel')}>
              <AppInput
                type="number"
                min={0}
                showCount={false}
                value={draftHeight}
                onChange={(e) => setDraftHeight(Number(e.target.value) || 0)}
                className="h-9 w-full font-mono text-xs tabular-nums"
              />
            </FormField>
          </div>

          <div className="flex items-center justify-between rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-3 py-2.5 text-xs">
            <span className="text-slate-600 dark:text-slate-300">
              {t('prodShippingVolumetricLabel')}
            </span>
            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
              {volumetricWeightG > 0 ? `${volumetricWeightG.toLocaleString()} g` : '—'}
            </span>
          </div>
        </div>
      </ResponsiveModal>

      {/* 3D MODEL SLIDEOVER */}
      <ResponsiveSlideover
        open={model3dSlideoverOpen}
        onClose={() => setModel3dSlideoverOpen(false)}
        title={t('prod3dSectionTitle')}
        subtitle={t('prod3dSectionSubtitle')}
        maxWidthClass="max-w-2xl"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setMediaPickerTarget({ mode: 'model3d' })}
                className="h-8 rounded-md font-normal"
              >
                <Box className="h-3.5 w-3.5" />
                <span>{t('prod3dPickFile')}</span>
              </Button>
              {draftModel3dUrl && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDraftModel3dUrl('');
                    setDraftModel3dPosterUrl('');
                    setDraftModel3dUsdzUrl('');
                    setDraftModel3dAssetId('');
                    setDraftModel3dPosterAssetId('');
                    setDraftModel3dUsdzAssetId('');
                    setDraftModel3dFileSize(undefined);
                    setDraftModel3dChecksum('');
                    setShow3dLivePreview(false);
                  }}
                  className="h-8 rounded-md font-normal text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('prod3dUnlinkBtn')}</span>
                </Button>
              )}
            </div>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={() => setModel3dSlideoverOpen(false)}
            >
              {t('close')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <FormField label={t('prod3dUrlLabel')} className="sm:col-span-3">
              <AppInput
                type="text"
                showCount={false}
                value={draftModel3dUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  setDraftModel3dUrl(val);
                  setDraftModel3dAssetId('');
                  if (val.toLowerCase().split('?')[0].endsWith('.gltf')) {
                    setDraftModel3dFormat('gltf');
                  } else if (val.toLowerCase().split('?')[0].endsWith('.glb')) {
                    setDraftModel3dFormat('glb');
                  }
                }}
                placeholder="https://... /api/media/file/.../model.glb"
                className="h-9 w-full font-mono text-xs"
              />
            </FormField>

            <FormField label={t('prod3dFormatLabel')}>
              <AppSelect
                value={draftModel3dFormat}
                onChange={(e) =>
                  setDraftModel3dFormat(e.target.value === 'gltf' ? 'gltf' : 'glb')
                }
                className="h-9 rounded-md font-mono text-xs"
              >
                <option value="glb">GLB (Binary)</option>
                <option value="gltf">glTF (JSON)</option>
              </AppSelect>
            </FormField>
          </div>

          {draftModel3dUrl && (
            <div className="space-y-3 border-t border-[var(--tm-hairline)] pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {t('prod3dPosterLabel')} *
                  </span>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('prod3dPosterHint')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {draftThumbnail && draftModel3dPosterUrl !== draftThumbnail && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setDraftModel3dPosterUrl(draftThumbnail);
                        setDraftModel3dPosterAssetId('');
                      }}
                      className="h-7 rounded-md font-normal"
                    >
                      <span>{t('prod3dUseProductThumb')}</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setMediaPickerTarget({ mode: 'model3dPoster' })}
                    className="h-7 rounded-md font-normal"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>{t('prod3dPickPoster')}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-md border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]">
                  <SmartImage
                    src={draftModel3dPosterUrl}
                    alt="3D Poster"
                    preset="thumb"
                    fit="cover"
                    containerClassName="h-full w-full"
                    fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
                  />
                </div>
                <AppInput
                  type="text"
                  showCount={false}
                  value={draftModel3dPosterUrl}
                  onChange={(e) => {
                    setDraftModel3dPosterUrl(e.target.value);
                    setDraftModel3dPosterAssetId('');
                  }}
                  placeholder="https://... /api/media/file/.../poster.webp"
                  className="h-8 flex-1 font-mono text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('prod3dUsdzLabel')}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setMediaPickerTarget({ mode: 'model3dUsdz' })}
                  className="h-7 rounded-md font-normal"
                >
                  <Box className="h-3 w-3" />
                  <span>{t('prod3dPickUsdz')}</span>
                </Button>
              </div>
              <AppInput
                type="text"
                showCount={false}
                value={draftModel3dUsdzUrl}
                onChange={(e) => {
                  setDraftModel3dUsdzUrl(e.target.value);
                  setDraftModel3dUsdzAssetId('');
                }}
                placeholder="https://... /api/media/file/.../model.usdz"
                className="h-8 w-full font-mono text-xs"
              />

              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draftModel3dCameraControls}
                    onChange={(e) => setDraftModel3dCameraControls(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-indigo-600"
                  />
                  <span>{t('prod3dCameraControls')}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draftModel3dAutoRotate}
                    onChange={(e) => setDraftModel3dAutoRotate(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-indigo-600"
                  />
                  <span>{t('prod3dAutoRotate')}</span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={draftModel3dAutoPlay}
                    onChange={(e) => setDraftModel3dAutoPlay(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-indigo-600"
                  />
                  <span>{t('prod3dAutoPlayAnimation')}</span>
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant={show3dLivePreview ? 'default' : 'outline'}
                  onClick={() => setShow3dLivePreview((v) => !v)}
                  className="ml-auto h-7 rounded-md font-normal"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>
                    {show3dLivePreview ? t('prod3dHidePreview') : t('prod3dOpenPreview')}
                  </span>
                </Button>
              </div>

              {show3dLivePreview && (
                <LazyModel3DPreview
                  url={draftModel3dUrl}
                  posterUrl={draftModel3dPosterUrl || draftThumbnail}
                  usdzUrl={draftModel3dUsdzUrl || undefined}
                  autoRotate={draftModel3dAutoRotate}
                  cameraControls={draftModel3dCameraControls}
                  autoPlayAnimation={draftModel3dAutoPlay}
                />
              )}
            </div>
          )}
        </div>
      </ResponsiveSlideover>

      {/* SEO & SERP SLIDEOVER */}
      <ResponsiveSlideover
        open={seoSlideoverOpen}
        onClose={() => setSeoSlideoverOpen(false)}
        title={`${t('prodSectionSeoTitle')} (${editLocale.toUpperCase()})`}
        subtitle={t('prodSectionSeoDesc')}
        maxWidthClass="max-w-xl"
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={aiGenerating}
              onClick={() => void handleAiAssist()}
              className="h-8 rounded-md font-normal"
            >
              {aiGenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>{aiGenerating ? t('aiAssistGenerating') : t('aiAssistProductBtn')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={() => setSeoSlideoverOpen(false)}
            >
              {t('close')}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('prodSearchPreviewLabel')}
            </p>
            <p className="mt-1 truncate text-sm font-medium text-indigo-600 dark:text-indigo-400">
              {draftSeoTitle[editLocale] ||
                draftName[editLocale] ||
                t('prodSearchTitleFallback')}
            </p>
            <SeoPreviewUrl
              path={`products/${draftSlug[editLocale] || slugifyText(draftName[editLocale] || 'san-pham')}`}
              adminDetailPath={editing ? `/products/${editing.id}` : undefined}
            />
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
              {draftSeoDesc[editLocale] || t('prodSearchDescFallback')}
            </p>
          </div>

          <FormField label={`Meta Title (${editLocale.toUpperCase()})`}>
            <AppInput
              type="text"
              maxLength={120}
              value={draftSeoTitle[editLocale] ?? ''}
              onChange={(e) =>
                setDraftSeoTitle((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              placeholder={t('prodMetaTitlePlaceholder')}
              className="h-9 w-full text-xs"
            />
          </FormField>

          <FormField label={`Meta Description (${editLocale.toUpperCase()})`}>
            <AppTextarea
              rows={3}
              maxLength={320}
              value={draftSeoDesc[editLocale] ?? ''}
              onChange={(e) =>
                setDraftSeoDesc((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              placeholder={t('prodMetaDescPlaceholder')}
              className="w-full text-xs"
            />
          </FormField>

          <FormField label={t('prodKeywordsLabel')} hint={t('seoKeywordsHint')}>
            <div className="space-y-2">
              {draftSeoKeywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {draftSeoKeywords.map((kw, idx) => (
                    <span
                      key={`${kw}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-700 dark:text-indigo-200"
                    >
                      <span>{kw}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftSeoKeywords((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded p-0.5 hover:bg-indigo-500/20"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <AppInput
                  type="text"
                  showCount={false}
                  value={seoKeywordInput}
                  onChange={(e) => setSeoKeywordInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addSeoKeywordChip(seoKeywordInput);
                    }
                  }}
                  placeholder={t('seoKeywordsPlaceholder')}
                  className="h-8 flex-1 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 shrink-0 rounded-md font-normal"
                  onClick={() => addSeoKeywordChip(seoKeywordInput)}
                >
                  {t('seoKeywordAddBtn')}
                </Button>
              </div>
            </div>
          </FormField>
        </div>
      </ResponsiveSlideover>

      {/* MEDIA PICKER FOR 3D ASSETS */}
      <MediaPickerModal
        open={Boolean(mediaPickerTarget)}
        onClose={() => setMediaPickerTarget(null)}
        multiple={false}
        defaultFolder="products"
        resourceTypeFilter={
          mediaPickerTarget?.mode === 'model3d' || mediaPickerTarget?.mode === 'model3dUsdz'
            ? 'model3d'
            : 'image'
        }
        selectedUrls={
          mediaPickerTarget?.mode === 'model3d'
            ? draftModel3dUrl
              ? [draftModel3dUrl]
              : []
            : mediaPickerTarget?.mode === 'model3dPoster'
              ? draftModel3dPosterUrl
                ? [draftModel3dPosterUrl]
                : []
              : mediaPickerTarget?.mode === 'model3dUsdz'
                ? draftModel3dUsdzUrl
                  ? [draftModel3dUsdzUrl]
                  : []
                : []
        }
        onSelect={(picked) => {
          if (!mediaPickerTarget || picked.length === 0) return;
          const first = picked[0];
          if (mediaPickerTarget.mode === 'model3d') {
            const lowerUrl = first.url.toLowerCase().split('?')[0];
            if (lowerUrl.endsWith('.usdz')) {
              showToast(t('prod3dMustBeGlbOrGltf'));
              return;
            }
            setDraftModel3dUrl(first.url);
            setDraftModel3dFormat(lowerUrl.endsWith('.gltf') ? 'gltf' : 'glb');
            setDraftModel3dAssetId(first.id);
            setDraftModel3dFileSize(first.sizeBytes ?? first.sizeKb * 1024);
            setDraftModel3dChecksum(first.checksum ?? '');
            if (!draftModel3dPosterUrl && draftThumbnail) {
              setDraftModel3dPosterUrl(draftThumbnail);
            }
          } else if (mediaPickerTarget.mode === 'model3dPoster') {
            setDraftModel3dPosterUrl(first.url);
            setDraftModel3dPosterAssetId(first.id);
          } else if (mediaPickerTarget.mode === 'model3dUsdz') {
            setDraftModel3dUsdzUrl(first.url);
            setDraftModel3dUsdzAssetId(first.id);
          }
          setMediaPickerTarget(null);
        }}
      />
    </>
  );
}
