'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Barcode,
  Check,
  Download,
  Layers,
  Loader2,
  Minus,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import { encodeCode39Bars } from '@/lib/barcode';
import { resolveLocalized } from '@/lib/i18n/messages';
import { printHtmlDocument } from '@/lib/printDocument';
import {
  buildQrLabelSheetHtml,
  generateQrPngDataUrl,
  getLabelPaperPreset,
  LABEL_PAPER_PRESETS,
  type LabelCodeMode,
  type LabelPaperPresetId,
  type PrintableQrLabelItem,
  type QrPayloadMode,
} from '@/lib/qrcode';
import { cn } from '@/lib/utils';
import { CopyButton } from '@/components/tm-ui/CopyButton';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { formatVnd, type ProductItem, type ProductVariantItem } from '../../types';

interface QrQueueRow {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantLabel?: string;
  sku: string;
  barcode?: string;
  price: number;
  uom?: string;
  stock: number;
  copies: number;
}

export interface ProductQrLabelModalProps {
  open: boolean;
  onClose: () => void;
  /** Single product or multiple selected products (batch mode) */
  products: ProductItem[];
  /** Optional specific variant SKU to pre-select with copies = 2 (others = 0) */
  initialVariantSku?: string | null;
  /** Optional per-SKU stock map for a selected warehouse */
  warehouseStockBySku?: Record<string, number> | null;
  /** Optional active warehouse label to print on labels */
  warehouseLabel?: string | null;
  /** Company brand name & public storefront website URL */
  brandName?: string;
  websiteUrl?: string;
  showToast: (msg: string) => void;
}

