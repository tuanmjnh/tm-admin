'use client';

import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
        <Button
          variant="ghost"
          size="icon-sm"
          title={label}
          aria-label={label}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          className={cn('shrink-0', className)}
        >
          <MoreHorizontal />
        </Button>
      )}
    />
  );
}
