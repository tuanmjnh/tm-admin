'use client';

import React from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ViewMode } from './types';

export interface ViewModeToggleProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
  labels?: {
    list?: string;
    grid?: string;
  };
  className?: string;
}

/**
 * Compact segmented toggle for switching between 'list' and 'grid' views.
 */
export function ViewModeToggle({
  value,
  onChange,
  labels,
  className,
}: ViewModeToggleProps) {
  const listLabel = labels?.list ?? 'Danh sách';
  const gridLabel = labels?.grid ?? 'Lưới';

  return (
    <div
      role="group"
      aria-label="View mode"
      className={cn(
        'inline-flex items-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5',
        className
      )}
    >
      <button
        type="button"
        title={listLabel}
        aria-label={listLabel}
        aria-pressed={value === 'list'}
        onClick={() => onChange('list')}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2 text-xs font-normal transition-colors whitespace-nowrap',
          value === 'list'
            ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        )}
      >
        <List className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{listLabel}</span>
      </button>
      <button
        type="button"
        title={gridLabel}
        aria-label={gridLabel}
        aria-pressed={value === 'grid'}
        onClick={() => onChange('grid')}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2 text-xs font-normal transition-colors whitespace-nowrap',
          value === 'grid'
            ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        )}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{gridLabel}</span>
      </button>
    </div>
  );
}
