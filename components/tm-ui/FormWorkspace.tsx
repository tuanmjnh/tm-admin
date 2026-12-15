'use client';

import React, { useEffect } from 'react';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BentoCard } from './BentoGrid';
import { useI18n } from './I18nProvider';
import { Button } from '@/components/ui/button';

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
  onCancel,
  saveLabel,
  cancelLabel,
  saving = false,
  saveDisabled = false,
  dirty = false,
  headerExtra,
  children,
  sidebar,
  className,
}: FormWorkspaceProps) {
  const { t } = useI18n();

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

  return (
    <div className={cn('mx-auto w-full max-w-[1600px] space-y-4 pb-8', className)}>
      {/* Sticky Top Action Bar */}
      <header className="sticky top-0 z-20 -mx-1 border-b border-[var(--tm-hairline)] bg-[var(--tm-canvas)]/90 px-1 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onBack}
              className="h-8 shrink-0 gap-1.5 rounded-md font-normal"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('formBackBtn')}</span>
            </Button>
            <div className="min-w-0">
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

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {headerExtra}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCancel ?? onBack}
              disabled={saving}
              className="h-8 whitespace-nowrap rounded-md font-normal"
            >
              {cancelLabel ?? t('cancel')}
            </Button>
            {onSave && (
              <Button
                type="button"
                size="sm"
                onClick={() => void onSave()}
                disabled={saving || saveDisabled}
                className="h-8 gap-1.5 whitespace-nowrap rounded-md font-normal"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{saving ? t('formSavingBtn') : (saveLabel ?? t('save'))}</span>
              </Button>
            )}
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
