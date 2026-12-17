'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useI18n } from './I18nProvider';
import { useTheme } from './ThemeProvider';

export interface SlideoverTab {
  id: string;
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  badge?: number | string;
}

export interface SlideoverRecordNav {
  currentIndex: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}

interface ResponsiveSlideoverProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  maxWidthClass?: string;
  tabs?: SlideoverTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  navigation?: SlideoverRecordNav;
  footer?: React.ReactNode;
  headerRight?: React.ReactNode;
  mobileBackButton?: boolean;
  disableBackdropClose?: boolean;
  children: React.ReactNode;
}

const WIDTH_MAP = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-3xl',
};

export function ResponsiveSlideover({
  open,
  onClose,
  title,
  description,
  subtitle,
  icon: Icon,
  size = 'md',
  maxWidthClass,
  tabs,
  activeTab,
  onTabChange,
  navigation,
  footer,
  headerRight,
  mobileBackButton = true,
  disableBackdropClose = false,
  children,
}: ResponsiveSlideoverProps) {
  const { t } = useI18n();
  const { appearance } = useTheme();
  const isRightHand = appearance.mobileHandMode === 'right';

  const hasPrev = Boolean(navigation && navigation.currentIndex > 0);
  const hasNext = Boolean(navigation && navigation.currentIndex >= 0 && navigation.currentIndex < navigation.total - 1);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableBackdropClose) {
        onClose();
        return;
      }
      if (!navigation) return;
      const target = e.target as HTMLElement | null;
      const isEditingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingField) return;
      if (e.altKey && e.key === 'ArrowLeft' && hasPrev) {
        e.preventDefault();
        navigation.onPrev();
      } else if (e.altKey && e.key === 'ArrowRight' && hasNext) {
        e.preventDefault();
        navigation.onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, disableBackdropClose, navigation, hasPrev, hasNext]);

  if (typeof document === 'undefined') return null;

  const showFooter = Boolean(footer) || mobileBackButton;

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
            onClick={() => {
              if (!disableBackdropClose) onClose();
            }}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, x: 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 28 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              'glass-panel surface-solid relative z-10 flex h-full w-full flex-col overflow-hidden rounded-none border-l border-[var(--tm-hairline-strong)] shadow-2xl',
              maxWidthClass || WIDTH_MAP[size]
            )}
          >
            <header className="flex min-h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--tm-hairline)] px-4 py-2 sm:min-h-14 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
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
                  {(description || subtitle) && (
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {description || subtitle}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {navigation && navigation.total > 1 && navigation.currentIndex >= 0 && (
                  <div className="flex items-center gap-1 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/70 p-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={!hasPrev}
                      onClick={navigation.onPrev}
                      title={`${t('slideoverPrevRecord')} (Alt+←)`}
                      aria-label={t('slideoverPrevRecord')}
                      className="h-6 w-6"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </Button>
                    <span className="px-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {navigation.currentIndex + 1}/{navigation.total}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={!hasNext}
                      onClick={navigation.onNext}
                      title={`${t('slideoverNextRecord')} (Alt+→)`}
                      aria-label={t('slideoverNextRecord')}
                      className="h-6 w-6"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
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

            {tabs && tabs.length > 0 && onTabChange && (
              <div
                role="tablist"
                aria-label={title}
                className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-4 py-1.5 sm:px-6"
              >
                {tabs.map((tab) => {
                  const TabIcon = tab.icon;
                  const isActive = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => onTabChange(tab.id)}
                      className={cn(
                        'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-normal whitespace-nowrap transition-colors',
                        isActive
                          ? 'bg-[var(--tm-surface-solid)] text-indigo-600 shadow-xs ring-1 ring-[var(--tm-hairline-strong)] dark:text-indigo-300'
                          : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100'
                      )}
                    >
                      {TabIcon && <TabIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />}
                      <span>{tab.label}</span>
                      {tab.badge !== undefined && tab.badge !== '' && (
                        <span
                          className={cn(
                            'font-mono text-[10px] tabular-nums',
                            isActive
                              ? 'text-indigo-500 dark:text-indigo-300'
                              : 'text-slate-400 dark:text-slate-500'
                          )}
                        >
                          ({tab.badge})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {children}
            </div>

            {showFooter && (
              <footer
                className={cn(
                  'shrink-0 items-center gap-2 border-t border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 px-4 py-2.5 pb-safe sm:px-6',
                  footer ? 'flex justify-between lg:justify-end' : 'flex lg:hidden',
                  isRightHand ? 'flex-row-reverse lg:flex-row' : 'flex-row'
                )}
              >
                {mobileBackButton && (
                  <Button
                    variant="outline"
                    size="md"
                    disabled={disableBackdropClose}
                    onClick={onClose}
                    className="shrink-0 gap-1.5 lg:hidden"
                  >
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
                )}
                {footer && (
                  <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2 lg:flex-initial">
                    {footer}
                  </div>
                )}
              </footer>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
