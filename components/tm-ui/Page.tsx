'use client';

import React, { useEffect } from 'react';
import { Loader2, MoreHorizontal, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { DropdownMenu } from './DropdownMenu';
import { FilterPopover } from './FilterPopover';
import { useI18n } from './I18nProvider';
import { ListFooter } from './ListFooter';
import { useMobileBar } from './MobileBarContext';
import { ViewModeToggle } from './ViewModeToggle';
import type { PageAction, ViewMode } from './types';

export { ViewModeToggle };

export interface PageActiveFilter {
  id: string;
  label: string;
  onRemove: () => void;
}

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
          <Button
            key={act.id}
            size="md"
            variant={
              act.tone === 'danger'
                ? 'destructive'
                : act.tone === 'neutral'
                  ? 'outline'
                  : 'default'
            }
            disabled={act.disabled || act.loading}
            onClick={act.onSelect}
            title={act.label}
            className="shrink-0"
          >
            {act.loading ? <Loader2 className="animate-spin" /> : Icon && <Icon />}
            <span>{act.label}</span>
          </Button>
        );
      })}

      {secondaryActions.length === 1 &&
        secondaryActions.map((act) => {
          const Icon = act.icon ?? MoreHorizontal;
          return (
            <Button
              key={act.id}
              variant="outline"
              size="icon"
              disabled={act.disabled}
              onClick={act.onSelect}
              title={act.label}
              aria-label={act.label}
              className="shrink-0"
            >
              <Icon />
            </Button>
          );
        })}

      {secondaryActions.length > 1 && (
        <DropdownMenu
          actions={secondaryActions}
          align="right"
          sheetTitle={t('moreActions')}
          trigger={({ toggle }) => (
            <Button
              variant="outline"
              size="icon"
              onClick={toggle}
              title={t('moreActions')}
              aria-label={t('moreActions')}
              className="shrink-0"
            >
              <MoreHorizontal />
            </Button>
          )}
        />
      )}
    </div>
  );
}

interface PageProps {
  title: string;
  subtitle?: string;
  /** Render the inline page title/actions row. Defaults to false because AdminWorkspace renders them in the unified Top Bar. */
  showHeader?: boolean;
  actions?: PageAction[];
  search?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filters?: React.ReactNode;
  filterCount?: number;
  filterPopover?: boolean;
  activeFilterCount?: number;
  activeFilters?: PageActiveFilter[];
  onResetFilters?: () => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  allowKanban?: boolean;
  toolbarRight?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  totalCount?: number;
  loading?: boolean;
  /** Fill the available viewport height and let children scroll internally. */
  fill?: boolean;
  children: React.ReactNode;
}

export function Page({
  title,
  subtitle,
  showHeader = false,
  actions = [],
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  filterCount,
  filterPopover,
  activeFilterCount = 0,
  activeFilters = [],
  onResetFilters,
  viewMode,
  onViewModeChange,
  allowKanban = false,
  toolbarRight,
  footerLeft,
  footerRight,
  totalCount,
  loading = false,
  fill = false,
  children,
}: PageProps) {
  const { setActions, setPageMeta } = useMobileBar();
  const { t } = useI18n();

  const effectiveActiveCount = activeFilterCount || activeFilters.length;
  const usePopover = filterPopover ?? (filterCount !== undefined && filterCount > 1);

  useEffect(() => {
    setActions(actions);
  }, [actions, setActions]);

  useEffect(() => {
    setPageMeta({ title, subtitle });
  }, [title, subtitle, setPageMeta]);

  useEffect(() => {
    return () => {
      setActions([]);
      setPageMeta(null);
    };
  }, [setActions, setPageMeta]);

  const hasToolbar =
    onSearchChange !== undefined ||
    Boolean(filters) ||
    onViewModeChange !== undefined ||
    Boolean(toolbarRight) ||
    activeFilters.length > 0;

  const hasFooter = Boolean(footerLeft || footerRight || totalCount !== undefined || loading);

  return (
    <div
      className={cn(
        'flex min-w-0 flex-col',
        fill ? 'h-full min-h-0' : 'min-h-full shrink-0'
      )}
    >
      {showHeader && (
        <div className="flex shrink-0 flex-col gap-3 px-3.5 pt-3.5 pb-2.5 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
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
            <div className="hidden shrink-0 md:flex md:items-center">
              <HeaderActions actions={actions} />
            </div>
          )}
        </div>
      )}

      {hasToolbar && (
        <div className="flex shrink-0 flex-col gap-2 border-b border-[var(--tm-hairline)] bg-white/40 px-3.5 py-2 dark:bg-white/[0.015] sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              {onSearchChange !== undefined && (
                <div className="relative min-w-[140px] flex-1 sm:max-w-xs">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={search ?? ''}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder ?? t('searchPlaceholder')}
                    className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
                  />
                </div>
              )}
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {filters && (
                <FilterPopover
                  popover={usePopover}
                  label={t('filterPopoverBtn')}
                  activeCount={effectiveActiveCount}
                  onReset={onResetFilters}
                  resetLabel={t('resetBtnLabel')}
                >
                  {filters}
                </FilterPopover>
              )}
              {toolbarRight}
              {viewMode && onViewModeChange && (
                <ViewModeToggle
                  value={viewMode}
                  onChange={onViewModeChange}
                  allowKanban={allowKanban}
                  labels={{ list: t('viewList'), grid: t('viewGrid'), kanban: t('viewKanban') }}
                />
              )}
            </div>
          </div>

          {activeFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {activeFilters.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex h-6 items-center gap-1 rounded-md border border-indigo-500/25 bg-indigo-500/[0.07] px-2 text-[11px] font-normal text-indigo-700 transition-colors hover:bg-indigo-500/15 dark:border-indigo-400/25 dark:bg-indigo-500/[0.12] dark:text-indigo-200 dark:hover:bg-indigo-500/20"
                >
                  <span className="max-w-[200px] truncate">{chip.label}</span>
                  <X className="h-3 w-3 shrink-0 opacity-70" />
                </button>
              ))}
              {onResetFilters && activeFilters.length > 1 && (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="px-1.5 text-[11px] text-slate-500 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                  {t('resetBtnLabel')}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div
        className={cn(
          'mx-auto w-full min-w-0 max-w-[var(--tm-page-max-w,1800px)] px-3.5 py-3 pb-20 sm:px-6 md:pb-5',
          fill ? 'flex min-h-0 grow flex-col overflow-hidden md:pb-3' : 'grow shrink-0'
        )}
      >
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
            loading: t('loading'),
          }}
          className={
            footerRight
              ? 'flex shrink-0 px-3.5 py-2 pb-20 sm:px-6 md:pb-2'
              : 'hidden shrink-0 px-4 py-2 sm:px-6 md:flex'
          }
        />
      )}
    </div>
  );
}
