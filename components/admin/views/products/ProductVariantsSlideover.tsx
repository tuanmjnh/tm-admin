'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  CheckCheck,
  Copy,
  Edit3,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { MediaPickerModal } from '@/components/tm-ui/MediaPickerModal';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import {
  formatVnd,
  slugifyText,
  type ProductOptionItem,
  type ProductVariantItem,
} from '../../types';

interface GlobalOptionTemplate {
  id: string;
  title: string;
  code: string;
  values: Array<{ label: string; value?: string; color?: string } | string>;
}

export interface ProductVariantsSlideoverProps {
  open: boolean;
  onClose: () => void;
  productName: string;
  baseSku: string;
  basePrice: number;
  baseCompareAtPrice: number;
  baseCostPrice: number;
  baseStock: number;
  baseThumbnail: string;
  productType: 'simple' | 'variable';
  options: ProductOptionItem[];
  variants: ProductVariantItem[];
  dbConnected: boolean;
  saving?: boolean;
  onApply: (next: {
    productType: 'simple' | 'variable';
    options: ProductOptionItem[];
    variants: ProductVariantItem[];
  }) => void | Promise<void>;
  showToast: (msg: string) => void;
}

export function ProductVariantsSlideover({
  open,
  onClose,
  productName,
  baseSku,
  basePrice,
  baseCompareAtPrice,
  baseCostPrice,
  baseStock,
  baseThumbnail,
  productType,
  options,
  variants,
  dbConnected,
  saving = false,
  onApply,
  showToast,
}: ProductVariantsSlideoverProps) {
  const { locale, t } = useI18n();

  const [draftType, setDraftType] = useState<'simple' | 'variable'>(productType);
  const [draftOptions, setDraftOptions] = useState<ProductOptionItem[]>([]);
  const [draftVariants, setDraftVariants] = useState<ProductVariantItem[]>([]);
  const [optionValueInputs, setOptionValueInputs] = useState<Record<number, string>>({});

  // Global options catalog picker
  const [globalOptions, setGlobalOptions] = useState<GlobalOptionTemplate[]>([]);
  const [loadingGlobalOptions, setLoadingGlobalOptions] = useState(false);

  // Bulk apply fields
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkCost, setBulkCost] = useState('');
  const [bulkStock, setBulkStock] = useState('');

  // Variant Detail Modal state (index === -1 means creating new custom variant)
  const [editingVariantIdx, setEditingVariantIdx] = useState<number | null>(null);
  const [variantDraft, setVariantDraft] = useState<ProductVariantItem | null>(null);

  // Media Picker target
  const [mediaTarget, setMediaTarget] = useState<null | 'modal' | number>(null);

  useEffect(() => {
    if (!open) return;
    setDraftType(variants.length > 0 || productType === 'variable' ? 'variable' : 'simple');
    setDraftOptions(options.map((o) => ({ ...o, values: [...o.values] })));
    setDraftVariants(
      variants.map((v) => ({
        ...v,
        attributes: Array.isArray(v.attributes) ? v.attributes.map((a) => ({ ...a })) : [],
      }))
    );
    setOptionValueInputs({});
    setBulkPrice('');
    setBulkCost('');
    setBulkStock('');
    setEditingVariantIdx(null);
    setVariantDraft(null);
  }, [open, productType, options, variants]);

  useEffect(() => {
    if (!open || !dbConnected || globalOptions.length > 0) return;
    let cancelled = false;
    setLoadingGlobalOptions(true);
    apiFetch('/api/options?limit=50')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.items)) {
          setGlobalOptions(data.items as GlobalOptionTemplate[]);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingGlobalOptions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, dbConnected, globalOptions.length]);

  const totalVariantStock = useMemo(
    () => draftVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0),
    [draftVariants]
  );

  const priceRangeText = useMemo(() => {
    if (draftVariants.length === 0) return formatVnd(basePrice, locale);
    const prices = draftVariants.map((v) => Number(v.price) || 0);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    return min === max
      ? formatVnd(min, locale)
      : `${formatVnd(min, locale)} – ${formatVnd(max, locale)}`;
  }, [draftVariants, basePrice, locale]);

  const addOptionValues = (optIdx: number, rawInput: string) => {
    const tokens = rawInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setDraftOptions((prev) =>
      prev.map((opt, idx) => {
        if (idx !== optIdx) return opt;
        const existingLower = new Set(opt.values.map((v) => v.toLowerCase()));
        const nextValues = [...opt.values];
        for (const tok of tokens) {
          if (!existingLower.has(tok.toLowerCase())) {
            existingLower.add(tok.toLowerCase());
            nextValues.push(tok);
          }
        }
        return { ...opt, values: nextValues };
      })
    );
    setOptionValueInputs((prev) => ({ ...prev, [optIdx]: '' }));
  };

  const handleImportGlobalOption = (tpl: GlobalOptionTemplate) => {
    const normalizedValues = Array.isArray(tpl.values)
      ? tpl.values
          .map((v) => (typeof v === 'string' ? v.trim() : String(v?.label ?? v?.value ?? '').trim()))
          .filter(Boolean)
      : [];
    const exists = draftOptions.some(
      (o) => o.code.toLowerCase() === (tpl.code || slugifyText(tpl.title)).toLowerCase()
    );
    if (exists) {
      showToast(t('prodVariantOptAlreadyAdded'));
      return;
    }
    setDraftType('variable');
    setDraftOptions((prev) => [
      ...prev,
      {
        title: tpl.title,
        code: tpl.code || slugifyText(tpl.title),
        values: normalizedValues,
      },
    ]);
  };

  const handleGenerateMatrix = () => {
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

    const prefixSku = baseSku.trim().toUpperCase() || 'SKU';
    const existingByLabel = new Map(draftVariants.map((v) => [v.label.toLowerCase(), v]));

    const generated: ProductVariantItem[] = combos.slice(0, 80).map((attrs, idx) => {
      const label = attrs.map((a) => a.v).join(' / ');
      const existing = existingByLabel.get(label.toLowerCase());
      if (existing) {
        return { ...existing, attributes: attrs };
      }
      const suffix = attrs
        .map((a) => slugifyText(a.v).replace(/-/g, '').slice(0, 4).toUpperCase())
        .filter(Boolean)
        .join('-');
      return {
        sku: `${prefixSku}-${suffix || String(idx + 1)}`,
        barcode: '',
        label,
        attributes: attrs,
        price: basePrice,
        compareAtPrice: baseCompareAtPrice,
        costPrice: baseCostPrice,
        stock: Math.max(0, Math.round(baseStock / Math.max(1, combos.length))),
        thumbnail: baseThumbnail,
      };
    });

    setDraftType('variable');
    setDraftVariants(generated);
    showToast(
      `${t('prodGeneratedVariantsToastPrefix')} ${generated.length} ${t('prodGeneratedVariantsToastSuffix')}`
    );
  };

  const handleBulkApply = () => {
    if (draftVariants.length === 0) return;
    const hasPrice = bulkPrice.trim() !== '' && Number.isFinite(Number(bulkPrice));
    const hasCost = bulkCost.trim() !== '' && Number.isFinite(Number(bulkCost));
    const hasStock = bulkStock.trim() !== '' && Number.isFinite(Number(bulkStock));
    if (!hasPrice && !hasCost && !hasStock) return;

    setDraftVariants((prev) =>
      prev.map((v) => ({
        ...v,
        ...(hasPrice ? { price: Math.max(0, Math.round(Number(bulkPrice))) } : {}),
        ...(hasCost ? { costPrice: Math.max(0, Math.round(Number(bulkCost))) } : {}),
        ...(hasStock ? { stock: Math.max(0, Math.round(Number(bulkStock))) } : {}),
      }))
    );
    showToast(t('prodVariantBulkAppliedToast'));
  };

  const openVariantModal = (idx: number) => {
    if (idx === -1) {
      const nextNum = draftVariants.length + 1;
      setEditingVariantIdx(-1);
      setVariantDraft({
        sku: `${baseSku.trim().toUpperCase() || 'SKU'}-V${nextNum}`,
        barcode: '',
        label: `${t('prodVariantColLabelPrefix')} ${nextNum}`,
        attributes: draftOptions
          .filter((o) => o.title.trim())
          .map((o) => ({ k: o.title.trim(), v: o.values[0] ?? '' })),
        price: basePrice,
        compareAtPrice: baseCompareAtPrice,
        costPrice: baseCostPrice,
        stock: 0,
        thumbnail: baseThumbnail,
      });
    } else {
      const target = draftVariants[idx];
      if (!target) return;
      setEditingVariantIdx(idx);
      setVariantDraft({
        ...target,
        attributes: target.attributes.map((a) => ({ ...a })),
      });
    }
  };

  const handleSaveVariantModal = () => {
    if (!variantDraft) return;
    const cleanSku = variantDraft.sku.trim().toUpperCase();
    if (!cleanSku) {
      showToast(t('prodVariantSkuRequired'));
      return;
    }
    const cleanAttrs = variantDraft.attributes
      .map((a) => ({ k: a.k.trim(), v: a.v.trim() }))
      .filter((a) => a.k && a.v);
    const cleanLabel =
      variantDraft.label.trim() ||
      cleanAttrs.map((a) => a.v).join(' / ') ||
      cleanSku;

    const normalized: ProductVariantItem = {
      ...variantDraft,
      sku: cleanSku,
      barcode: (variantDraft.barcode || '').trim(),
      label: cleanLabel,
      attributes: cleanAttrs,
      price: Math.max(0, Math.round(Number(variantDraft.price) || 0)),
      compareAtPrice: Math.max(0, Math.round(Number(variantDraft.compareAtPrice) || 0)),
      costPrice: Math.max(0, Math.round(Number(variantDraft.costPrice) || 0)),
      stock: Math.max(0, Math.round(Number(variantDraft.stock) || 0)),
      thumbnail: (variantDraft.thumbnail || '').trim(),
    };

    setDraftType('variable');
    if (editingVariantIdx === -1) {
      setDraftVariants((prev) => [...prev, normalized]);
    } else if (editingVariantIdx !== null) {
      setDraftVariants((prev) =>
        prev.map((item, idx) => (idx === editingVariantIdx ? normalized : item))
      );
    }
    setEditingVariantIdx(null);
    setVariantDraft(null);
  };

  const handleDuplicateVariant = (idx: number) => {
    const src = draftVariants[idx];
    if (!src) return;
    const copy: ProductVariantItem = {
      ...src,
      sku: `${src.sku}-COPY`,
      barcode: '',
      label: `${src.label} (Copy)`,
      attributes: src.attributes.map((a) => ({ ...a })),
    };
    setDraftVariants((prev) => [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)]);
  };

  const handleConfirmApply = async () => {
    const cleanOptions = draftOptions
      .map((o) => ({
        title: o.title.trim(),
        code: slugifyText(o.code || o.title) || 'opt',
        values: o.values.map((v) => v.trim()).filter(Boolean),
      }))
      .filter((o) => o.title && o.values.length > 0);

    const cleanVariants =
      draftType === 'variable'
        ? draftVariants
            .map((v) => ({
              ...v,
              sku: v.sku.trim().toUpperCase(),
              barcode: (v.barcode || '').trim(),
              label: v.label.trim() || v.sku.trim().toUpperCase(),
              price: Math.max(0, Math.round(Number(v.price) || 0)),
              compareAtPrice: Math.max(0, Math.round(Number(v.compareAtPrice) || 0)),
              costPrice: Math.max(0, Math.round(Number(v.costPrice) || 0)),
              stock: Math.max(0, Math.round(Number(v.stock) || 0)),
              thumbnail: (v.thumbnail || '').trim(),
            }))
            .filter((v) => v.sku)
        : [];

    await onApply({
      productType: draftType,
      options: draftType === 'variable' ? cleanOptions : [],
      variants: cleanVariants,
    });
  };

  return (
    <>
      <ResponsiveSlideover
        open={open}
        onClose={onClose}
        title={t('prodVariantsSlideoverTitle')}
        subtitle={productName ? `${productName} · ${baseSku}` : baseSku}
        maxWidthClass="max-w-4xl"
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">
                {draftType === 'variable' ? draftVariants.length : 0} {t('prodVariantsSuffix')}
              </span>
              {draftType === 'variable' && draftVariants.length > 0 && (
                <>
                  <span>·</span>
                  <span className="font-mono tabular-nums">
                    {t('colStock')}: {totalVariantStock}
                  </span>
                  <span className="hidden sm:inline">·</span>
                  <span className="hidden font-mono tabular-nums sm:inline">{priceRangeText}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 rounded-md font-normal"
                onClick={onClose}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 rounded-md font-normal"
                disabled={saving}
                onClick={() => void handleConfirmApply()}
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" />
                )}
                <span>{t('prodVariantsApplyBtn')}</span>
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Product Mode Switcher Cards */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setDraftType('simple')}
              className={cn(
                'flex items-start gap-3 rounded-md border p-3 text-left transition-colors',
                draftType === 'simple'
                  ? 'border-indigo-500/60 bg-indigo-500/10'
                  : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] hover:border-[var(--tm-hairline-strong)]'
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border',
                  draftType === 'simple'
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-500'
                )}
              >
                <Package className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  {t('prodTypeSimple')}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t('prodTypeSimpleDesc')}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDraftType('variable')}
              className={cn(
                'flex items-start gap-3 rounded-md border p-3 text-left transition-colors',
                draftType === 'variable'
                  ? 'border-indigo-500/60 bg-indigo-500/10'
                  : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] hover:border-[var(--tm-hairline-strong)]'
              )}
            >
              <span
                className={cn(
                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border',
                  draftType === 'variable'
                    ? 'border-indigo-500/40 bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-500'
                )}
              >
                <Layers className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                  {t('prodTypeVariable')}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t('prodTypeVariableDesc')}
                </p>
              </div>
            </button>
          </div>

          {draftType === 'variable' && (
            <>
              {/* STEP 1: OPTIONS BUILDER */}
              <div className="space-y-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-indigo-500" />
                    <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {t('prodOptionsTitle')}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-md text-xs font-normal"
                      onClick={() =>
                        setDraftOptions((prev) => [...prev, { title: '', code: '', values: [] }])
                      }
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t('prodAddOptionBtn')}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-7 rounded-md text-xs font-normal"
                      onClick={handleGenerateMatrix}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{t('prodGenerateVariantsBtn')}</span>
                    </Button>
                  </div>
                </div>

                {/* Global Options Quick Templates */}
                {(loadingGlobalOptions || globalOptions.length > 0) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {t('prodVariantGlobalOptHint')}:
                    </span>
                    {loadingGlobalOptions ? (
                      <Loader2 className="h-3 w-3 animate-spin text-slate-400" />
                    ) : (
                      globalOptions.slice(0, 8).map((tpl) => (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleImportGlobalOption(tpl)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-2 py-0.5 text-[11px] text-slate-700 transition-colors hover:border-indigo-500/40 hover:text-indigo-600 dark:text-slate-300 dark:hover:text-indigo-300"
                        >
                          <Plus className="h-2.5 w-2.5" />
                          <span>{tpl.title}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}

                {draftOptions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('prodVariantOptionsEmptyHint')}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {draftOptions.map((opt, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 space-y-2.5"
                      >
                        <div className="flex items-center gap-2">
                          <AppInput
                            showCount={false}
                            value={opt.title}
                            onChange={(e) =>
                              setDraftOptions((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        title: e.target.value,
                                        code: slugifyText(e.target.value),
                                      }
                                    : item
                                )
                              )
                            }
                            placeholder={t('prodOptionNamePlaceholder')}
                            className="h-8 flex-1 text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 w-8 shrink-0 p-0 text-rose-500"
                            onClick={() =>
                              setDraftOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {opt.values.map((val, valIdx) => (
                            <span
                              key={`${val}-${valIdx}`}
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-700 dark:text-indigo-200"
                            >
                              <span>{val}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setDraftOptions((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            values: item.values.filter((_, j) => j !== valIdx),
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="rounded p-0.5 hover:bg-indigo-500/20"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          ))}
                          <div className="flex min-w-[160px] flex-1 items-center gap-1.5">
                            <AppInput
                              showCount={false}
                              value={optionValueInputs[idx] ?? ''}
                              onChange={(e) =>
                                setOptionValueInputs((prev) => ({
                                  ...prev,
                                  [idx]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ',') {
                                  e.preventDefault();
                                  addOptionValues(idx, optionValueInputs[idx] ?? '');
                                }
                              }}
                              placeholder={t('prodOptionValuesChipPlaceholder')}
                              className="h-7 flex-1 text-xs"
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 shrink-0 rounded-md text-xs font-normal"
                              onClick={() => addOptionValues(idx, optionValueInputs[idx] ?? '')}
                            >
                              <Plus className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* STEP 2: VARIANTS LIST & BULK APPLY */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-3.5 w-3.5 text-indigo-500" />
                    <h3 className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {t('prodVariantsListTitle')} ({draftVariants.length})
                    </h3>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-md text-xs font-normal"
                    onClick={() => openVariantModal(-1)}
                  >
                    <Plus className="h-3 w-3" />
                    <span>{t('prodAddVariantBtn')}</span>
                  </Button>
                </div>

                {draftVariants.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5 text-xs">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      {t('prodVariantBulkFillLabel')}:
                    </span>
                    <AppInput
                      type="number"
                      min={0}
                      showCount={false}
                      value={bulkPrice}
                      onChange={(e) => setBulkPrice(e.target.value)}
                      placeholder={t('colPrice')}
                      className="h-7 w-28 font-mono text-xs tabular-nums"
                    />
                    <AppInput
                      type="number"
                      min={0}
                      showCount={false}
                      value={bulkCost}
                      onChange={(e) => setBulkCost(e.target.value)}
                      placeholder={t('prodCostLabel')}
                      className="h-7 w-28 font-mono text-xs tabular-nums"
                    />
                    <AppInput
                      type="number"
                      min={0}
                      showCount={false}
                      value={bulkStock}
                      onChange={(e) => setBulkStock(e.target.value)}
                      placeholder={t('colStock')}
                      className="h-7 w-20 font-mono text-xs tabular-nums"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 rounded-md text-xs font-normal"
                      onClick={handleBulkApply}
                    >
                      <CheckCheck className="h-3 w-3" />
                      <span>{t('bulkApplyBtn')}</span>
                    </Button>
                  </div>
                )}

                {draftVariants.length === 0 ? (
                  <div className="rounded-md border border-dashed border-[var(--tm-hairline-strong)] py-8 text-center">
                    <Layers className="mx-auto mb-2 h-6 w-6 text-slate-400" />
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {t('prodVariantListEmptyHint')}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {draftVariants.map((v, idx) => (
                      <div
                        key={`${v.sku}-${idx}`}
                        className="flex flex-col gap-3 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setMediaTarget(idx)}
                            title={t('prodVariantColImage')}
                            className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] transition-colors hover:border-indigo-500/50"
                          >
                            <SmartImage
                              src={v.thumbnail}
                              alt={v.label}
                              preset="xs"
                              fit="cover"
                              containerClassName="h-full w-full"
                              fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
                            />
                          </button>
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                                {v.label}
                              </span>
                              <span className="rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                                {v.sku}
                              </span>
                              {v.barcode && (
                                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                                  <Barcode className="h-3 w-3" />
                                  {v.barcode}
                                </span>
                              )}
                            </div>
                            {v.attributes.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {v.attributes.map((a, aIdx) => (
                                  <StatusBadge
                                    key={`${a.k}-${aIdx}`}
                                    label={`${a.k}: ${a.v}`}
                                    tone="neutral"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                          <div className="flex items-center gap-2">
                            <div className="space-y-0.5">
                              <span className="block text-[10px] text-slate-400">
                                {t('colPrice')}
                              </span>
                              <AppInput
                                type="number"
                                min={0}
                                showCount={false}
                                value={v.price}
                                onChange={(e) =>
                                  setDraftVariants((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, price: Number(e.target.value) || 0 }
                                        : item
                                    )
                                  )
                                }
                                className="h-7 w-28 font-mono text-xs tabular-nums"
                              />
                            </div>
                            <div className="space-y-0.5">
                              <span className="block text-[10px] text-slate-400">
                                {t('colStock')}
                              </span>
                              <AppInput
                                type="number"
                                min={0}
                                showCount={false}
                                value={v.stock}
                                onChange={(e) =>
                                  setDraftVariants((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, stock: Number(e.target.value) || 0 }
                                        : item
                                    )
                                  )
                                }
                                className="h-7 w-16 font-mono text-xs tabular-nums"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title={t('actionEdit')}
                              className="h-7 w-7 rounded-md p-0"
                              onClick={() => openVariantModal(idx)}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title={t('actionDuplicate')}
                              className="h-7 w-7 rounded-md p-0"
                              onClick={() => handleDuplicateVariant(idx)}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              title={t('actionDelete')}
                              className="h-7 w-7 rounded-md p-0 text-rose-500 hover:text-rose-600"
                              onClick={() =>
                                setDraftVariants((prev) => prev.filter((_, i) => i !== idx))
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </ResponsiveSlideover>

      {/* Single Variant Detail Editor Modal */}
      <ResponsiveModal
        open={Boolean(variantDraft)}
        onClose={() => {
          setEditingVariantIdx(null);
          setVariantDraft(null);
        }}
        title={
          editingVariantIdx === -1
            ? t('prodVariantModalCreateTitle')
            : t('prodVariantModalEditTitle')
        }
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={() => {
                setEditingVariantIdx(null);
                setVariantDraft(null);
              }}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={handleSaveVariantModal}
            >
              {t('save')}
            </Button>
          </div>
        }
      >
        {variantDraft && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMediaTarget('modal')}
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] hover:border-indigo-500/50"
              >
                <SmartImage
                  src={variantDraft.thumbnail}
                  alt={variantDraft.label}
                  preset="thumb"
                  fit="cover"
                  containerClassName="h-full w-full"
                  fallbackIcon={<ImageIcon className="h-5 w-5 text-slate-400" />}
                />
              </button>
              <div className="flex-1 space-y-1.5">
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('prodVariantColName')}
                  </span>
                  <AppInput
                    showCount={false}
                    value={variantDraft.label}
                    onChange={(e) =>
                      setVariantDraft((prev) => (prev ? { ...prev, label: e.target.value } : prev))
                    }
                    className="mt-1 h-8 w-full text-xs"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  SKU *
                </span>
                <AppInput
                  showCount={false}
                  value={variantDraft.sku}
                  onChange={(e) =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, sku: e.target.value.toUpperCase() } : prev
                    )
                  }
                  className="mt-1 h-8 w-full font-mono text-xs"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Barcode / EAN
                </span>
                <AppInput
                  showCount={false}
                  value={variantDraft.barcode ?? ''}
                  onChange={(e) =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, barcode: e.target.value } : prev
                    )
                  }
                  className="mt-1 h-8 w-full font-mono text-xs"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldPrice')}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  showCount={false}
                  value={variantDraft.price}
                  onChange={(e) =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, price: Number(e.target.value) || 0 } : prev
                    )
                  }
                  className="mt-1 h-8 w-full font-mono text-xs tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldComparePrice')}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  showCount={false}
                  value={variantDraft.compareAtPrice}
                  onChange={(e) =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, compareAtPrice: Number(e.target.value) || 0 } : prev
                    )
                  }
                  className="mt-1 h-8 w-full font-mono text-xs tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('prodCostPriceLabel')}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  showCount={false}
                  value={variantDraft.costPrice}
                  onChange={(e) =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, costPrice: Number(e.target.value) || 0 } : prev
                    )
                  }
                  className="mt-1 h-8 w-full font-mono text-xs tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldStock')}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  showCount={false}
                  value={variantDraft.stock}
                  onChange={(e) =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, stock: Number(e.target.value) || 0 } : prev
                    )
                  }
                  className="mt-1 h-8 w-full font-mono text-xs tabular-nums"
                />
              </label>
            </div>

            {/* Variant Attributes */}
            <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('prodVariantAttrsLabel')}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 rounded-md text-xs font-normal"
                  onClick={() =>
                    setVariantDraft((prev) =>
                      prev ? { ...prev, attributes: [...prev.attributes, { k: '', v: '' }] } : prev
                    )
                  }
                >
                  <Plus className="h-3 w-3" />
                  <span>{t('prodAddOptionBtn')}</span>
                </Button>
              </div>
              {variantDraft.attributes.map((attr, aIdx) => (
                <div key={aIdx} className="flex items-center gap-2">
                  <AppInput
                    showCount={false}
                    value={attr.k}
                    onChange={(e) =>
                      setVariantDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              attributes: prev.attributes.map((a, i) =>
                                i === aIdx ? { ...a, k: e.target.value } : a
                              ),
                            }
                          : prev
                      )
                    }
                    placeholder={t('prodOptionNamePlaceholder')}
                    className="h-8 flex-1 text-xs"
                  />
                  <AppInput
                    showCount={false}
                    value={attr.v}
                    onChange={(e) =>
                      setVariantDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              attributes: prev.attributes.map((a, i) =>
                                i === aIdx ? { ...a, v: e.target.value } : a
                              ),
                            }
                          : prev
                      )
                    }
                    placeholder={t('prodSpecValuePlaceholder')}
                    className="h-8 flex-1 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 w-8 shrink-0 p-0 text-rose-500"
                    onClick={() =>
                      setVariantDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              attributes: prev.attributes.filter((_, i) => i !== aIdx),
                            }
                          : prev
                      )
                    }
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </ResponsiveModal>

      {/* Media Picker for Variant Thumbnail */}
      <MediaPickerModal
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        multiple={false}
        defaultFolder="products"
        resourceTypeFilter="image"
        selectedUrls={
          mediaTarget === 'modal'
            ? variantDraft?.thumbnail
              ? [variantDraft.thumbnail]
              : []
            : typeof mediaTarget === 'number' && draftVariants[mediaTarget]?.thumbnail
              ? [draftVariants[mediaTarget].thumbnail!]
              : []
        }
        onSelect={(picked) => {
          if (picked.length === 0 || mediaTarget === null) return;
          const url = picked[0].url;
          if (mediaTarget === 'modal') {
            setVariantDraft((prev) => (prev ? { ...prev, thumbnail: url } : prev));
          } else {
            const idx = mediaTarget;
            setDraftVariants((prev) =>
              prev.map((v, i) => (i === idx ? { ...v, thumbnail: url } : v))
            );
          }
          setMediaTarget(null);
        }}
      />
    </>
  );
}
