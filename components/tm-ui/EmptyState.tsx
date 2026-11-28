'use client';

import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  actionLabel?: string;
  actionIcon?: LucideIcon;
  onAction?: () => void;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Portable empty-state placeholder for lists, grids, and detail panels.
 */
export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  actionIcon: ActionIcon,
  onAction,
  className,
  children,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-4 py-10 text-center',
        className
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] text-slate-400 dark:text-slate-500">
        <Icon className="h-5 w-5" />
      </div>
      <p className="font-display text-sm font-medium text-slate-900 dark:text-slate-100">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{description}</p>
      )}
      {actionLabel && onAction && (
        <Button size="sm" onClick={onAction} className="mt-4">
          {ActionIcon && <ActionIcon className="h-3.5 w-3.5" />}
          <span>{actionLabel}</span>
        </Button>
      )}
      {children}
    </div>
  );
}
