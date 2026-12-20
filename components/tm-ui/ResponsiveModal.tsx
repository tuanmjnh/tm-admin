'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  HelpCircle,
  Info,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useI18n } from './I18nProvider';
import { useTheme } from './ThemeProvider';
import type { PageAction } from './types';

interface ResponsiveModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  footer?: React.ReactNode;
  headerRight?: React.ReactNode;
  disableBackdropClose?: boolean;
  zIndexClassName?: string;
  panelClassName?: string;
  bodyClassName?: string;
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
  icon: Icon,
  size = 'md',
  footer,
  headerRight,
  disableBackdropClose = false,
  zIndexClassName = 'z-50',
  panelClassName,
  bodyClassName,
  children,
}: ResponsiveModalProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableBackdropClose) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, disableBackdropClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className={cn(
            'fixed inset-0 flex items-stretch justify-center sm:items-center sm:p-4',
            zIndexClassName
          )}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!disableBackdropClose) onClose();
            }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'glass-panel surface-solid relative z-10 flex h-full w-full flex-col overflow-hidden rounded-none border-0 shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-2xl sm:border sm:border-[var(--tm-hairline-strong)]',
              SIZE_MAP[size],
              panelClassName
            )}
          >
            <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--tm-hairline)] px-4 py-2 sm:min-h-14 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={disableBackdropClose}
                  onClick={onClose}
                  aria-label={t('mobileBackBtn')}
                  className="-ml-1 shrink-0 lg:hidden"
                >
                  <ArrowLeft />
                </Button>
                {Icon && (
                  <div
                    className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)] text-indigo-600 dark:text-indigo-400 lg:flex"
                    aria-hidden="true"
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="font-display truncate text-sm font-medium tracking-tight text-slate-900 dark:text-slate-50 sm:text-base">
                    {title}
                  </h2>
                  {description && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {headerRight}
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={disableBackdropClose}
                  onClick={onClose}
                  aria-label={t('close')}
                  className="hidden lg:inline-flex"
                >
                  <X />
                </Button>
              </div>
            </header>

            <div
              className={cn(
                'min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5',
                bodyClassName
              )}
            >
              {children}
            </div>

            {footer && (
              <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-4 py-3 pb-safe sm:px-6">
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

export type ConfirmModalVariant = 'danger' | 'warning' | 'info' | 'success' | 'question';

interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  message: string;
  confirmLabel?: string;
  loadingLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  variant?: ConfirmModalVariant;
  icon?: React.ComponentType<{ className?: string }>;
}

const CONFIRM_VARIANT_STYLE: Record<
  ConfirmModalVariant,
  {
    icon: React.ComponentType<{ className?: string }>;
    badgeClass: string;
    buttonVariant: 'destructive' | 'default';
    buttonClass?: string;
  }
> = {
  danger: {
    icon: Trash2,
    badgeClass:
      'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:border-rose-400/25 dark:bg-rose-500/15 dark:text-rose-400',
    buttonVariant: 'destructive',
  },
  warning: {
    icon: AlertTriangle,
    badgeClass:
      'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:border-amber-400/25 dark:bg-amber-500/15 dark:text-amber-400',
    buttonVariant: 'default',
    buttonClass: 'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-500 dark:hover:bg-amber-600',
  },
  info: {
    icon: Info,
    badgeClass:
      'border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-400',
    buttonVariant: 'default',
  },
  question: {
    icon: HelpCircle,
    badgeClass:
      'border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:border-indigo-400/25 dark:bg-indigo-500/15 dark:text-indigo-400',
    buttonVariant: 'default',
  },
  success: {
    icon: CheckCircle2,
    badgeClass:
      'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-400',
    buttonVariant: 'default',
    buttonClass: 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-600',
  },
};

export function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  loadingLabel,
  cancelLabel,
  danger = false,
  variant,
  icon,
}: ConfirmModalProps) {
  const { t } = useI18n();
  const [submitting, setSubmitting] = useState(false);
  const effectiveVariant: ConfirmModalVariant = variant ?? (danger ? 'danger' : 'warning');
  const style = CONFIRM_VARIANT_STYLE[effectiveVariant];
  const IconComp = icon ?? style.icon;

  const handleConfirm = async () => {
    if (submitting) return;
    try {
      setSubmitting(true);
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      disableBackdropClose={submitting}
      footer={
        <>
          <Button variant="outline" size="md" disabled={submitting} onClick={onClose}>
            {cancelLabel ?? t('cancel')}
          </Button>
          <Button
            variant={style.buttonVariant}
            size="md"
            disabled={submitting}
            className={style.buttonClass}
            onClick={() => void handleConfirm()}
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <IconComp className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {submitting ? (loadingLabel ?? confirmLabel ?? t('confirm')) : (confirmLabel ?? t('confirm'))}
            </span>
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3.5">
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
            style.badgeClass
          )}
          aria-hidden="true"
        >
          <IconComp className="h-5 w-5" />
        </div>
        <p className="min-w-0 pt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {message}
        </p>
      </div>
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
  const { t } = useI18n();
  const { appearance } = useTheme();
  const isRightHand = appearance.mobileHandMode === 'right';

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
            className="relative z-10 w-full rounded-t-2xl border-t border-[var(--tm-hairline-strong)] bg-white shadow-2xl dark:bg-[#13161d]"
          >
            <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/15" />
            <div className="flex items-center justify-between border-b border-[var(--tm-hairline)] px-4 py-2.5">
              <span className="font-display text-sm font-medium text-slate-900 dark:text-slate-100">
                {title}
              </span>
            </div>
            <div className="flex max-h-[60vh] flex-col gap-0.5 overflow-y-auto p-2">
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
                      'flex h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-xs font-normal transition-colors disabled:opacity-45',
                      act.tone === 'danger'
                        ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                        : 'text-slate-800 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200'
                    )}
                  >
                    {Icon && <Icon className="h-4 w-4 shrink-0" />}
                    <span className="truncate">{act.label}</span>
                  </button>
                );
              })}
            </div>
            <footer
              className={cn(
                'flex items-center justify-between border-t border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-3 py-2.5 pb-safe',
                isRightHand ? 'flex-row-reverse' : 'flex-row'
              )}
            >
              <Button variant="outline" size="md" onClick={onClose} className="gap-1.5">
                {isRightHand ? (
                  <>
                    <span>{t('mobileBackBtn')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t('mobileBackBtn')}</span>
                  </>
                )}
              </Button>
            </footer>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
