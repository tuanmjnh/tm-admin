'use client';

import React, { useEffect, useRef, useState } from 'react';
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

export interface PageSearchSuggestion {
  id: string;
  label: string;
  sublabel?: string;
  value: string;
  meta?: string;
}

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
  /** Invoked on Enter (when no suggestion is highlighted), clear, or tapping the search footer row. */
  onSearchSubmit?: (val: string) => void;
  /** Currently committed API query string used to highlight active search state. */
  searchActiveQuery?: string;
  searchPlaceholder?: string;
  searchSuggestions?: PageSearchSuggestion[];
  searchLoading?: boolean;
  onSelectSearchSuggestion?: (item: PageSearchSuggestion) => void;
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
  onSearchSubmit,
  searchActiveQuery,
  searchPlaceholder,
  searchSuggestions,
  searchLoading = false,
  onSelectSearchSuggestion,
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
  const [acOpen, setAcOpen] = useState(false);
  const [acIndex, setAcIndex] = useState(-1);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAcIndex(-1);
  }, [searchSuggestions]);

  useEffect(() => {
    if (!acOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setAcOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [acOpen]);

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
              {onSearchChange !== undefined && (() => {
                const rawSearch = search ?? '';
                const trimmedSearch = rawSearch.trim();
                const hasClear = rawSearch.length > 0;
                const hasSpinner = searchLoading && trimmedSearch.length > 0;
                const isCommittedActive =
                  Boolean(onSearchSubmit) &&
                  Boolean(searchActiveQuery && searchActiveQuery.trim().length > 0) &&
                  trimmedSearch === (searchActiveQuery ?? '').trim();
                const suggestionsList = searchSuggestions ?? [];
                const showDropdown =
                  acOpen &&
                  trimmedSearch.length > 0 &&
                  (suggestionsList.length > 0 || hasSpinner || Boolean(onSearchSubmit));

                const handlePickSuggestion = (item: PageSearchSuggestion) => {
                  if (onSelectSearchSuggestion) {
                    onSelectSearchSuggestion(item);
                  } else {
                    onSearchChange(item.value);
                    onSearchSubmit?.(item.value);
                  }
                  setAcOpen(false);
                  setAcIndex(-1);
                };

                const handleSubmitRaw = () => {
                  onSearchSubmit?.(trimmedSearch);
                  setAcOpen(false);
                  setAcIndex(-1);
                };

                return (
                  <div ref={searchWrapRef} className="relative min-w-[140px] flex-1 sm:max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      role="searchbox"
                      inputMode="search"
                      enterKeyHint="search"
                      value={rawSearch}
                      autoComplete="off"
                      onFocus={() => {
                        if (trimmedSearch.length > 0) {
                          setAcOpen(true);
                        }
                      }}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        onSearchChange(nextVal);
                        setAcOpen(nextVal.trim().length > 0);
                        setAcIndex(-1);
                        if (nextVal === '' && onSearchSubmit && searchActiveQuery) {
                          onSearchSubmit('');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          if (!suggestionsList.length) return;
                          e.preventDefault();
                          setAcOpen(true);
                          setAcIndex((prev) => (prev + 1) % suggestionsList.length);
                        } else if (e.key === 'ArrowUp') {
                          if (!suggestionsList.length) return;
                          e.preventDefault();
                          setAcOpen(true);
                          setAcIndex((prev) => (prev <= 0 ? suggestionsList.length - 1 : prev - 1));
                        } else if (e.key === 'Enter') {
                          if (acOpen && acIndex >= 0 && suggestionsList[acIndex]) {
                            e.preventDefault();
                            handlePickSuggestion(suggestionsList[acIndex]);
                          } else if (onSearchSubmit) {
                            e.preventDefault();
                            handleSubmitRaw();
                          }
                        } else if (e.key === 'Escape') {
                          setAcOpen(false);
                          setAcIndex(-1);
                        }
                      }}
                      placeholder={searchPlaceholder ?? t('searchPlaceholder')}
                      className={cn(
                        'h-8 w-full rounded-md border bg-[var(--tm-surface-solid)] pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500',
                        isCommittedActive
                          ? 'border-indigo-500/60 dark:border-indigo-400/50'
                          : 'border-[var(--tm-hairline-strong)]',
                        hasSpinner && hasClear ? 'pr-12' : hasSpinner || hasClear ? 'pr-7' : 'pr-3'
                      )}
                    />
                    <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
                      {hasSpinner && (
                        <Loader2 className="pointer-events-none h-3.5 w-3.5 animate-spin text-indigo-500" />
                      )}
                      {hasClear && (
                        <button
                          type="button"
                          aria-label={t('searchClearLabel')}
                          title={t('searchClearLabel')}
                          onClick={() => {
                            onSearchChange('');
                            onSearchSubmit?.('');
                            setAcOpen(false);
                            setAcIndex(-1);
                          }}
                          className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    {showDropdown && (
                      <div
                        role="listbox"
                        aria-label={t('searchSuggestionsLabel')}
                        className="absolute top-full left-0 z-50 mt-1 max-h-72 w-full min-w-[260px] overflow-y-auto rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-1 shadow-lg"
                      >
                        {suggestionsList.length > 0 && (
                          <>
                            <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                              {t('searchSuggestionsLabel')}
                            </div>
                            {suggestionsList.map((item, idx) => (
                              <button
                                key={item.id}
                                type="button"
                                role="option"
                                aria-selected={idx === acIndex}
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  handlePickSuggestion(item);
                                }}
                                onMouseEnter={() => setAcIndex(idx)}
                                className={cn(
                                  'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors',
                                  idx === acIndex
                                    ? 'bg-indigo-500/10 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06]'
                                )}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate font-medium">{item.label}</div>
                                  {item.sublabel && (
                                    <div className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                                      {item.sublabel}
                                    </div>
                                  )}
                                </div>
                                {item.meta && (
                                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                                    {item.meta}
                                  </span>
                                )}
                              </button>
                            ))}
                          </>
                        )}
                        {hasSpinner && suggestionsList.length === 0 && (
                          <div className="flex items-center gap-2 px-2 py-2 text-xs text-slate-500 dark:text-slate-400">
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                            <span>{t('loading')}</span>
                          </div>
                        )}
                        {!hasSpinner && suggestionsList.length === 0 && onSearchSubmit && (
                          <div className="px-2 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {t('searchNoSuggestions')}
                          </div>
                        )}
                        {onSearchSubmit && (
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSubmitRaw();
                            }}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs text-indigo-600 transition-colors hover:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-500/15',
                              suggestionsList.length > 0 && 'mt-1 border-t border-[var(--tm-hairline)] pt-2'
                            )}
                          >
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <Search className="h-3 w-3 shrink-0" />
                              <span className="truncate">
                                {t('searchPressEnterAction').replace('{q}', trimmedSearch)}
                              </span>
                            </span>
                            <kbd className="shrink-0 rounded border border-[var(--tm-hairline-strong)] bg-slate-50 px-1 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-white/[0.04] dark:text-slate-400">
                              Enter
                            </kbd>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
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
