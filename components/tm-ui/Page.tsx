'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutGrid,
  List,
  MoreHorizontal,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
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
      className="inline-flex items-center rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)] p-0.5"
      role="group"
      aria-label={t('viewList')}
    >
      <button
        type="button"
        onClick={() => onChange('list')}
        title={t('viewList')}
        aria-label={t('viewList')}
        className={cn(
          'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors',
          value === 'list'
            ? 'bg-[var(--tm-surface-solid)] text-slate-900 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        )}
      >
        <List className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        onClick={() => onChange('grid')}
        title={t('viewGrid')}
        aria-label={t('viewGrid')}
        className={cn(
          'inline-flex h-7 w-7 items-center justify-center rounded-md transition-colors',
          value === 'grid'
            ? 'bg-[var(--tm-surface-solid)] text-slate-900 dark:text-white'
            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
        )}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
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
              'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer',
              act.tone === 'danger'
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : act.tone === 'neutral'
                  ? 'border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-800 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-100'
                  : 'bg-indigo-600 text-white hover:bg-indigo-500'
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-600 transition-colors hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 disabled:opacity-45 dark:text-slate-300 dark:hover:text-white shrink-0 cursor-pointer"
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-600 transition-colors hover:bg-[var(--tm-surface-subtle)] hover:text-slate-900 dark:text-slate-300 dark:hover:text-white shrink-0 cursor-pointer"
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
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  toolbarRight?: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  children: React.ReactNode;
}

function countFilterNodes(node: React.ReactNode): number {
  const arr = React.Children.toArray(node);
  if (arr.length === 1 && React.isValidElement<{ children?: React.ReactNode }>(arr[0])) {
    const child = arr[0];
    if (child.type === React.Fragment || child.type === 'div') {
      return React.Children.toArray(child.props.children).length;
    }
  }
  return arr.length;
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
  viewMode,
  onViewModeChange,
  toolbarRight,
  footerLeft,
  footerRight,
  children,
}: PageProps) {
  const { setActions } = useMobileBar();
  const { t, locale } = useI18n();
  const [filterOpen, setFilterOpen] = useState(false);
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [filterOpen]);

  const resolvedFilterCount = filterCount ?? (filters ? countFilterNodes(filters) : 0);
  const useMobileFilterPopover = Boolean(filters) && resolvedFilterCount >= 2;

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

            {filters && (
              <>
                {/* Desktop & <=2 mobile filters */}
                <div
                  className={cn(
                    useMobileFilterPopover
                      ? 'hidden md:flex md:flex-wrap md:items-center md:gap-2'
                      : 'flex flex-wrap items-center gap-2'
                  )}
                >
                  {filters}
                </div>

                {/* Mobile (>2 filters) icon popover */}
                {useMobileFilterPopover && (
                  <div ref={filterPopoverRef} className="relative md:hidden">
                    <button
                      type="button"
                      onClick={() => setFilterOpen((o) => !o)}
                      aria-label={locale === 'vi' ? 'Bộ lọc' : 'Filters'}
                      aria-expanded={filterOpen}
                      className={cn(
                        'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors',
                        filterOpen
                          ? 'border-indigo-500 bg-[var(--tm-accent-soft)] text-indigo-600 dark:text-indigo-300'
                          : 'border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                      )}
                    >
                      <SlidersHorizontal className="h-4 w-4" />
                    </button>

                    {filterOpen &&
                      typeof document !== 'undefined' &&
                      createPortal(
                        <div className="fixed inset-0 z-50 flex items-end justify-center md:hidden">
                          <div
                            onClick={() => setFilterOpen(false)}
                            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
                          />
                          <div className="glass-panel surface-solid relative z-10 w-full rounded-t-2xl border-t border-[var(--tm-hairline-strong)] p-4 pb-safe shadow-xl">
                            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/15" />
                            <div className="mb-3 flex items-center justify-between border-b border-[var(--tm-hairline)] pb-2.5">
                              <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {locale === 'vi' ? 'Bộ lọc nâng cao' : 'Filters'}
                              </span>
                              <button
                                type="button"
                                onClick={() => setFilterOpen(false)}
                                aria-label="Close"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-[var(--tm-surface-subtle)] hover:text-slate-700 dark:hover:text-slate-200"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="flex flex-col gap-2.5 pb-2 [&>*]:w-full [&_button]:w-full [&_select]:w-full">
                              {filters}
                            </div>
                          </div>
                        </div>,
                        document.body
                      )}
                  </div>
                )}
              </>
            )}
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
