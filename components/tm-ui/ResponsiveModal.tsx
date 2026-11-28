'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from './I18nProvider';
import type { PageAction } from './types';

interface ResponsiveModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

const SIZE_MAP = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
};

export function ResponsiveModal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  headerRight,
  children,
}: ResponsiveModalProps) {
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
          className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4"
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
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'glass-panel surface-solid relative z-10 flex h-full w-full flex-col overflow-hidden rounded-none border-0 shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-2xl sm:border sm:border-[var(--tm-hairline-strong)]',
              SIZE_MAP[size]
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

interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
}: ConfirmModalProps) {
  const { t } = useI18n();

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-md border border-[var(--tm-hairline-strong)] px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300"
          >
            {cancelLabel ?? t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={cn(
              'h-8 rounded-lg px-3.5 text-xs font-medium text-white transition-colors',
              danger ? 'bg-rose-600 hover:bg-rose-500' : 'bg-indigo-600 hover:bg-indigo-500'
            )}
          >
            {confirmLabel ?? t('confirm')}
          </button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{message}</p>
    </ResponsiveModal>
  );
}

interface BottomActionSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  actions: PageAction[];
}

export function BottomActionSheet({
  open,
  onClose,
  title,
  actions,
}: BottomActionSheetProps) {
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
          className="fixed inset-0 z-50 flex items-end justify-center lg:hidden"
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
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full rounded-t-2xl border-t border-[var(--tm-hairline-strong)] bg-white pb-safe shadow-2xl dark:bg-[#13161d]"
          >
            <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/15" />
            <div className="flex items-center justify-between border-b border-[var(--tm-hairline)] px-4 py-3">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-400"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col p-2">
              {actions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    disabled={act.disabled}
                    onClick={() => {
                      act.onSelect();
                      onClose();
                    }}
                    className={cn(
                      'flex min-h-[48px] w-full items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium transition-colors disabled:opacity-45',
                      act.tone === 'danger'
                        ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                        : 'text-slate-800 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200'
                    )}
                  >
                    {Icon && <Icon className="h-4 w-4 shrink-0" />}
                    <span>{act.label}</span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
