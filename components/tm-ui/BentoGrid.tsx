'use client';

import React from 'react';
import { cn } from '@/lib/utils';

interface BentoGridProps {
  children: React.ReactNode;
  className?: string;
}

export function BentoGrid({ children, className }: BentoGridProps) {
  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-6 xl:grid-cols-12 gap-3', className)}>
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
  return (
    <section
      className={cn(
        'glass-panel flex min-w-0 flex-col overflow-hidden transition-colors duration-150 hover:border-[var(--tm-hairline-strong)]',
        SPAN_XL[span] ?? SPAN_XL[12],
        SPAN_SM[spanSm] ?? SPAN_SM[6],
        solid && 'surface-solid',
        blur && !solid && 'glass-blur',
        className
      )}
    >
      {(title || action) && (
        <header className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-2.5 sm:px-5 sm:pt-5">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display truncate text-xs font-medium tracking-tight text-slate-900 sm:text-sm dark:text-slate-100">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </header>
      )}
      <div
        className={cn(
          'min-h-0 flex-1',
          flush
            ? ''
            : bodyClassName || (title || action ? 'px-4 pb-4 sm:px-5 sm:pb-5' : 'flex flex-col justify-center p-4 sm:p-5')
        )}
      >
        {children}
      </div>
    </section>
  );
}
