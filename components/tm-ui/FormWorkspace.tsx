'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Loader2, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BentoCard } from './BentoGrid';
import { useI18n } from './I18nProvider';
import { MOBILE_CUSTOM_FOOTER_SLOT_ID, useOptionalMobileBar } from './MobileBarContext';
import { useTheme } from './ThemeProvider';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface FormWorkspaceProps {
  /** Page heading title (rendered as Page h1) */
  title: string;
  /** Quiet inline metadata/subtitle under or beside title */
  subtitle?: string;
  /** Back button handler returning to parent list */
  onBack: () => void;
  /** Primary submit/save handler (also bound to Cmd/Ctrl+S) */
  onSave?: () => void | Promise<void>;
  /** Cancel button handler (defaults to onBack) */
  onCancel?: () => void;
  /** Custom primary save button label */
  saveLabel?: string;
  /** Custom cancel button label */
  cancelLabel?: string;
  /** Disable save while submitting */
  saving?: boolean;
  /** Disable save button when form is invalid or read-only */
  saveDisabled?: boolean;
  /** Optional dirty indicator text */
  dirty?: boolean;
  /** Extra controls placed on the right of the sticky top bar (e.g. locale switcher, AI assist) */
  headerExtra?: React.ReactNode;
  /** Primary main column (8/12 columns on desktop) */
  children: React.ReactNode;
  /** Optional right sticky sidebar column (4/12 columns on desktop) */
  sidebar?: React.ReactNode;
  className?: string;
}

export function FormWorkspace({
  title,
  subtitle,
  onBack,
  onSave,
  saveLabel,
  saving = false,
  saveDisabled = false,
  dirty = false,
  headerExtra,
  children,
  sidebar,
  className,
}: FormWorkspaceProps) {
  const { t } = useI18n();
  const { appearance } = useTheme();
  const mobileBar = useOptionalMobileBar();
  const registerCustomFooter = mobileBar?.registerCustomFooter;
  const isRightHand = appearance.mobileHandMode === 'right';
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!registerCustomFooter) return;
    return registerCustomFooter();
  }, [registerCustomFooter]);

  useEffect(() => {
    if (!onSave || saving || saveDisabled) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void onSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSave, saving, saveDisabled]);

  const backText = t('formBackBtn');
  const mobileBackText = t('mobileBackBtn');
  const saveText = saving ? t('formSavingBtn') : (saveLabel ?? t('save'));

  const mobileFooterSlot =
    mounted && typeof document !== 'undefined'
      ? document.getElementById(MOBILE_CUSTOM_FOOTER_SLOT_ID)
      : null;

  const mobileBarContent = (
    <div
      role="region"
      aria-label={title}
      className={cn(
        'flex min-h-10 items-center justify-between gap-2',
        isRightHand ? 'flex-row-reverse' : 'flex-row'
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={saving}
        onClick={onBack}
        aria-label={mobileBackText}
        title={mobileBackText}
        className="h-7 w-7 shrink-0 border-0 bg-transparent p-0 font-normal text-slate-600 shadow-none hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
      >
        {isRightHand ? (
          <ArrowRight className="h-4 w-4" />
        ) : (
          <ArrowLeft className="h-4 w-4" />
        )}
      </Button>

      <div className="no-scrollbar flex min-w-0 flex-1 touch-pan-x items-center justify-end gap-1.5 overflow-x-auto overscroll-x-contain">
        {onSave && (
          <Button
            type="button"
            size="sm"
            onClick={() => void onSave()}
            disabled={saving || saveDisabled}
            aria-label={saveText}
            className="h-7 shrink-0 gap-1.5 whitespace-nowrap rounded-md px-2.5 font-normal"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saveText}</span>
          </Button>
        )}
        {headerExtra}
      </div>
    </div>
  );

  const mobileBottomBar =
    mounted && typeof document !== 'undefined'
      ? mobileFooterSlot
        ? createPortal(mobileBarContent, mobileFooterSlot)
        : createPortal(
            <div className="tm-chrome-glass fixed inset-x-0 bottom-0 z-30 border-t border-[var(--tm-hairline-strong)] px-3.5 pt-2 pb-safe md:hidden">
              {mobileBarContent}
            </div>,
            document.body
          )
      : null;

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-[1600px] space-y-4 px-3.5 pb-4 sm:px-6 md:pb-8',
        className
      )}
    >
      {/* Sticky Top Header (actions move to bottom bar on mobile) */}
      <header className="sticky top-0 z-10 -mx-3.5 border-b border-[var(--tm-hairline)] bg-[var(--tm-canvas)]/90 px-3.5 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 md:z-20">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={onBack}
                  aria-label={backText}
                  className="hidden shrink-0 rounded-md border-0 bg-transparent text-slate-600 shadow-none hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white md:inline-flex"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{backText}</TooltipContent>
            </Tooltip>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-medium text-slate-900 sm:text-base dark:text-slate-100">
                  {title}
                </h1>
                {dirty && (
                  <span className="shrink-0 text-[11px] text-amber-600 dark:text-amber-400">
                    · {t('formUnsavedHint')}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="hidden shrink-0 items-center justify-end gap-1.5 md:flex">
            {onSave && (
              <Button
                type="button"
                size="sm"
                onClick={() => void onSave()}
                disabled={saving || saveDisabled}
                aria-label={saveText}
                className="h-7 shrink-0 gap-1.5 whitespace-nowrap rounded-md px-2.5 font-normal"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{saveText}</span>
              </Button>
            )}
            {headerExtra}
          </div>
        </div>
      </header>

      {/* Responsive 2-Column Content Grid */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className={cn('space-y-4', sidebar ? 'lg:col-span-8' : 'lg:col-span-12')}>
          {children}
        </div>
        {sidebar && (
          <aside className="space-y-4 lg:sticky lg:top-16 lg:col-span-4">{sidebar}</aside>
        )}
      </div>

      {mobileBottomBar}
    </div>
  );
}

export interface FormSectionProps {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function FormSection({
  title,
  description,
  icon,
  action,
  children,
  className,
  bodyClassName,
}: FormSectionProps) {
  return (
    <BentoCard
      span={12}
      title={title}
      subtitle={description}
      icon={icon}
      action={action}
      className={className}
      bodyClassName={cn('space-y-4', bodyClassName)}
    >
      {children}
    </BentoCard>
  );
}

export interface FormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  labelRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function FormField({
  label,
  required = false,
  hint,
  error,
  labelRight,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
          {label}
          {required && <span className="ml-0.5 text-rose-500">*</span>}
        </span>
        {labelRight}
      </div>
      {children}
      {error ? (
        <p className="text-[11px] text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}
