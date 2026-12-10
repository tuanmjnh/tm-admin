'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Box,
  Edit3,
  Eye,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { CHROME_AI_ERROR_KEY_MAP, generateProductSeoHybrid } from '@/lib/hybridAi';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import type { EditorEngine } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import {
  slugifyText,
  type CategoryItem,
  type ProductAttributeItem,
  type ProductItem,
  type ProductModel3DItem,
  type ProductOptionItem,
  type ProductVariantItem,
} from '../../types';

const LazyModel3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[16/10] w-full items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-[#0e1118]">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
    </div>
  ),
});

interface ProductFormModalProps {
  open: boolean;
  editing: ProductItem | null;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  dbConnected: boolean;
  onClose: () => void;
  onSaved: (item: ProductItem, isEdit: boolean) => void;
  showToast: (msg: string) => void;
}

export function ProductFormModal({
  open,
  editing,
  categories,
  defaultEditor,
  allowEditorSwitch,
  dbConnected,
  onClose,
  onSaved,
  showToast,
}: ProductFormModalProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();

  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product'),
    [categories]
  );

  const [modalTab, setModalTab] = useState<'general' | 'media' | 'model3d' | 'variants' | 'seo'>(
    'general'
  );
  const [editLocale, setEditLocale] = useState<string>(() =>
    editing
      ? enabledLanguages.some((l) => l.code === locale)
        ? locale
        : defaultContentLocale
      : defaultContentLocale
  );
  const [draftSku, setDraftSku] = useState(() =>
    editing ? editing.sku : `ST-${String(Math.floor(100 + Math.random() * 900))}`
  );
  const [draftBarcode, setDraftBarcode] = useState(() => editing?.barcode ?? '');
  const [draftUom, setDraftUom] = useState(() => editing?.uom ?? '');
  const [draftProductType, setDraftProductType] = useState<'simple' | 'variable'>(() =>
    editing && (editing.productType === 'variable' || (editing.variants && editing.variants.length > 0))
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
  const [draftPrice, setDraftPrice] = useState<number>(() => editing?.price ?? 0);
  const [draftComparePrice, setDraftComparePrice] = useState<number>(() =>
    editing?.compareAtPrice ?? 0
  );
  const [draftCostPrice, setDraftCostPrice] = useState<number>(() => editing?.costPrice ?? 0);
  const [draftStock, setDraftStock] = useState<number>(() => (editing ? editing.stock : 10));
  const [draftLowStock, setDraftLowStock] = useState<number>(() =>
    editing ? editing.lowStockThreshold : 5
  );
  const [draftThumbnail, setDraftThumbnail] = useState(() => editing?.thumbnail ?? '');
  const [draftGallery, setDraftGallery] = useState<string[]>(() =>
    editing && Array.isArray(editing.gallery) ? [...editing.gallery] : []
  );
  const [draftTags, setDraftTags] = useState(() =>
    editing && Array.isArray(editing.tags) ? editing.tags.join(', ') : ''
  );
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
  const [draftSeoTitle, setDraftSeoTitle] = useState<LocalizedText>(() => ({
    ...(editing?.seo?.metaTitle ?? {}),
  }));
  const [draftSeoDesc, setDraftSeoDesc] = useState<LocalizedText>(() => ({
    ...(editing?.seo?.metaDescription ?? {}),
  }));
  const [draftSeoKeywords, setDraftSeoKeywords] = useState(() =>
    editing && Array.isArray(editing.seo?.keywords) ? editing.seo.keywords.join(', ') : ''
  );
  const [draftStatus, setDraftStatus] = useState<ProductItem['status']>(() =>
    editing ? editing.status : 'active'
  );
  const [draftEngine, setDraftEngine] = useState<EditorEngine>(() =>
    editing ? editing.editorPreference : defaultEditor
  );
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

  const [aiGenerating, setAiGenerating] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<
    | null
    | { mode: 'thumbnail' }
    | { mode: 'gallery' }
    | { mode: 'variant'; index: number }
    | { mode: 'model3d' }
    | { mode: 'model3dPoster' }
    | { mode: 'model3dUsdz' }
  >(null);

  const handleGenerateVariantMatrix = () => {
    const validOpts = draftOptions
      .map((o) => ({
        title: o.title.trim(),
        code: slugifyText(o.code || o.title) || 'opt',
        values: o.values.map((v) => v.trim()).filter(Boolean),
      }))
      .filter((o) => o.title && o.values.length > 0);

    if (validOpts.length === 0) {
      showToast(t('prodNeedOptionToast'));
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
      `${t('prodGeneratedVariantsToastPrefix')} ${generated.length} ${t('prodGeneratedVariantsToastSuffix')}`
    );
  };

  const handleSave = async () => {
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
      effectiveStock <= 0 && draftStatus === 'active' ? 'out_of_stock' : draftStatus;

    const tags = draftTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const seoKeywords = draftSeoKeywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const cleanModel3dUrl = draftModel3dUrl.trim();
    const cleanModel3dPosterUrl = draftModel3dPosterUrl.trim();
    if (cleanModel3dUrl && !cleanModel3dPosterUrl) {
      setModalTab('model3d');
      showToast(t('prod3dPosterRequiredError'));
      return;
    }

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
          ...(draftModel3dUsdzAssetId.trim() ? { usdzAssetId: draftModel3dUsdzAssetId.trim() } : {}),
          autoRotate: draftModel3dAutoRotate,
          cameraControls: draftModel3dCameraControls,
          autoPlayAnimation: draftModel3dAutoPlay,
          ...(draftModel3dFileSize !== undefined ? { fileSizeBytes: draftModel3dFileSize } : {}),
          ...(draftModel3dChecksum.trim() ? { checksum: draftModel3dChecksum.trim() } : {}),
        }
      : null;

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
      model3d: nextModel3d,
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
          const data = await res.json().catch(() => null);
          if (!res.ok) {
            showToast(data?.error || t('errorGeneric'));
            return;
          }
          if (data?.item) {
            onSaved(data.item, true);
            showToast(t('toastSavedProduct'));
            onClose();
            return;
          }
        } catch {
          // Fall back locally
        }
      }
      onSaved({ ...editing, ...payload, updatedAt: '25/11/2026' }, true);
    } else {
      if (dbConnected) {
        try {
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
            onClose();
            return;
          }
        } catch {
          // Fall back locally
        }
      }
      onSaved({ id: `prod-${Date.now()}`, ...payload, updatedAt: '25/11/2026' }, false);
    }

    showToast(t('toastSavedProduct'));
    onClose();
  };

  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={onClose}
        title={editing ? t('editProduct') : t('createProduct')}
        description={t('productModalDesc')}
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={onClose}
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
                  { id: 'general', label: t('prodTabGeneral'), icon: Edit3 },
                  {
                    id: 'media',
                    label: `${t('prodTabMedia')} (${(draftThumbnail ? 1 : 0) + draftGallery.length})`,
                    icon: ImageIcon,
                  },
                  {
                    id: 'model3d',
                    label: draftModel3dUrl ? `${t('prodTabModel3d')} (1)` : t('prodTabModel3d'),
                    icon: Box,
                  },
                  {
                    id: 'variants',
                    label: `${t('prodTabVariants')} (${draftVariants.length})`,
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
                          (res.chromeErrorCode
                            ? t(CHROME_AI_ERROR_KEY_MAP[res.chromeErrorCode])
                            : '') ||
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
                    <span>{t('prodCostPriceLabel')}</span>
                    {draftPrice > 0 && draftCostPrice > 0 && (
                      <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                        {Math.round(((draftPrice - draftCostPrice) / draftPrice) * 100)}%{' '}
                        {t('prodMarginSuffix')}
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
                    {t('prodUomLabel')}
                  </span>
                  <AppInput
                    type="text"
                    value={draftUom}
                    onChange={(e) => setDraftUom(e.target.value)}
                    placeholder={t('prodUomPlaceholder')}
                    className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('fieldStock')}
                    {draftProductType === 'variable' && draftVariants.length > 0 && (
                      <span className="ml-1 font-normal text-slate-400">
                        ({t('prodStockVariantsHint')})
                      </span>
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
                  {t('prodTagsLabel')}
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
                      {t('prodThumbTitle')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('prodThumbHint')}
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
                      <span>{t('prodPickMediaBtn')}</span>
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
                        <span>{t('prodClearBtn')}</span>
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="h-28 w-40 shrink-0 overflow-hidden rounded-lg border border-[var(--tm-hairline)]">
                    <SmartImage
                      src={draftThumbnail}
                      alt="Thumbnail preview"
                      preset="card"
                      fit="cover"
                      zoomable={Boolean(draftThumbnail)}
                      containerClassName="h-full w-full"
                      fallbackIcon={<ImageIcon className="h-6 w-6 text-slate-400" />}
                    />
                  </div>
                  <div className="flex-1">
                    <AppInput
                      type="text"
                      value={draftThumbnail}
                      onChange={(e) => setDraftThumbnail(e.target.value)}
                      placeholder="https://... /api/media/file/..."
                      className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--tm-hairline)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {t('prodGalleryTitle')} ({draftGallery.length}/20)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('prodGalleryHint')}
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
                    <span>{t('prodGalleryAddBtn')}</span>
                  </Button>
                </div>

                {draftGallery.length === 0 ? (
                  <p className="mt-3 rounded-md border border-dashed border-[var(--tm-hairline-strong)] py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    {t('prodGalleryEmpty')}
                  </p>
                ) : (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {draftGallery.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="group relative aspect-square overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]"
                      >
                        <SmartImage
                          src={imgUrl}
                          alt={`Gallery ${idx + 1}`}
                          preset="card"
                          fit="cover"
                          zoomable
                          showZoomHint={false}
                          lightboxItems={draftGallery}
                          lightboxIndex={idx}
                          containerClassName="h-full w-full"
                        />
                        <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                          <button
                            type="button"
                            title={t('prodSetThumbTitle')}
                            onClick={() => setDraftThumbnail(imgUrl)}
                            className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/70 text-amber-300 hover:bg-slate-900"
                          >
                            <Star className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title={t('prodRemoveImgTitle')}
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

          {/* TAB 2B: 3D MODEL (GLB / GLTF + POSTER + OPTIONAL USDZ) */}
          {modalTab === 'model3d' && (
            <div className="space-y-4">
              <div className="rounded-lg border border-[var(--tm-hairline)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {t('prod3dSectionTitle')}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('prod3dSectionSubtitle')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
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
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                  <label className="block sm:col-span-3">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('prod3dUrlLabel')}
                    </span>
                    <AppInput
                      type="text"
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
                      className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t('prod3dFormatLabel')}
                    </span>
                    <AppSelect
                      value={draftModel3dFormat}
                      onChange={(e) =>
                        setDraftModel3dFormat(e.target.value === 'gltf' ? 'gltf' : 'glb')
                      }
                      className="mt-1.5 h-9 rounded-md font-mono text-xs"
                    >
                      <option value="glb">GLB (Binary)</option>
                      <option value="gltf">glTF (JSON)</option>
                    </AppSelect>
                  </label>
                </div>

                {/* REQUIRED POSTER FALLBACK */}
                <div className="mt-4 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3">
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
                  <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row sm:items-center">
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
                    <div className="flex-1">
                      <AppInput
                        type="text"
                        value={draftModel3dPosterUrl}
                        onChange={(e) => {
                          setDraftModel3dPosterUrl(e.target.value);
                          setDraftModel3dPosterAssetId('');
                        }}
                        placeholder="https://... /api/media/file/.../poster.webp"
                        className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 font-mono text-xs dark:bg-[#0d1017]"
                      />
                    </div>
                  </div>
                </div>

                {/* OPTIONAL APPLE AR USDZ */}
                <div className="mt-3">
                  <div className="flex items-center justify-between gap-2">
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
                    value={draftModel3dUsdzUrl}
                    onChange={(e) => {
                      setDraftModel3dUsdzUrl(e.target.value);
                      setDraftModel3dUsdzAssetId('');
                    }}
                    placeholder="https://... /api/media/file/.../model.usdz"
                    className="mt-1.5 h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 font-mono text-xs dark:bg-[#0d1017]"
                  />
                </div>

                {/* VIEWER OPTIONS */}
                <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[var(--tm-hairline)] pt-3 text-xs text-slate-700 dark:text-slate-300">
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
                </div>

                {/* ON-DEMAND LAZY 3D PREVIEW */}
                {draftModel3dUrl && (
                  <div className="mt-4 space-y-2 border-t border-[var(--tm-hairline)] pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                        {t('prod3dPreviewTitle')}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant={show3dLivePreview ? 'default' : 'outline'}
                        onClick={() => setShow3dLivePreview((v) => !v)}
                        className="h-7 rounded-md font-normal"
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
            </div>
          )}

          {/* TAB 3: VARIANTS, OPTIONS & TECHNICAL ATTRIBUTES */}
          {modalTab === 'variants' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] p-3">
                <div>
                  <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {t('prodTypeTitle')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('prodTypeHint')}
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
                    {t('prodTypeSimple')}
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
                    {t('prodTypeVariable')}
                  </button>
                </div>
              </div>

              {draftProductType === 'variable' && (
                <div className="space-y-4 rounded-lg border border-[var(--tm-hairline)] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {t('prodOptionsTitle')}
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
                        <span>{t('prodAddOptionBtn')}</span>
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleGenerateVariantMatrix}
                        className="h-7 rounded-md text-xs font-normal"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>{t('prodGenerateVariantsBtn')}</span>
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
                          placeholder={t('prodOptionNamePlaceholder')}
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
                          placeholder={t('prodOptionValuesPlaceholder')}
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
                        {t('prodVariantsListTitle')} ({draftVariants.length})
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
                              label: `${t('prodVariantColLabelPrefix')} ${prev.length + 1}`,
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
                        <span>{t('prodAddVariantBtn')}</span>
                      </Button>
                    </div>

                    {draftVariants.length > 0 && (
                      <div className="overflow-x-auto rounded-lg border border-[var(--tm-hairline)]">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 text-[11px] font-medium text-slate-500">
                              <th className="px-2.5 py-2">{t('prodVariantColImage')}</th>
                              <th className="px-2.5 py-2">{t('prodVariantColName')}</th>
                              <th className="px-2.5 py-2">SKU</th>
                              <th className="px-2.5 py-2">{t('colPrice')}</th>
                              <th className="px-2.5 py-2">{t('prodCostLabel')}</th>
                              <th className="px-2.5 py-2">{t('colStock')}</th>
                              <th className="px-2.5 py-2" />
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
                                    <SmartImage
                                      src={v.thumbnail}
                                      alt={v.label}
                                      preset="xs"
                                      fit="cover"
                                      containerClassName="h-full w-full"
                                      fallbackIcon={<ImageIcon className="h-3.5 w-3.5 text-slate-400" />}
                                    />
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
                    {t('prodSpecsTitle')}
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
                    <span>{t('prodAddSpecBtn')}</span>
                  </Button>
                </div>

                {draftAttributes.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('prodSpecsEmptyHint')}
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
                            placeholder={t('prodSpecKeyPlaceholder')}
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
                            placeholder={t('prodSpecValuePlaceholder')}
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
                  {t('prodSearchPreviewLabel')}
                </p>
                <p className="mt-1 truncate text-sm font-medium text-indigo-600 dark:text-indigo-400">
                  {draftSeoTitle[editLocale] ||
                    draftName[editLocale] ||
                    t('prodSearchTitleFallback')}
                </p>
                <p className="truncate font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  /products/{draftSlug[editLocale] || slugifyText(draftName[editLocale] || 'san-pham')}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                  {draftSeoDesc[editLocale] || t('prodSearchDescFallback')}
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
                  placeholder={t('prodSlugPlaceholder')}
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
                  placeholder={t('prodMetaTitlePlaceholder')}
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
                  placeholder={t('prodMetaDescPlaceholder')}
                  className="mt-1.5 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white p-3 text-xs dark:bg-[#0d1017]"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('prodKeywordsLabel')}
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
        resourceTypeFilter={
          mediaPickerTarget?.mode === 'model3d' || mediaPickerTarget?.mode === 'model3dUsdz'
            ? 'model3d'
            : mediaPickerTarget?.mode === 'model3dPoster' ||
                mediaPickerTarget?.mode === 'thumbnail' ||
                mediaPickerTarget?.mode === 'gallery' ||
                mediaPickerTarget?.mode === 'variant'
              ? 'image'
              : 'all'
        }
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
                : mediaPickerTarget?.mode === 'model3d'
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
          if (mediaPickerTarget.mode === 'thumbnail') {
            setDraftThumbnail(first.url);
          } else if (mediaPickerTarget.mode === 'gallery') {
            const urls = picked.map((p) => p.url);
            setDraftGallery((prev) => Array.from(new Set([...prev, ...urls])).slice(0, 20));
          } else if (mediaPickerTarget.mode === 'variant') {
            const idx = mediaPickerTarget.index;
            setDraftVariants((prev) =>
              prev.map((v, i) => (i === idx ? { ...v, thumbnail: first.url } : v))
            );
          } else if (mediaPickerTarget.mode === 'model3d') {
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
