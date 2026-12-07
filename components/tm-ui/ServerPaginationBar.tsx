'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';

interface ServerPaginationBarProps {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  loading?: boolean;
  onPageChange: (nextPage: number) => void;
  onLimitChange?: (nextLimit: number) => void;
  limitOptions?: number[];
}

export function ServerPaginationBar({
  page,
  limit,
  total,
  totalPages,
  loading = false,
  onPageChange,
  onLimitChange,
  limitOptions = [25, 50, 100],
}: ServerPaginationBarProps) {
  const { t } = useI18n();

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const from = total === 0 ? 0 : (safePage - 1) * limit + 1;
  const to = total === 0 ? 0 : Math.min(total, safePage * limit);

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
        {t('pagShowingRange')
          .replace('{from}', String(from))
          .replace('{to}', String(to))
          .replace('{total}', String(total))}
      </span>

      {onLimitChange && (
        <div className="flex items-center gap-1.5">
          <span className="hidden text-slate-400 sm:inline">{t('pagPerPage')}</span>
          <div className="w-[74px]">
            <AppSelect
              value={String(limit)}
              aria-label={t('pagPerPage')}
              onValueChange={(val) => {
                const n = Number(val);
                if (Number.isFinite(n) && n > 0) onLimitChange(n);
              }}
              className="h-8 text-xs"
            >
              {limitOptions.map((opt) => (
                <option key={opt} value={String(opt)}>
                  {opt}
                </option>
              ))}
            </AppSelect>
          </div>
        </div>
      )}

      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={loading || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          aria-label={t('pagPrev')}
          title={t('pagPrev')}
          className="h-8 w-8 min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <span className="min-w-[68px] text-center font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
          {t('pagPageOf')
            .replace('{page}', String(safePage))
            .replace('{totalPages}', String(safeTotalPages))}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          disabled={loading || safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          aria-label={t('pagNext')}
          title={t('pagNext')}
          className="h-8 w-8 min-h-[36px] min-w-[36px] md:min-h-0 md:min-w-0"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