function normalizeBaseWebsite(raw?: string): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function ProductQrLabelModal({
  open,
  onClose,
  products,
  initialVariantSku,
  warehouseStockBySku,
  warehouseLabel,
  brandName = '',
  websiteUrl = '',
  showToast,
}: ProductQrLabelModalProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const safeLocale: 'vi' | 'en' = locale === 'en' ? 'en' : 'vi';

  const [presetId, setPresetId] = useState<LabelPaperPresetId>('thermal_50x30');
  const [codeMode, setCodeMode] = useState<LabelCodeMode>('qr_only');
  const [qrPayloadMode, setQrPayloadMode] = useState<QrPayloadMode>('sku');
  const [showBrand, setShowBrand] = useState(true);
  const [showProductName, setShowProductName] = useState(true);
  const [showVariant, setShowVariant] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showWarehouse, setShowWarehouse] = useState(Boolean(warehouseLabel));
  const [showCutGuides, setShowCutGuides] = useState(true);

  const [rows, setRows] = useState<QrQueueRow[]>([]);
  const [qrPreviews, setQrPreviews] = useState<Record<string, string>>({});
  const [printing, setPrinting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const preset = useMemo(() => getLabelPaperPreset(presetId), [presetId]);
  const cleanSiteUrl = useMemo(() => normalizeBaseWebsite(websiteUrl), [websiteUrl]);

  // Build queue rows whenever modal opens or product targets change
  useEffect(() => {
    if (!open || products.length === 0) return;
    const nextRows: QrQueueRow[] = [];
    const targetVarSku = (initialVariantSku || '').trim().toUpperCase();

    for (const prod of products) {
      const prodName = resolveLocalized(prod.name, locale, defaultContentLocale) || prod.sku;
      const prodSlug = resolveLocalized(prod.slug, locale, defaultContentLocale) || prod.sku.toLowerCase();
      const vars: ProductVariantItem[] = prod.variants ?? [];

      if (vars.length > 0) {
        for (const v of vars) {
          const skuUpper = v.sku.toUpperCase();
          const whStock =
            warehouseStockBySku && skuUpper in warehouseStockBySku
              ? warehouseStockBySku[skuUpper]
              : v.stock;
          const initialCopies = targetVarSku
            ? skuUpper === targetVarSku
              ? 2
              : 0
            : products.length === 1
              ? 1
              : 1;
          nextRows.push({
            id: `${prod.id}::${v.sku}`,
            productId: prod.id,
            productName: prodName,
            productSlug: prodSlug,
            variantLabel: v.label,
            sku: v.sku,
            barcode: v.barcode || prod.barcode || '',
            price: v.price > 0 ? v.price : prod.price,
            uom: prod.uom || '',
            stock: Math.max(0, Number(whStock) || 0),
            copies: initialCopies,
          });
        }
      } else {
        const skuUpper = prod.sku.toUpperCase();
        const whStock =
          warehouseStockBySku && skuUpper in warehouseStockBySku
            ? warehouseStockBySku[skuUpper]
            : prod.stock;
        nextRows.push({
          id: `${prod.id}::parent`,
          productId: prod.id,
          productName: prodName,
          productSlug: prodSlug,
          sku: prod.sku,
          barcode: prod.barcode || '',
          price: prod.price,
          uom: prod.uom || '',
          stock: Math.max(0, Number(whStock) || 0),
          copies: products.length === 1 ? 2 : 1,
        });
      }
    }

    setRows(nextRows);
    setShowWarehouse(Boolean(warehouseLabel));
  }, [open, products, initialVariantSku, warehouseStockBySku, warehouseLabel, locale, defaultContentLocale]);

  const buildPayloadForRow = (row: QrQueueRow): string => {
    if (qrPayloadMode === 'url') {
      const base =
        cleanSiteUrl ||
        (typeof window !== 'undefined' ? window.location.origin : 'https://example.com');
      return `${base}/products/${encodeURIComponent(row.productSlug)}?sku=${encodeURIComponent(row.sku)}`;
    }
    if (qrPayloadMode === 'detail') {
      const parts = [
        row.sku,
        row.productName,
        row.variantLabel || '',
        formatVnd(row.price, safeLocale),
      ].filter(Boolean);
      return parts.join(' | ');
    }
    return row.barcode?.trim() || row.sku;
  };

  const activeRows = useMemo(() => rows.filter((r) => r.copies > 0), [rows]);
  const totalLabels = useMemo(
    () => rows.reduce((sum, r) => sum + Math.max(0, r.copies), 0),
    [rows]
  );
  const estimatedPages = useMemo(() => {
    if (totalLabels === 0) return 0;
    const perPage = preset.columns * preset.rowsPerPage;
    return Math.ceil(totalLabels / Math.max(1, perPage));
  }, [totalLabels, preset]);

  // Generate crisp QR data URLs for visible preview rows (up to 16 distinct items)
  useEffect(() => {
    if (!open || rows.length === 0) return;
    let cancelled = false;
    const previewItems = (activeRows.length > 0 ? activeRows : rows).slice(0, 16);

    Promise.all(
      previewItems.map(async (row) => {
        const text =
          qrPayloadMode === 'url'
            ? `${cleanSiteUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://example.com')}/products/${encodeURIComponent(row.productSlug)}?sku=${encodeURIComponent(row.sku)}`
            : qrPayloadMode === 'detail'
              ? [row.sku, row.productName, row.variantLabel || '', formatVnd(row.price, safeLocale)]
                  .filter(Boolean)
                  .join(' | ')
              : row.barcode?.trim() || row.sku;
        const dataUrl = await generateQrPngDataUrl(text, { width: 220, margin: 1 });
        return [row.id, dataUrl] as const;
      })
    )
      .then((entries) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const [k, v] of entries) map[k] = v;
        setQrPreviews(map);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [open, rows, activeRows, qrPayloadMode, cleanSiteUrl, safeLocale]);

  const setRowCopies = (id: string, nextVal: number) => {
    const clamped = Number.isFinite(nextVal) ? Math.max(0, Math.min(200, Math.round(nextVal))) : 0;
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, copies: clamped } : r)));
  };

  const applyAllCopies = (val: number) => {
    setRows((prev) => prev.map((r) => ({ ...r, copies: val })));
  };

  const applyMatchStock = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        copies: Math.min(200, Math.max(0, r.stock)),
      }))
    );
    showToast(t('qrMatchedStockToast'));
  };

  const handleDownloadQrPng = async (row: QrQueueRow) => {
    setDownloadingId(row.id);
    try {
      const payload = buildPayloadForRow(row);
      const dataUrl = await generateQrPngDataUrl(payload, { width: 640, margin: 2 });
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `qr-${row.sku.toLowerCase().replace(/[^a-z0-9-_]+/g, '-')}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(t('qrDownloadedToast'));
    } catch {
      showToast(t('docPrintError'));
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePrintSheet = async () => {
    if (activeRows.length === 0 || printing) return;
    setPrinting(true);
    try {
      const printableItems: PrintableQrLabelItem[] = activeRows.map((row) => ({
        id: row.id,
        productName: row.productName,
        variantLabel: row.variantLabel,
        sku: row.sku,
        barcode: row.barcode,
        price: row.price,
        uom: row.uom,
        warehouseTag: warehouseLabel || undefined,
        qrPayload: buildPayloadForRow(row),
        copies: row.copies,
      }));
      const html = await buildQrLabelSheetHtml(printableItems, {
        presetId,
        codeMode,
        showBrand,
        brandName,
        showProductName,
        showVariant,
        showSku,
        showPrice,
        showWarehouse,
        showCutGuides,
        locale: safeLocale,
      });
      const ok = printHtmlDocument(html);
      if (!ok) {
        showToast(t('docPrintError'));
      }
    } catch {
      showToast(t('docPrintError'));
    } finally {
      setPrinting(false);
    }
  };

  const previewSampleCards = useMemo(() => {
    const out: Array<{ row: QrQueueRow; key: string }> = [];
    const cap = preset.category === 'a4' ? Math.min(12, preset.columns * 3) : 6;
    for (const row of activeRows) {
      for (let i = 0; i < row.copies; i++) {
        out.push({ row, key: `${row.id}-${i}` });
        if (out.length >= cap) return out;
      }
    }
    return out;
  }, [activeRows, preset]);

  const thermalPresets = useMemo(
    () => LABEL_PAPER_PRESETS.filter((p) => p.category === 'thermal'),
    []
  );
  const a4Presets = useMemo(
    () => LABEL_PAPER_PRESETS.filter((p) => p.category === 'a4'),
    []
  );

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={t('qrModalTitle')}
      description={
        products.length > 1
          ? `${products.length} ${t('qrBatchProductsSuffix')} · ${rows.length} SKU`
          : products[0]
            ? `${resolveLocalized(products[0].name, locale, defaultContentLocale)} · ${products[0].sku}`
            : undefined
      }
      icon={QrCode}
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            <span>
              {t('qrTotalLabelsLabel')}:{' '}
              <strong className="text-slate-900 dark:text-white">{totalLabels}</strong>
            </span>
            <span>·</span>
            <span>
              {estimatedPages} {t('qrPagesUnit')} ({preset.labelWidthMm}×{preset.labelHeightMm} mm)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={onClose}
            >
              {t('close')}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              disabled={totalLabels === 0 || printing}
              onClick={() => void handlePrintSheet()}
            >
              {printing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Printer className="h-3.5 w-3.5" />
              )}
              <span>{t('qrPrintNowBtn')}</span>
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: Paper Form, Code Mode, Content & Queue */}
        <div className="space-y-4 lg:col-span-5">
          {/* Paper Preset */}
          <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3.5">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {t('qrPaperPresetLabel')}
              </span>
              <AppSelect
                value={presetId}
                onChange={(e) => setPresetId(e.target.value as LabelPaperPresetId)}
                className="mt-1.5"
              >
                <optgroup label={t('qrPaperGroupThermal')}>
                  {thermalPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {safeLocale === 'vi' ? p.nameVi : p.nameEn}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t('qrPaperGroupA4')}>
                  {a4Presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {safeLocale === 'vi' ? p.nameVi : p.nameEn}
                    </option>
                  ))}
                </optgroup>
              </AppSelect>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {safeLocale === 'vi' ? preset.descriptionVi : preset.descriptionEn}
              </p>
            </label>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {t('qrCodeModeLabel')}
                </span>
                <AppSelect
                  value={codeMode}
                  onChange={(e) => setCodeMode(e.target.value as LabelCodeMode)}
                  className="mt-1.5"
                >
                  <option value="qr_only">{t('qrCodeModeQrOnly')}</option>
                  <option value="qr_barcode">{t('qrCodeModeQrBarcode')}</option>
                  <option value="barcode_only">{t('qrCodeModeBarcodeOnly')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {t('qrContentModeLabel')}
                </span>
                <AppSelect
                  value={qrPayloadMode}
                  onChange={(e) => setQrPayloadMode(e.target.value as QrPayloadMode)}
                  className="mt-1.5"
                >
                  <option value="sku">{t('qrContentModeSku')}</option>
                  <option value="url">{t('qrContentModeUrl')}</option>
                  <option value="detail">{t('qrContentModeDetail')}</option>
                </AppSelect>
              </label>
            </div>

            {/* Display field toggles */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-2 border-t border-[var(--tm-hairline)] pt-2.5 text-xs">
              {[
                { key: 'brand', label: t('qrToggleBrand'), val: showBrand, set: setShowBrand },
                {
                  key: 'name',
                  label: t('qrToggleProductName'),
                  val: showProductName,
                  set: setShowProductName,
                },
                {
                  key: 'variant',
                  label: t('qrToggleVariant'),
                  val: showVariant,
                  set: setShowVariant,
                },
                { key: 'sku', label: t('barcodeShowSku'), val: showSku, set: setShowSku },
                { key: 'price', label: t('barcodeShowPrice'), val: showPrice, set: setShowPrice },
                {
                  key: 'guides',
                  label: t('qrToggleCutGuides'),
                  val: showCutGuides,
                  set: setShowCutGuides,
                },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-200"
                >
                  <input
                    type="checkbox"
                    checked={opt.val}
                    onChange={(e) => opt.set(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span className="truncate">{opt.label}</span>
                </label>
              ))}
              {warehouseLabel && (
                <label className="col-span-2 flex cursor-pointer items-center gap-2 text-indigo-600 dark:text-indigo-300">
                  <input
                    type="checkbox"
                    checked={showWarehouse}
                    onChange={(e) => setShowWarehouse(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                  />
                  <span className="truncate">
                    {t('qrToggleWarehouse')}: {warehouseLabel}
                  </span>
                </label>
              )}
            </div>
          </div>

          {/* Queue & Quantities */}
          <div className="space-y-2.5 rounded-lg border border-[var(--tm-hairline)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                <Layers className="h-3.5 w-3.5 text-indigo-500" />
                <span>
                  {t('qrQueueHeading')} ({rows.length})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[11px] font-normal"
                  onClick={() => applyAllCopies(1)}
                >
                  {t('qrSetAllOneBtn')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[11px] font-normal"
                  onClick={applyMatchStock}
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>{t('qrMatchStockBtn')}</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[11px] font-normal text-slate-500"
                  onClick={() => applyAllCopies(0)}
                >
                  0
                </Button>
              </div>
            </div>

            <div className="max-h-72 divide-y divide-[var(--tm-hairline)] overflow-y-auto rounded-md border border-[var(--tm-hairline)]">
              {rows.map((row) => {
                const payload = buildPayloadForRow(row);
                return (
                  <div
                    key={row.id}
                    className={cn(
                      'flex items-center justify-between gap-2 px-2.5 py-2 text-xs',
                      row.copies === 0 && 'opacity-55'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {row.variantLabel ? `${row.productName} · ${row.variantLabel}` : row.productName}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span>{row.sku}</span>
                        <span>·</span>
                        <span>{formatVnd(row.price, safeLocale)}</span>
                        <span>·</span>
                        <span>
                          {t('colStock')}: {row.stock}
                        </span>
                        <CopyButton value={payload} label="QR" />
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title={t('qrDownloadPngBtn')}
                        className="h-7 w-7 p-0"
                        disabled={downloadingId === row.id}
                        onClick={() => void handleDownloadQrPng(row)}
                      >
                        {downloadingId === row.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Download className="h-3 w-3" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 w-7 p-0"
                        onClick={() => setRowCopies(row.id, row.copies - 1)}
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <AppInput
                        type="number"
                        min={0}
                        max={200}
                        showCount={false}
                        value={row.copies}
                        onChange={(e) => setRowCopies(row.id, Number(e.target.value))}
                        className="h-7 w-12 px-1.5 text-center font-mono text-xs tabular-nums"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 w-7 p-0"
                        onClick={() => setRowCopies(row.id, row.copies + 1)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Label Paper Preview */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-100">
              {codeMode === 'barcode_only' ? (
                <Barcode className="h-3.5 w-3.5 text-indigo-500" />
              ) : (
                <QrCode className="h-3.5 w-3.5 text-indigo-500" />
              )}
              <span>{t('qrLivePreviewHeading')}</span>
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {preset.columns} × {preset.rowsPerPage} · {preset.labelWidthMm}×{preset.labelHeightMm}{' '}
              mm
            </span>
          </div>

          <div className="rounded-lg border border-[var(--tm-hairline)] bg-slate-100/80 p-4 dark:bg-[#0b0e14]">
            {previewSampleCards.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <QrCode className="h-8 w-8 text-slate-400" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {t('qrPreviewEmptyHint')}
                </p>
              </div>
            ) : (
              <>
                <div
                  className={cn(
                    'mx-auto grid gap-2.5',
                    preset.category === 'a4'
                      ? 'max-w-2xl rounded-md border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 md:grid-cols-3'
                      : 'max-w-lg sm:grid-cols-2'
                  )}
                >
                  {previewSampleCards.map(({ row, key }) => {
                    const qrSrc = qrPreviews[row.id];
                    const showQr = codeMode === 'qr_only' || codeMode === 'qr_barcode';
                    const showBarcode = codeMode === 'barcode_only' || codeMode === 'qr_barcode';
                    const bars = showBarcode
                      ? encodeCode39Bars(row.barcode || row.sku || 'SKU')
                      : [];

                    return (
                      <div
                        key={key}
                        className={cn(
                          'flex flex-col justify-center rounded-md bg-white p-2.5 text-slate-950 shadow-xs',
                          showCutGuides
                            ? 'border border-dashed border-slate-300'
                            : 'border border-slate-200'
                        )}
                      >
                        <div className={cn('flex items-center gap-2.5', !showQr && 'flex-col items-stretch gap-1.5')}>
                          {showQr && (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-200 bg-white p-0.5">
                              {qrSrc ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={qrSrc}
                                  alt={`QR ${row.sku}`}
                                  className="h-full w-full object-contain"
                                />
                              ) : (
                                <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                              )}
                            </div>
                          )}

                          <div className="min-w-0 flex-1 space-y-0.5">
                            {showBrand && brandName.trim() && (
                              <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                                {brandName}
                              </p>
                            )}
                            {showProductName && (
                              <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-slate-950">
                                {row.productName}
                              </p>
                            )}
                            {showVariant && row.variantLabel && (
                              <p className="truncate text-[10px] text-slate-600">
                                {row.variantLabel}
                              </p>
                            )}
                            {showWarehouse && warehouseLabel && (
                              <p className="truncate text-[9px] font-medium text-indigo-600">
                                {warehouseLabel}
                              </p>
                            )}
                            {showBarcode && (
                              <div className="flex h-6 w-full items-stretch bg-white pt-0.5">
                                {bars.map((b, bIdx) => (
                                  <div
                                    key={bIdx}
                                    style={{ flexGrow: b.units }}
                                    className={b.dark ? 'bg-slate-950' : 'bg-white'}
                                  />
                                ))}
                              </div>
                            )}
                            {(showSku || showPrice) && (
                              <div className="flex items-baseline justify-between gap-1.5 border-t border-slate-200 pt-1">
                                {showSku ? (
                                  <span className="truncate font-mono text-[10px] font-medium text-slate-700">
                                    {row.sku}
                                  </span>
                                ) : (
                                  <span />
                                )}
                                {showPrice && (
                                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-slate-950">
                                    {formatVnd(row.price, safeLocale)}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {totalLabels > previewSampleCards.length && (
                  <p className="mt-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    <Check className="mr-1 inline h-3 w-3 text-emerald-500" />
                    {t('qrPreviewTruncatedNote')} ({previewSampleCards.length} / {totalLabels})
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </ResponsiveModal>
  );
}
