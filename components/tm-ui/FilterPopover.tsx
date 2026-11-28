'use client';

import React, { useState } from 'react';
import { Filter } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface FilterPopoverProps {
  /** Collapse filters into a popover button across all screen sizes (recommended when > 1 secondary filter). */
  popover?: boolean;
  label?: string;
  activeCount?: number;
  onReset?: () => void;
  resetLabel?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Responsive filter container for #right toolbar slot.
 * Renders inline on desktop when popover=false, or always as a Radix Portal popover when popover=true.
 */
export function FilterPopover({
  popover = false,
  label = 'Bộ lọc',
  activeCount = 0,
  onReset,
  resetLabel = 'Đặt lại',
  children,
  className,
}: FilterPopoverProps) {
  const [open, setOpen] = useState(false);

  return (
    <div className={cn('flex items-center gap-2', className)}>
      {!popover && <div className="hidden items-center gap-2 md:flex">{children}</div>}

      <div className={cn(popover ? 'block' : 'md:hidden')}>
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              title={label}
              aria-label={label}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200',
                activeCount > 0 && 'border-indigo-500/40 text-indigo-600 dark:text-indigo-300'
              )}
            >
              <Filter className="h-3.5 w-3.5" />
              <span>{label}</span>
              {activeCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-indigo-500/15 px-1 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                  {activeCount}
                </span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-72 space-y-3 p-3">
            <div className="flex items-center justify-between border-b border-[var(--tm-hairline)] pb-2">
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">{label}</span>
              {onReset && activeCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onReset();
                    setOpen(false);
                  }}
                  className="text-[11px] font-normal text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {resetLabel}
                </button>
              )}
            </div>
            <div className="space-y-2.5">{children}</div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}
