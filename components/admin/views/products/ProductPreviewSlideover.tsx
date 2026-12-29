'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Box,
  Edit3,
  FileText,
  Globe,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  Package,
  PackagePlus,
  QrCode,
  Search,
  SlidersHorizontal,
  Truck,
  Warehouse,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { resolveLocalized } from '@/lib/i18n/messages';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { CopyableText, CopyButton } from '@/components/tm-ui/CopyButton';
import { SeoPreviewUrl } from '@/components/tm-ui/SeoPreviewUrl';
import { ImageGallery, SmartImage } from '@/components/tm-ui/SmartImage';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import {
  ResponsiveSlideover,
  type SlideoverRecordNav,
  type SlideoverTab,
} from '@/components/tm-ui/ResponsiveSlideover';
import { Button } from '@/components/ui/button';
import { formatVnd, type ProductItem, type ProductVariantItem } from '../../types';

const LazyModel3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[16/10] w-full items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-[#0e1118]">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
    </div>
  ),
});

type PreviewTabId = 'overview' | 'variants' | 'specs' | 'description';

interface WarehouseStockSummary {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  active: boolean;
  totalStock: number;
}

interface VariantWarehouseBreakdown {
  sku: string;
  barcode: string;
  label: string;
  price: number;
  stock: number;
  byWarehouse: Record<string, number>;
}

interface ProductWarehouseStockPayload {
  connected: boolean;
  defaultWarehouseId?: string;
  productTotalStock: number;
  productByWarehouse: Record<string, number>;
  warehouses: WarehouseStockSummary[];
  variants: VariantWarehouseBreakdown[];
}

export interface ProductQrOpenContext {
  product: ProductItem;
  variantSku?: string | null;
  warehouseLabel?: string | null;
  warehouseStockBySku?: Record<string, number> | null;
}

interface ProductPreviewSlideoverProps {
  product: ProductItem | null;
  statusLabel: string;
  dbConnected?: boolean;
  trackingEnabled?: boolean;
  canAdjustStock?: boolean;
  navigation?: SlideoverRecordNav;
  onClose: () => void;
  onBarcode: (product: ProductItem, ctx?: Omit<ProductQrOpenContext, 'product'>) => void;
  onAdjustStock: (product: ProductItem) => void;
  onManageVariants?: (product: ProductItem) => void;
  onEdit: (product: ProductItem) => void;
}

