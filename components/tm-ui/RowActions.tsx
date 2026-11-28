'use client';

import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu } from './DropdownMenu';
import type { PageAction } from './types';

export interface RowActionsProps {
  actions: PageAction[];
  label?: string;
  sheetTitle?: string;
  align?: 'left' | 'right';
  className?: string;
}

/**
 * Standardized trailing row/card dropdown actions button (icon + tooltip, Radix Portal + Mobile Sheet).
 */
export function RowActions({
  actions,
  label = 'Thao tác',
  sheetTitle = 'Thao tác',
  align = 'right',
  className,
}: RowActionsProps) {
  if (actions.length === 0) return null;

  return (
    <DropdownMenu
      align={align}
      actions={actions}
      sheetTitle={sheetTitle}
      trigger={({ toggle }) => (
        <button
          type="button"
          title={label}
          aria-label={label}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          className={cn(
            'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white',
            className
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      )}
    />
  );
}
