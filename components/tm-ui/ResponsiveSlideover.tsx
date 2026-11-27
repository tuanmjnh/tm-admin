'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from './I18nProvider';

interface ResponsiveSlideoverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  footer?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

const WIDTH_MAP = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-2xl',
};

export function ResponsiveSlideover({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  headerRight,
  children,
}: ResponsiveSlideoverProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'glass-panel surface-solid relative z-10 flex h-full w-full flex-col overflow-hidden rounded-none border-l border-[var(--tm-hairline-strong)] shadow-2xl',
              WIDTH_MAP[size]
            )}
          >
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--tm-hairline)] px-4 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('close')}
                  className="flex min-h-[44px] min-w-[44px] -ml-2 items-center justify-center rounded-lg text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300 sm:hidden"
                >
                  <ArrowLeft className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <h2 className="font-display truncate text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                    {title}
                  </h2>
                  {description && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {headerRight}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('close')}
                  className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 sm:flex"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {children}
            </div>

            {footer && (
              <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-4 py-3.5 sm:px-6">
                {footer}
              </footer>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
