'use client';

import React, { useState } from 'react';
import { resolveLocalized } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { AppInput } from '@/components/ui/input';
import type { ProductItem } from '../../types';

interface ProductStockSlideoverProps {
  target: ProductItem | null;
  onClose: () => void;
  onApply: (target: ProductItem, delta: number) => Promise<void>;
}

export function ProductStockSlideover({
  target,
  onClose,
  onApply,
}: ProductStockSlideoverProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [stockDelta, setStockDelta] = useState<number>(10);

  return (
    <ResponsiveSlideover
      open={Boolean(target)}
      onClose={onClose}
      title={t('stockAdjustTitle')}
      description={t('stockAdjustDesc')}
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => target && void onApply(target, stockDelta)}
            className="btn-glass-primary min-h-[40px] px-4"
          >
            {t('stockApplyBtn')}
          </button>
        </>
      }
    >
      {target && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200/80 p-3.5 dark:border-white/10">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {resolveLocalized(target.name, locale, defaultContentLocale)}
            </p>
            <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
              {target.sku} · {t('stockCurrent')}: {target.stock}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
  );
}
