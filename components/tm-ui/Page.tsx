'use client';

import React, { useEffect } from 'react';
import { ChevronDown, LayoutGrid, List, MoreHorizontal, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu } from './DropdownMenu';
import { useI18n } from './I18nProvider';
import { useMobileBar } from './MobileBarContext';
import type { PageAction, ViewMode } from './types';

interface ViewModeToggleProps {
  value: ViewMode;
  onChange: (mode: ViewMode) => void;
}

export function ViewModeToggle({ value, onChange }: ViewModeToggleProps) {
  const { t } = useI18n();

  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
      role="group"
      aria-label={t('viewList')}
    >
      <button
        type="button"
        onClick={() => onChange('list')}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
          value === 'list'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        )}
      >
        <List className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{t('viewList')}</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('grid')}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0',
          value === 'grid'
            ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        )}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{t('viewGrid')}</span>
      </button>
    </div>
  );
}

interface HeaderActionsProps {
  actions: PageAction[];
}

export function HeaderActions({ actions }: HeaderActionsProps) {
  const { t } = useI18n();
  const primaryActions = actions.filter((a) => a.primary);
  const secondaryActions = actions.filter((a) => !a.primary);

  return (
    <div className="flex items-center gap-2">
      {secondaryActions.length === 1 &&
        secondaryActions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              disabled={act.disabled}
              onClick={act.onSelect}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/80 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              {Icon && <Icon className="h-3.5 w-3.5" />}
              <span>{act.label}</span>
            </button>
          );
        })}

      {secondaryActions.length > 1 && (
        <DropdownMenu
          actions={secondaryActions}
          sheetTitle={t('moreActions')}
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/80 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
              <span>{t('moreActions')}</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      )}

      {primaryActions.map((act) => {
        const Icon = act.icon;
        return (
          <button
            key={act.id}
            type="button"
            disabled={act.disabled}
            onClick={act.onSelect}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3.5 text-xs font-medium transition-colors disabled:opacity-45 whitespace-nowrap shrink-0',
              act.tone === 'danger'
                ? 'bg-red-600 text-white hover:bg-red-700'
                : act.tone === 'neutral'
                  ? 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-white/12 dark:bg-white/8 dark:text-slate-100 dark:hover:bg-white/14'
                  : 'bg-indigo-600 text-white hover:bg-indigo-500'
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            <span>{act.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface PageProps {
  title: string;
  subtitle?: string;
  actions?: PageAction[];
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  toolbarRight?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  children: React.ReactNode;
}

export function Page({
  title,
  subtitle,
  actions = [],
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  viewMode,
  onViewModeChange,
  toolbarRight,
  footerLeft,
  footerRight,
  children,
}: PageProps) {
  const { setActions } = useMobileBar();
  const { t } = useI18n();

  useEffect(() => {
    setActions(actions);
    return () => setActions([]);
  }, [actions, setActions]);

  const hasToolbar =
    onSearchChange !== undefined ||
    Boolean(filters) ||
    onViewModeChange !== undefined ||
    Boolean(toolbarRight);

  const hasFooter = Boolean(footerLeft || footerRight);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-xl">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-[13px]">
              {subtitle}
            </p>
          )}
        </div>

        {actions.length > 0 && (
          <div className="hidden lg:flex lg:items-center">
            <HeaderActions actions={actions} />
          </div>
        )}
      </div>

      {hasToolbar && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-y border-slate-200/70 bg-white/40 px-4 py-2.5 dark:border-white/[0.06] dark:bg-white/[0.015] sm:px-6">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {onSearchChange !== undefined && (
              <div className="relative min-w-0 flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder ?? t('searchPlaceholder')}
                  className="h-9 w-full rounded-lg border border-slate-200/90 bg-white/85 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder:text-slate-500 sm:h-8"
                />
              </div>
            )}
            {filters}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {toolbarRight}
            {viewMode && onViewModeChange && (
              <ViewModeToggle value={viewMode} onChange={onViewModeChange} />
            )}
          </div>
        </div>
      )}

      <div className="min-h-0 flex-1 px-4 py-4 pb-20 sm:px-6 lg:pb-6">{children}</div>

      {hasFooter && (
        <div className="hidden shrink-0 items-center justify-between border-t border-slate-200/70 px-6 py-2.5 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400 sm:flex">
          <div>{footerLeft}</div>
          <div>{footerRight}</div>
        </div>
      )}
    </div>
  );
}
