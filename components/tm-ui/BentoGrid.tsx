'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface BentoGridProps {
  children: React.ReactNode;
  className?: string;
}

export function BentoGrid({ children, className }: BentoGridProps) {
  return (
    <div className={cn('grid grid-cols-1 gap-3 sm:grid-cols-6 lg:grid-cols-12', className)}>
      {children}
    </div>
  );
}

const SPAN_LG: Record<number, string> = {
  1: 'lg:col-span-1',
  2: 'lg:col-span-2',
  3: 'lg:col-span-3',
  4: 'lg:col-span-4',
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  7: 'lg:col-span-7',
  8: 'lg:col-span-8',
  9: 'lg:col-span-9',
  10: 'lg:col-span-10',
  11: 'lg:col-span-11',
  12: 'lg:col-span-12',
};

const SPAN_SM: Record<number, string> = {
  1: 'sm:col-span-1',
  2: 'sm:col-span-2',
  3: 'sm:col-span-3',
  4: 'sm:col-span-4',
  5: 'sm:col-span-5',
  6: 'sm:col-span-6',
};

interface BentoCardProps {
  span?: number;
  spanSm?: number;
  title?: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  /** Opaque surface for dense data grids/tables */
  solid?: boolean;
  /** Real backdrop blur — use selectively for hero/summary cards */
  blur?: boolean;
  /** Remove default body padding */
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

export function BentoCard({
  span = 12,
  spanSm = 6,
  title,
  subtitle,
  icon: Icon,
  action,
  solid = false,
  blur = false,
  flush = false,
  className,
  bodyClassName,
  children,
}: BentoCardProps) {
  const hasHeader = Boolean(title || action);

  return (
    <Card
      className={cn(
        SPAN_LG[span] ?? SPAN_LG[12],
        SPAN_SM[spanSm] ?? SPAN_SM[6],
        solid && 'surface-solid',
        blur && !solid && 'glass-blur',
        className
      )}
    >
      {hasHeader && (
        <CardHeader>
          <div className="flex min-w-0 items-start gap-2.5">
            {Icon && (
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-indigo-600 dark:text-indigo-400">
                <Icon className="h-3.5 w-3.5" />
              </span>
            )}
            <div className="min-w-0">
              {title && <CardTitle>{title}</CardTitle>}
              {subtitle && <CardDescription>{subtitle}</CardDescription>}
            </div>
          </div>
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent
        className={cn(
          flush
            ? 'p-0 sm:p-0'
            : hasHeader
              ? 'px-4 pt-0 pb-4 sm:px-5 sm:pt-0 sm:pb-5'
              : 'flex flex-col justify-center p-4 sm:p-5',
          bodyClassName
        )}
      >
        {children}
      </CardContent>
    </Card>
  );
}
