import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-medium whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default:
          'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-700 dark:text-slate-200',
        primary:
          'border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300',
        success:
          'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
        warning:
          'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
        danger:
          'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
