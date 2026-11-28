'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export type StatusTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'accent';

export interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  neutral:
    'border-slate-200/80 bg-slate-100/80 text-slate-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300',
  info:
    'border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
  success:
    'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warning:
    'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  danger:
    'border-rose-500/25 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  accent:
    'border-indigo-500/25 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
};

const DOT_CLASSES: Record<StatusTone, string> = {
  neutral: 'bg-slate-400',
  info: 'bg-cyan-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  accent: 'bg-indigo-500',
};

/**
 * Portable status pill with safe tone fallback and Dark/Light mode parity.
 */
export function StatusBadge({
  label,
  tone = 'neutral',
  dot = false,
  className,
}: StatusBadgeProps) {
  const safeTone = TONE_CLASSES[tone] ? tone : 'neutral';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-normal whitespace-nowrap',
        TONE_CLASSES[safeTone],
        className
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', DOT_CLASSES[safeTone])} />}
      <span>{label}</span>
    </span>
  );
}
