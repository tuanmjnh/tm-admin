'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ListFooterProps {
  count?: number;
  loading?: boolean;
  hasMore?: boolean;
  showNoMore?: boolean;
  labels?: {
    records?: string;
    loading?: string;
    noMore?: string;
  };
  left?: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}

/**
 * Standardized list/grid footer: record summary on #left, active loading indicator only while loading.
 */
export function ListFooter({
  count = 0,
  loading = false,
  hasMore = false,
  showNoMore = false,
  labels,
  left,
  right,
  className,
}: ListFooterProps) {
  const recordsLabel = labels?.records ?? 'bản ghi';
  const loadingLabel = labels?.loading ?? 'Đang tải...';
  const noMoreLabel = labels?.noMore ?? 'Đã tải hết';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2.5 text-xs text-slate-500 dark:text-slate-400',
        className
      )}
    >
      <div className="flex items-center gap-2">
        {left ?? (
          <span className="font-mono tabular-nums">
            {count} {recordsLabel}
          </span>
        )}
        {loading && (
          <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{loadingLabel}</span>
          </span>
        )}
        {!loading && !hasMore && showNoMore && (
          <span className="text-slate-400 dark:text-slate-500">{noMoreLabel}</span>
        )}
      </div>
      {right && <div className="flex items-center gap-2">{right}</div>}
    </div>
  );
}
