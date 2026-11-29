'use client';

import React from 'react';
import { LayoutGrid, List } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
 * Compact icon-only segmented toggle with shadcn/ui Tooltip for switching
 * between 'list' and 'grid' views across the entire app.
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
    <TooltipProvider delayDuration={150}>
      <div
        role="group"
        aria-label="View mode"
        className={cn(
          'inline-flex h-8 shrink-0 items-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5',
          className
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={listLabel}
              aria-pressed={value === 'list'}
              onClick={() => onChange('list')}
              className={cn(
                'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] transition-colors',
                value === 'list'
                  ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              <List className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{listLabel}</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={gridLabel}
              aria-pressed={value === 'grid'}
              onClick={() => onChange('grid')}
              className={cn(
                'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[5px] transition-colors',
                value === 'grid'
                  ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{gridLabel}</TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
