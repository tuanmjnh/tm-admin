'use client';

import React from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from './AuthProvider';
import { DropdownMenu } from './DropdownMenu';
import type { PageAction } from './types';

export interface RowActionsProps {
  actions: PageAction[];
  label?: string;
  sheetTitle?: string;
  align?: 'left' | 'right';
  className?: string;
}

const HARD_DELETE_ACTION_IDS = new Set(['delete', 'delete-remote']);

/**
 * Standardized trailing row/card dropdown actions button (icon + tooltip, Radix Portal + Mobile Sheet).
 * Automatically hides permanent delete actions for non-root accounts so UI matches server RBAC.
 */
export function RowActions({
  actions,
  label = 'Thao tác',
  sheetTitle = 'Thao tác',
  align = 'right',
  className,
}: RowActionsProps) {
  const { isRoot } = useAuth();
  const visibleActions = isRoot
    ? actions
    : actions.filter((act) => !HARD_DELETE_ACTION_IDS.has(act.id));

  if (visibleActions.length === 0) return null;

  return (
    <DropdownMenu
      align={align}
      actions={visibleActions}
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
