'use client';

import React, { useEffect } from 'react';
import { MoreHorizontal, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu } from './DropdownMenu';
import { FilterPopover } from './FilterPopover';
import { useI18n } from './I18nProvider';
import { ListFooter } from './ListFooter';
import { useMobileBar } from './MobileBarContext';
import { ViewModeToggle } from './ViewModeToggle';
import type { PageAction, ViewMode } from './types';

export { ViewModeToggle };

interface HeaderActionsProps {
  actions: PageAction[];
}

export function HeaderActions({ actions }: HeaderActionsProps) {
  const { t } = useI18n();
  const primaryActions = actions.filter((a) => a.primary);
  const secondaryActions = actions.filter((a) => !a.primary);

  return (
    <div className="flex items-center gap-1.5">
      {primaryActions.map((act) => {
        const Icon = act.icon;
        return (
          <button
            key={act.id}
            type="button"
            disabled={act.disabled}
            onClick={act.onSelect}
            title={act.label}
            className={cn(
              'shrink-0',
              act.tone === 'danger'
                ? 'btn-glass-danger'
                : act.tone === 'neutral'
                  ? 'btn-glass'
                  : 'btn-glass-primary'
            )}
          >
            {Icon && <Icon className="h-3.5 w-3.5" />}
            <span>{act.label}</span>
          </button>
        );
      })}

      {secondaryActions.length === 1 &&
        secondaryActions.map((act) => {
          const Icon = act.icon ?? MoreHorizontal;
          return (
            <button
              key={act.id}
              type="button"
              disabled={act.disabled}
              onClick={act.onSelect}
              title={act.label}
              aria-label={act.label}
              className="btn-glass !h-8 !w-8 !p-0 shrink-0"
            >
              <Icon className="h-3.5 w-3.5" />
            </button>
          );
        })}

      {secondaryActions.length > 1 && (
        <DropdownMenu
          actions={secondaryActions}
          align="right"
          sheetTitle={t('moreActions')}
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              title={t('moreActions')}
              aria-label={t('moreActions')}
              className="btn-glass !h-8 !w-8 !p-0 shrink-0"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          )}
        />
      )}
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
  filterCount?: number;
  filterPopover?: boolean;
  activeFilterCount?: number;
  onResetFilters?: () => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  toolbarRight?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  totalCount?: number;
  loading?: boolean;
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
  filterCount,
  filterPopover,
  activeFilterCount = 0,
  onResetFilters,
  viewMode,
  onViewModeChange,
  toolbarRight,
  footerLeft,
  footerRight,
  totalCount,
  loading = false,
  children,
}: PageProps) {
  const { setActions } = useMobileBar();
  const { t, locale } = useI18n();

  const usePopover = filterPopover ?? (filterCount !== undefined && filterCount > 1);

  useEffect(() => {
    setActions(actions);
  }, [actions, setActions]);

  useEffect(() => {
    return () => setActions([]);
  }, [setActions]);

  const hasToolbar =
    onSearchChange !== undefined ||
    Boolean(filters) ||
    onViewModeChange !== undefined ||
    Boolean(toolbarRight);

  const hasFooter = Boolean(footerLeft || footerRight || totalCount !== undefined || loading);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-3 px-4 pt-4 pb-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-sm font-medium tracking-tight text-slate-900 dark:text-slate-50 sm:text-base">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--tm-hairline)] bg-white/40 px-4 py-2.5 dark:bg-white/[0.015] sm:px-6">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {onSearchChange !== undefined && (
              <div className="relative min-w-[140px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search ?? ''}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder ?? t('searchPlaceholder')}
                  className="h-9 w-full rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 sm:h-8"
                />
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {filters && (
              <FilterPopover
                popover={usePopover}
                label={locale === 'vi' ? 'Bộ lọc' : 'Filters'}
                activeCount={activeFilterCount}
                onReset={onResetFilters}
                resetLabel={locale === 'vi' ? 'Đặt lại' : 'Reset'}
              >
                {filters}
              </FilterPopover>
            )}
            {toolbarRight}
            {viewMode && onViewModeChange && (
              <ViewModeToggle
                value={viewMode}
                onChange={onViewModeChange}
                labels={{ list: t('viewList'), grid: t('viewGrid') }}
              />
            )}
          </div>
        </div>
      )}

      <div className="mx-auto min-h-0 w-full max-w-[1600px] flex-1 px-4 py-4 pb-20 sm:px-6 lg:pb-6">
        {children}
      </div>

      {hasFooter && (
        <ListFooter
          count={totalCount}
          loading={loading}
          left={footerLeft}
          right={footerRight}
          labels={{
            records: t('recordsCount'),
            loading: locale === 'vi' ? 'Đang tải...' : 'Loading...',
          }}
          className="hidden shrink-0 px-6 py-2.5 sm:flex"
        />
      )}
    </div>
  );
}
