'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { CheckSquare, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useI18n } from './I18nProvider';

export interface FloatingBulkBarProps {
  selectedCount: number;
  onClear: () => void;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

/**
 * Floating bottom-center bulk action bar rendered via Portal so selecting rows
 * never pushes down or shifts the data grid layout. Supports Esc to clear selection.
 */
export function FloatingBulkBar({
  selectedCount,
  onClear,
  disabled = false,
  className,
  children,
}: FloatingBulkBarProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (selectedCount <= 0 || disabled) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Do not clear selection if a modal/dialog is currently open above the bulk bar
      if (document.querySelector('[role="dialog"]')) return;
      onClear();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedCount, disabled, onClear]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {selectedCount > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.98 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          role="region"
          aria-label={t('bulkSelectedPrefix')}
          className={cn(
            'fixed right-3 bottom-16 left-3 z-40 mx-auto flex max-w-4xl flex-wrap items-center gap-2 rounded-lg border border-indigo-500/35 bg-[var(--tm-surface-solid)]/95 px-3 py-2 text-xs shadow-xl backdrop-blur-xl md:right-6 md:bottom-5 md:left-6',
            className
          )}
        >
          <div className="flex shrink-0 items-center gap-1.5 border-r border-[var(--tm-hairline-strong)] pr-2.5">
            <CheckSquare className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span className="font-mono font-medium tabular-nums text-indigo-700 dark:text-indigo-300">
              {selectedCount}
            </span>
            <span className="hidden text-slate-600 sm:inline dark:text-slate-300">
              {t('bulkSelectedPrefix')}
            </span>
          </div>

          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {children}
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={onClear}
            title={`${t('bulkClearBtn')} (ESC)`}
            aria-label={t('bulkClearBtn')}
            className="h-7 w-7 shrink-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