export function ProductPreviewSlideover({
  product,
  statusLabel,
  dbConnected = false,
  trackingEnabled = true,
  canAdjustStock = false,
  navigation,
  onClose,
  onBarcode,
  onAdjustStock,
  onManageVariants,
  onEdit,
}: ProductPreviewSlideoverProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [activeTab, setActiveTab] = useState<PreviewTabId>('overview');
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');
  const [descLocale, setDescLocale] = useState<'vi' | 'en'>(locale === 'en' ? 'en' : 'vi');
  const [inspectedVariant, setInspectedVariant] = useState<ProductVariantItem | null>(null);

  // Per-warehouse stock breakdown state
  const [warehouseData, setWarehouseData] = useState<ProductWarehouseStockPayload | null>(null);
  const [loadingWarehouses, setLoadingWarehouses] = useState(false);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState<string>('all');

  const productId = product?.id ?? null;

  // Reset per-product transient state whenever switching records via Prev/Next
  useEffect(() => {
    setInspectedVariant(null);
    setViewMode('gallery');
    setSelectedWarehouseId('all');
    setWarehouseData(null);
  }, [productId]);

  // Fetch per-warehouse variant stock matrix for the active product
  useEffect(() => {
    if (!productId || !dbConnected || !trackingEnabled || product?.manageStock === false) return;
    let cancelled = false;
    setLoadingWarehouses(true);
    apiFetch(`/api/products/${encodeURIComponent(productId)}/warehouse-stock`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.warehouses)) {
          setWarehouseData(data as ProductWarehouseStockPayload);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoadingWarehouses(false);
      });
    return () => {
      cancelled = true;
    };
  }, [productId, dbConnected, trackingEnabled, product?.manageStock]);

  const variants = useMemo(() => product?.variants ?? [], [product?.variants]);
  const options = useMemo(() => product?.options ?? [], [product?.options]);
  const attributes = useMemo(() => product?.attributes ?? [], [product?.attributes]);

  const warehouses = useMemo(
    () => warehouseData?.warehouses ?? [],
    [warehouseData?.warehouses]
  );

  const variantByWarehouseMap = useMemo(() => {
    const map = new Map<string, Record<string, number>>();
    for (const row of warehouseData?.variants ?? []) {
      map.set(row.sku.toUpperCase(), row.byWarehouse);
    }
    return map;
  }, [warehouseData?.variants]);

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.id === selectedWarehouseId) ?? null,
    [warehouses, selectedWarehouseId]
  );

  const buildQrContext = (variantSku?: string | null): Omit<ProductQrOpenContext, 'product'> => {
    if (!selectedWarehouse) {
      return { variantSku: variantSku ?? null };
    }
    const stockBySku: Record<string, number> = {};
    if (variants.length > 0) {
      for (const v of variants) {
        const dist = variantByWarehouseMap.get(v.sku.toUpperCase());
        stockBySku[v.sku.toUpperCase()] = dist?.[selectedWarehouse.id] ?? 0;
      }
    } else if (product) {
      stockBySku[product.sku.toUpperCase()] =
        warehouseData?.productByWarehouse?.[selectedWarehouse.id] ?? 0;
    }
    return {
      variantSku: variantSku ?? null,
      warehouseLabel: `${selectedWarehouse.code} · ${selectedWarehouse.name}`,
      warehouseStockBySku: stockBySku,
    };
  };

  const priceDisplay = useMemo(() => {
    if (!product) return '—';
    const vPrices = variants.map((v) => v.price).filter((p) => p > 0);
    if (vPrices.length > 0) {
      const min = Math.min(...vPrices);
      const max = Math.max(...vPrices);
      if (min !== max) return `${formatVnd(min, locale)} – ${formatVnd(max, locale)}`;
      return formatVnd(min, locale);
    }
    return formatVnd(product.price, locale);
  }, [product, variants, locale]);

  const marginPct = useMemo(() => {
    if (!product || !product.price || !product.costPrice) return null;
    return Math.round(((product.price - product.costPrice) / product.price) * 100);
  }, [product]);

  const tabs: SlideoverTab[] = useMemo(() => {
    const specsCount = attributes.length + (product?.shipping?.weight ? 1 : 0);
    return [
      { id: 'overview', label: t('slideoverTabOverview'), icon: Info },
      {
        id: 'variants',
        label: t('prodVariantsHeading'),
        icon: Layers,
        badge: variants.length > 0 ? variants.length : undefined,
      },
      {
        id: 'specs',
        label: t('slideoverTabSpecsSeo'),
        icon: SlidersHorizontal,
        badge: specsCount > 0 ? specsCount : undefined,
      },
      { id: 'description', label: t('fieldDescription'), icon: FileText },
    ];
  }, [t, variants.length, attributes.length, product?.shipping?.weight]);

  const handleClose = () => {
    setViewMode('gallery');
    setActiveTab('overview');
    setInspectedVariant(null);
    setSelectedWarehouseId('all');
    onClose();
  };

  const productName = product
    ? resolveLocalized(product.name, locale, defaultContentLocale)
    : '';
  const productSlug = product
    ? resolveLocalized(product.slug, locale, defaultContentLocale)
    : '';

  const getVariantDisplayStock = (v: ProductVariantItem): number => {
    const dist = variantByWarehouseMap.get(v.sku.toUpperCase());
    if (!dist) return v.stock;
    if (selectedWarehouseId === 'all') {
      const sum = Object.values(dist).reduce((s, n) => s + n, 0);
      return Math.max(v.stock, sum);
    }
    return dist[selectedWarehouseId] ?? 0;
  };

  return (
    <>
      <ResponsiveSlideover
        open={Boolean(product)}
        onClose={handleClose}
        title={productName}
        description={product ? `${product.sku} · ${statusLabel}` : undefined}
        icon={Package}
        size="lg"
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as PreviewTabId)}
        navigation={navigation}
        footer={
          product && (
            <>
              <Button
                type="button"
                variant="outline"
                size="md"
                title={t('actionQrLabel')}
                aria-label={t('actionQrLabel')}
                onClick={() => onBarcode(product, buildQrContext(null))}
                className="h-8 w-8 shrink-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('actionQrLabel')}</span>
              </Button>
              {onManageVariants && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  title={t('prodVariantsHeading')}
                  aria-label={t('prodVariantsHeading')}
                  onClick={() => onManageVariants(product)}
                  className="h-8 w-8 shrink-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('prodVariantsHeading')}</span>
                </Button>
              )}
              {canAdjustStock && (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  title={t('actionAdjustStock')}
                  aria-label={t('actionAdjustStock')}
                  onClick={() => onAdjustStock(product)}
                  className="h-8 w-8 shrink-0 p-0 sm:w-auto sm:gap-1.5 sm:px-3"
                >
                  <PackagePlus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('actionAdjustStock')}</span>
                </Button>
              )}
              <Button
                type="button"
                size="md"
                onClick={() => onEdit(product)}
                className="h-8 shrink-0 gap-1.5 px-3"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('actionEdit')}</span>
              </Button>
            </>
          )
        }
      >
        {product && activeTab === 'overview' && (
          <div className="space-y-4">
            {product.model3d && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-3 py-2">
                <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                  <Box className="h-4 w-4 text-indigo-500" />
                  <span className="font-medium">
                    {t('prod3dBadgeLabel')} ({product.model3d.format.toUpperCase()})
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === 'gallery' ? 'default' : 'outline'}
                    onClick={() => setViewMode('gallery')}
                    className="h-7 rounded-md font-normal"
                  >
                    <ImageIcon className="h-3 w-3" />
                    <span>2D</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={viewMode === '3d' ? 'default' : 'outline'}
                    onClick={() => setViewMode('3d')}
                    className="h-7 rounded-md font-normal"
                  >
                    <Box className="h-3 w-3" />
                    <span>3D</span>
                  </Button>
                </div>
              </div>
            )}

            {product.model3d && viewMode === '3d' ? (
              <LazyModel3DPreview
                url={product.model3d.url}
                posterUrl={product.model3d.posterUrl}
                usdzUrl={product.model3d.usdzUrl}
                autoRotate={product.model3d.autoRotate}
                cameraControls={product.model3d.cameraControls}
                autoPlayAnimation={product.model3d.autoPlayAnimation}
              />
            ) : (
              (product.thumbnail || (product.gallery && product.gallery.length > 0)) && (
                <ImageGallery
                  items={[
                    ...(product.thumbnail ? [product.thumbnail] : []),
                    ...(product.gallery ?? []).filter((g) => g !== product.thumbnail),
                  ]}
                  alt={productName}
                  layout="hero-thumbs"
                  preset="preview"
                  thumbPreset="thumb"
                  heroAspectClassName="aspect-[16/9]"
                />
              )
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colPrice')}</p>
                <p className="mt-1 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-white">
                  {priceDisplay}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('prodCostLabel')}</p>
                <p className="mt-1 font-mono text-xs font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {product.costPrice ? formatVnd(product.costPrice, locale) : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('prodMarginLabel')}</p>
                <p
                  className={cn(
                    'mt-1 font-mono text-xs font-medium tabular-nums',
                    marginPct === null
                      ? 'text-slate-400'
                      : marginPct >= 20
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : marginPct > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {marginPct !== null ? `${marginPct}%` : '—'}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colStock')}</p>
                {trackingEnabled && product.manageStock !== false ? (
                  <p
                    className={cn(
                      'mt-1 font-mono text-xs font-medium tabular-nums',
                      product.stock === 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    )}
                  >
                    {product.stock} {product.uom || ''}
                  </p>
                ) : (
                  <p className="mt-1 font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                    ∞ · {t('invStockUnmanagedLabel')}
                  </p>
                )}
              </div>
            </div>

            {/* Warehouse Stock Breakdown Card */}
            {trackingEnabled &&
              product.manageStock !== false &&
              (loadingWarehouses || warehouses.length > 0) && (
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <Warehouse className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('prodWarehouseStockHeading')}</span>
                  </div>
                  {loadingWarehouses && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                  )}
                </div>
                {warehouses.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {warehouses.map((wh) => (
                      <button
                        key={wh.id}
                        type="button"
                        onClick={() => {
                          setSelectedWarehouseId(wh.id);
                          if (variants.length > 0) setActiveTab('variants');
                        }}
                        className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-3 py-2 text-left text-xs transition-colors hover:border-indigo-500/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {wh.name}
                          </p>
                          <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            {wh.code}
                            {wh.isDefault ? ` · ${t('prodWarehouseDefaultTag')}` : ''}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'shrink-0 font-mono text-xs font-medium tabular-nums',
                            wh.totalStock === 0
                              ? 'text-rose-500 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {wh.totalStock} {product.uom || ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)] px-3.5 text-xs">
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldSku')}</span>
                <CopyableText
                  value={product.sku}
                  label={t('fieldSku')}
                  textClassName="text-slate-900 dark:text-slate-100"
                />
              </div>
              {product.barcode && (
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="text-slate-500 dark:text-slate-400">{t('fieldBarcode')}</span>
                  <CopyableText
                    value={product.barcode}
                    label={t('fieldBarcode')}
                    textClassName="text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">{t('fieldCategory')}</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {product.categoryName || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <span className="text-slate-500 dark:text-slate-400">{t('prodTypeLabel')}</span>
                <span className="text-slate-900 dark:text-slate-100">
                  {variants.length > 0
                    ? `${t('prodTypeVariable')} · ${variants.length} ${t('prodVariantsSuffix')}`
                    : t('prodTypeSimple')}
                </span>
              </div>
              {product.tags && product.tags.length > 0 && (
                <div className="flex items-center justify-between gap-3 py-2">
                  <span className="shrink-0 text-slate-500 dark:text-slate-400">{t('fieldTags')}</span>
                  <span className="truncate text-right text-slate-700 dark:text-slate-300">
                    {product.tags.join(' · ')}
                  </span>
                </div>
              )}
            </div>

            {variants.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-indigo-500/20 bg-indigo-500/[0.05] px-3.5 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {variants.length} {t('prodVariantsSuffix')}
                    {options.length > 0 && (
                      <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                        · {options.map((o) => o.title).join(', ')}
                      </span>
                    )}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab('variants')}
                  className="h-7 shrink-0"
                >
                  {t('slideoverViewTabAction')}
                </Button>
              </div>
            )}

            {/* Google Search / Storefront Link Preview */}
            <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Search className="h-3 w-3" />
                <span>{t('seoSerpPreviewTitle')}</span>
              </div>
              <SeoPreviewUrl
                path={`products/${productSlug || product.sku.toLowerCase()}`}
                adminDetailPath={`/products/${product.id}`}
              />
              <p className="line-clamp-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
                {resolveLocalized(
                  product.seo?.metaTitle ?? {},
                  locale,
                  defaultContentLocale,
                  productName || t('prodSearchTitleFallback')
                )}
              </p>
              <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {resolveLocalized(
                  product.seo?.metaDescription ?? {},
                  locale,
                  defaultContentLocale,
                  t('prodSearchDescFallback')
                )}
              </p>
            </div>
          </div>
        )}

        {product && activeTab === 'variants' && (
          <div className="space-y-4">
            {/* Warehouse Filter Bar for Variants */}
            {(loadingWarehouses || warehouses.length > 0) && (
              <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/35 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <Warehouse className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('prodWarehouseFilterLabel')}</span>
                  </span>
                  {loadingWarehouses && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
                  )}
                </div>
                {warehouses.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant={selectedWarehouseId === 'all' ? 'default' : 'outline'}
                      className="h-7 rounded-md px-2.5 text-xs font-normal"
                      onClick={() => setSelectedWarehouseId('all')}
                    >
                      <span>{t('prodWarehouseAllLabel')}</span>
                      <span className="ml-1 font-mono text-[11px] opacity-80">
                        ({warehouseData?.productTotalStock ?? product.stock})
                      </span>
                    </Button>
                    {warehouses.map((wh) => (
                      <Button
                        key={wh.id}
                        type="button"
                        size="sm"
                        variant={selectedWarehouseId === wh.id ? 'default' : 'outline'}
                        className="h-7 rounded-md px-2.5 text-xs font-normal"
                        onClick={() => setSelectedWarehouseId(wh.id)}
                      >
                        <span>{wh.name}</span>
                        <span className="ml-1 font-mono text-[11px] opacity-80">
                          ({wh.totalStock})
                        </span>
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {options.length > 0 && (
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/35 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {t('prodOptionsHeading')} ({options.length})
                  </span>
                  {onManageVariants && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => onManageVariants(product)}
                      className="h-7"
                    >
                      <Layers className="h-3 w-3" />
                      <span>{t('prodManageVariantsAction')}</span>
                    </Button>
                  )}
                </div>
                <div className="space-y-1.5 text-xs">
                  {options.map((opt) => (
                    <div key={opt.code || opt.title} className="flex items-baseline gap-2">
                      <span className="shrink-0 font-medium text-slate-600 dark:text-slate-300">
                        {opt.title}:
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {opt.values.join(' · ')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {variants.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--tm-hairline-strong)] px-4 py-8 text-center">
                <Layers className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {t('prodNoVariantsYet')}
                </p>
                {onManageVariants && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onManageVariants(product)}
                    className="mt-3"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>{t('prodManageVariantsAction')}</span>
                  </Button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)]">
                {variants.map((v, vIdx) => {
                  const displayStock = getVariantDisplayStock(v);
                  const whDist = variantByWarehouseMap.get(v.sku.toUpperCase());

                  return (
                    <div
                      key={`${v.sku}-${vIdx}`}
                      className="flex items-center gap-2.5 px-3 py-2.5 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <button
                        type="button"
                        onClick={() => setInspectedVariant(v)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.05]">
                          <SmartImage
                            src={v.thumbnail || product.thumbnail}
                            alt={v.label}
                            preset="xs"
                            fit="cover"
                            containerClassName="h-full w-full"
                            fallbackIcon={<ImageIcon className="h-3.5 w-3.5 text-slate-400" />}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {v.label}
                          </p>
                          <div className="flex items-center gap-1">
                            <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {v.sku}
                              {v.attributes.length > 0
                                ? ` · ${v.attributes.map((a) => `${a.k}: ${a.v}`).join(' / ')}`
                                : ''}
                            </p>
                            <CopyButton value={v.sku} label={t('fieldSku')} />
                          </div>
                          {selectedWarehouseId === 'all' && warehouses.length > 0 && whDist && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              {warehouses.map((wh) => {
                                const qty = whDist[wh.id] ?? 0;
                                return (
                                  <span
                                    key={wh.id}
                                    className={cn(
                                      'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] tabular-nums',
                                      qty > 0
                                        ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                        : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-400'
                                    )}
                                  >
                                    <span>{wh.code}:</span>
                                    <strong>{qty}</strong>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {formatVnd(v.price, locale)}
                          </p>
                          <p
                            className={cn(
                              'text-[11px]',
                              displayStock === 0
                                ? 'text-rose-500 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                            )}
                          >
                            {selectedWarehouse
                              ? `${selectedWarehouse.code}: ${displayStock}`
                              : `${t('colStock')}: ${displayStock}`}
                          </p>
                        </div>
                      </button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title={t('actionQrLabel')}
                        className="h-7 w-7 shrink-0 rounded-md p-0"
                        onClick={() => onBarcode(product, buildQrContext(v.sku))}
                      >
                        <QrCode className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {product && activeTab === 'specs' && (
          <div className="space-y-4">
            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('prodSpecsHeading')} ({attributes.length})
              </h4>
              {attributes.length === 0 ? (
                <p className="rounded-lg border border-[var(--tm-hairline)] px-3.5 py-4 text-xs text-slate-500 dark:text-slate-400">
                  {t('emptyDesc')}
                </p>
              ) : (
                <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)] text-xs">
                  {attributes.map((a, idx) => (
                    <div
                      key={`${a.k}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2"
                    >
                      <span className="text-slate-500 dark:text-slate-400">{a.k}</span>
                      <span className="font-medium text-slate-900 dark:text-slate-100">{a.v}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {product.shipping && (
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Truck className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t('prodShippingHeading')}</span>
                </h4>
                <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/35 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-slate-500">{t('prodWeightLabel')}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {product.shipping.weight || 0} g
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{t('prodLengthLabel')}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {product.shipping.length || 0} cm
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{t('prodWidthLabel')}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {product.shipping.width || 0} cm
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">{t('prodHeightLabel')}</p>
                    <p className="mt-0.5 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {product.shipping.height || 0} cm
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Globe className="h-3.5 w-3.5 text-slate-400" />
                <span>SEO</span>
              </h4>
              <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3.5 text-xs">
                <CopyableText
                  value={`/products/${productSlug || product.sku.toLowerCase()}`}
                  label="URL"
                  textClassName="text-[11px] text-emerald-700 dark:text-emerald-400"
                />
                <p className="mt-1 font-medium text-indigo-700 dark:text-indigo-300">
                  {resolveLocalized(product.seo?.metaTitle, locale, defaultContentLocale) ||
                    productName}
                </p>
                <p className="mt-1 line-clamp-2 text-slate-600 dark:text-slate-300">
                  {resolveLocalized(product.seo?.metaDescription, locale, defaultContentLocale) ||
                    '—'}
                </p>
              </div>
            </div>
          </div>
        )}

        {product && activeTab === 'description' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('fieldDescription')}
              </span>
              <div className="inline-flex rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/60 p-0.5">
                {(['vi', 'en'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setDescLocale(code)}
                    className={cn(
                      'rounded px-2 py-0.5 font-mono text-[11px] uppercase transition-colors',
                      descLocale === code
                        ? 'bg-[var(--tm-surface-solid)] text-indigo-600 shadow-xs dark:text-indigo-300'
                        : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                    )}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>
            <div
              className="tm-editor-prose max-h-[420px] overflow-y-auto rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-4 text-sm text-slate-700 dark:text-slate-200"
              dangerouslySetInnerHTML={{
                __html: sanitizeRichHtml(
                  resolveLocalized(
                    product.description,
                    descLocale,
                    defaultContentLocale,
                    `<p>${t('previewNoContent')}</p>`
                  )
                ),
              }}
            />
          </div>
        )}
      </ResponsiveSlideover>

      {/* Focused Modal for inspecting an individual Variant + Per-Warehouse Stock + QR */}
      <ResponsiveModal
        open={Boolean(inspectedVariant)}
        onClose={() => setInspectedVariant(null)}
        title={inspectedVariant?.label || ''}
        description={inspectedVariant?.sku}
        icon={Layers}
        size="sm"
        footer={
          product &&
          inspectedVariant && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  const targetSku = inspectedVariant.sku;
                  setInspectedVariant(null);
                  onBarcode(product, buildQrContext(targetSku));
                }}
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{t('actionQrLabel')}</span>
              </Button>
              {onManageVariants && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setInspectedVariant(null);
                    onManageVariants(product);
                  }}
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t('prodManageVariantsAction')}</span>
                </Button>
              )}
            </div>
          )
        }
      >
        {inspectedVariant && product && (
          <div className="space-y-3.5 text-xs">
            {(inspectedVariant.thumbnail || product.thumbnail) && (
              <div className="mx-auto aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]">
                <SmartImage
                  src={inspectedVariant.thumbnail || product.thumbnail}
                  alt={inspectedVariant.label}
                  preset="card"
                  fit="cover"
                  containerClassName="h-full w-full"
                />
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                <p className="text-[11px] text-slate-500">{t('colPrice')}</p>
                <p className="mt-0.5 font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(inspectedVariant.price, locale)}
                </p>
              </div>
              <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                <p className="text-[11px] text-slate-500">{t('prodCostLabel')}</p>
                <p className="mt-0.5 font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                  {inspectedVariant.costPrice ? formatVnd(inspectedVariant.costPrice, locale) : '—'}
                </p>
              </div>
              <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-2.5">
                <p className="text-[11px] text-slate-500">{t('colStock')}</p>
                <p className="mt-0.5 font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                  {inspectedVariant.stock}
                </p>
              </div>
            </div>

            {/* Per-warehouse breakdown inside Variant Modal */}
            {warehouses.length > 0 && (
              <div className="rounded-md border border-[var(--tm-hairline)]">
                <div className="flex items-center gap-1.5 border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200">
                  <Warehouse className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{t('prodWarehouseStockHeading')}</span>
                </div>
                <div className="divide-y divide-[var(--tm-hairline)] px-3">
                  {warehouses.map((wh) => {
                    const whQty =
                      variantByWarehouseMap.get(inspectedVariant.sku.toUpperCase())?.[wh.id] ?? 0;
                    return (
                      <div key={wh.id} className="flex items-center justify-between gap-2 py-2">
                        <span className="truncate text-slate-600 dark:text-slate-300">
                          {wh.name}{' '}
                          <span className="font-mono text-[10px] text-slate-400">({wh.code})</span>
                        </span>
                        <span
                          className={cn(
                            'font-mono font-medium tabular-nums',
                            whQty > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400'
                          )}
                        >
                          {whQty} {product.uom || ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)] px-3">
              <div className="flex items-center justify-between gap-2 py-2">
                <span className="text-slate-500">{t('fieldSku')}</span>
                <CopyableText
                  value={inspectedVariant.sku}
                  label={t('fieldSku')}
                  textClassName="text-slate-900 dark:text-slate-100"
                />
              </div>
              {inspectedVariant.barcode && (
                <div className="flex items-center justify-between gap-2 py-2">
                  <span className="text-slate-500">{t('fieldBarcode')}</span>
                  <CopyableText
                    value={inspectedVariant.barcode}
                    label={t('fieldBarcode')}
                    textClassName="text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              {inspectedVariant.attributes.map((attr, aIdx) => (
                <div key={`${attr.k}-${attr.v}-${aIdx}`} className="flex justify-between gap-2 py-2">
                  <span className="text-slate-500">{attr.k}</span>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{attr.v}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </ResponsiveModal>
    </>
  );
}
