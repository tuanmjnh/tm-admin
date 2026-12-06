'use client';

import React, { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { encodeCode39Bars } from '@/lib/barcode';
import { resolveLocalized } from '@/lib/i18n/messages';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { AppInput } from '@/components/ui/input';
import { formatVnd, type ProductItem } from '../../types';

interface ProductBarcodeSlideoverProps {
  target: ProductItem | null;
  onClose: () => void;
}

export function ProductBarcodeSlideover({
  target,
  onClose,
}: ProductBarcodeSlideoverProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [labelCopies, setLabelCopies] = useState<number>(4);
  const [labelShowPrice, setLabelShowPrice] = useState<boolean>(true);
  const [labelShowSku, setLabelShowSku] = useState<boolean>(true);

  const barcodeBars = useMemo(
    () => (target ? encodeCode39Bars(target.sku) : []),
    [target]
  );

  return (
    <ResponsiveSlideover
      open={Boolean(target)}
      onClose={onClose}
      title={t('barcodeSlideoverTitle')}
      description={t('barcodeSlideoverDesc')}
      size="md"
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
            onClick={() => window.print()}
            className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t('barcodePrintBtn')}</span>
          </button>
        </>
      }
    >
      {target && (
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
                  setLabelCopies(
                    Number.isFinite(n) ? Math.max(1, Math.min(24, Math.round(n))) : 1
                  );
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
                key={`${target.id}-lbl-${idx}`}
                className="flex flex-col justify-between rounded-xl border border-slate-300 bg-white p-3.5 text-slate-950 shadow-xs"
              >
                <div className="truncate text-xs font-semibold text-slate-900">
                  {resolveLocalized(target.name, locale, defaultContentLocale)}
                </div>

                <div
                  className="my-2.5 flex h-12 w-full items-stretch bg-white px-1"
                  aria-label={`Code-39 ${target.sku}`}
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
                      *{target.sku.toUpperCase()}*
                    </span>
                  ) : (
                    <span />
                  )}
                  {labelShowPrice && (
                    <span className="font-mono text-xs font-bold tabular-nums text-slate-950">
                      {formatVnd(target.price, locale)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </ResponsiveSlideover>
  );
}
