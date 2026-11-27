'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
  {
    variants: {
      variant: {
        default: 'bg-indigo-600 text-white hover:bg-indigo-500',
        secondary:
          'border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)] text-slate-800 hover:bg-slate-200/70 dark:text-slate-100 dark:hover:bg-white/10',
        outline:
          'border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200',
        ghost:
          'text-slate-600 hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white',
        destructive: 'bg-rose-600 text-white hover:bg-rose-500',
      },
      size: {
        sm: 'h-7 px-2.5 text-xs',
        md: 'h-8 px-3 text-xs',
        lg: 'h-9 px-3.5 text-[13px]',
        icon: 'h-7 w-7 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'md',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = 'Button';

export { buttonVariants };
