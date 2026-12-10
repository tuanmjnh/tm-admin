'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { Barcode, Box, Edit3, Image as ImageIcon, Loader2, PackagePlus } from 'lucide-react';
import { resolveLocalized } from '@/lib/i18n/messages';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ImageGallery } from '@/components/tm-ui/SmartImage';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { Button } from '@/components/ui/button';
import { formatVnd, type ProductItem } from '../../types';

const LazyModel3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[16/10] w-full items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-[#0e1118]">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
    </div>
  ),
});

interface ProductPreviewSlideoverProps {
  product: ProductItem | null;
  statusLabel: string;
  onClose: () => void;
  onBarcode: (product: ProductItem) => void;
  onAdjustStock: (product: ProductItem) => void;
  onEdit: (product: ProductItem) => void;
}

export function ProductPreviewSlideover({
  product,
  statusLabel,
  onClose,
  onBarcode,
  onAdjustStock,
  onEdit,
}: ProductPreviewSlideoverProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');

  const handleClose = () => {
    setViewMode('gallery');
    onClose();
  };

  return (
    <ResponsiveSlideover
      open={Boolean(product)}
      onClose={handleClose}
      title={product ? resolveLocalized(product.name, locale, defaultContentLocale) : ''}
      description={product ? `${product.sku} · ${statusLabel}` : undefined}
      size="md"
      footer={
        product && (
          <>
            <button
              type="button"
              onClick={() => onBarcode(product)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
            >
              <Barcode className="h-3.5 w-3.5" />
              <span>{t('actionBarcodeLabel')}</span>
            </button>
            <button
              type="button"
              onClick={() => onAdjustStock(product)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-200 px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
            >
              <PackagePlus className="h-3.5 w-3.5" />
              <span>{t('actionAdjustStock')}</span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(product)}
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>{t('actionEdit')}</span>
            </button>
          </>
        )
      }
    >
      {product && (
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
                alt={resolveLocalized(product.name, locale, defaultContentLocale)}
                layout="hero-thumbs"
                preset="preview"
                thumbPreset="thumb"
                heroAspectClassName="aspect-[16/10]"
              />
            )
          )}

          <div className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 p-3.5 sm:grid-cols-3">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colPrice')}</p>
              <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                {formatVnd(product.price, locale)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('prodCostLabel')}</p>
              <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">
                {product.costPrice ? formatVnd(product.costPrice, locale) : '—'}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colStock')}</p>
              <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                {product.stock} {product.uom || ''}
              </p>
            </div>
          </div>

          {product.variants && product.variants.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('prodVariantsHeading')} ({product.variants.length})
              </h4>
              <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)]">
                {product.variants.map((v) => (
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

          {product.attributes && product.attributes.length > 0 && (
            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                {t('prodSpecsHeading')}
              </h4>
              <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)] text-xs">
                {product.attributes.map((a, idx) => (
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
                    product.description,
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
  );
}
