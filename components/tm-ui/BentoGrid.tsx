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
    <div className={cn('grid grid-cols-1 gap-3 sm:grid-cols-6 xl:grid-cols-12', className)}>
      {children}
    </div>
  );
}

const SPAN_XL: Record<number, string> = {
  1: 'xl:col-span-1',
  2: 'xl:col-span-2',
  3: 'xl:col-span-3',
  4: 'xl:col-span-4',
  5: 'xl:col-span-5',
  6: 'xl:col-span-6',
  7: 'xl:col-span-7',
  8: 'xl:col-span-8',
  9: 'xl:col-span-9',
  10: 'xl:col-span-10',
  11: 'xl:col-span-11',
  12: 'xl:col-span-12',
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
        SPAN_XL[span] ?? SPAN_XL[12],
        SPAN_SM[spanSm] ?? SPAN_SM[6],
        solid && 'surface-solid',
        blur && !solid && 'glass-blur',
        className
      )}
    >
      {hasHeader && (
        <CardHeader>
          <div className="min-w-0">
            {title && <CardTitle>{title}</CardTitle>}
            {subtitle && <CardDescription>{subtitle}</CardDescription>}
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
