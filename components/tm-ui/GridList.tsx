'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Inbox, MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu } from './DropdownMenu';
import { useI18n } from './I18nProvider';
import { BottomActionSheet } from './ResponsiveModal';
import type { GridColumn, PageAction, ViewMode } from './types';

interface GridListProps<T extends { id: string }> {
  items: T[];
  columns: GridColumn<T>[];
  viewMode?: ViewMode;
  loading?: boolean;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  onRowClick?: (item: T) => void;
  rowActions?: (item: T) => PageAction[];
  renderCard: (item: T, actionsMenu: React.ReactNode) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}

export function GridList<T extends { id: string }>({
  items,
  columns,
  viewMode = 'list',
  loading = false,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  sortKey,
  sortDir = 'asc',
  onSort,
  onRowClick,
  rowActions,
  renderCard,
  emptyTitle,
  emptyDescription,
  emptyAction,
}: GridListProps<T>) {
  const { t } = useI18n();
  const [contextMenu, setContextMenu] = useState<{
    item: T;
    x: number;
    y: number;
  } | null>(null);
  const [mobileSheetItem, setMobileSheetItem] = useState<T | null>(null);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  const clearLongPress = () => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  const openContextFor = (item: T, e: React.MouseEvent) => {
    if (!rowActions) return;
    const acts = rowActions(item);
    if (acts.length === 0) return;
    e.preventDefault();
    if (window.innerWidth < 768) {
      setMobileSheetItem(item);
    } else {
      setContextMenu({ item, x: e.clientX, y: e.clientY });
    }
  };

  const startLongPressFor = (item: T) => {
    if (!rowActions) return;
    const acts = rowActions(item);
    if (acts.length === 0) return;
    clearLongPress();
    longPressRef.current = setTimeout(() => {
      setMobileSheetItem(item);
    }, 520);
  };

  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleAll = () => {
    if (!onSelectionChange) return;
    onSelectionChange(allSelected ? [] : items.map((i) => i.id));
  };

  const toggleOne = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  if (loading) {
    return (
      <div className="glass-panel surface-solid overflow-hidden">
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex h-12 items-center gap-4 px-4">
              <div className="h-3.5 w-3.5 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
              <div className="h-3.5 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
              <div className="ml-auto h-3.5 w-24 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="glass-panel flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200/80 bg-slate-100/70 text-slate-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-400">
          <Inbox className="h-5 w-5" />
        </div>
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          {emptyTitle ?? t('emptyTitle')}
        </h3>
        <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
          {emptyDescription ?? t('emptyDesc')}
        </p>
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </div>
    );
  }

  const renderRowMenu = (item: T, mobileTouch = false) => {
    if (!rowActions) return null;
    const list = rowActions(item);
    return (
      <DropdownMenu
        actions={list}
        sheetTitle={t('recordActions')}
        trigger={({ toggle }) => (
          <button
            type="button"
            onClick={toggle}
            aria-label={t('rowActionsLabel')}
            className={cn(
              'inline-flex items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/8 dark:hover:text-slate-100',
              mobileTouch ? 'min-h-[40px] min-w-[40px]' : 'h-8 w-8'
            )}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
        )}
      />
    );
  };

  return (
    <>
      {viewMode === 'list' && (
        <div className="glass-panel surface-solid hidden overflow-visible lg:block">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-400">
                  {selectable && (
                    <th className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleAll}
                        aria-label={t('selectAll')}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                      />
                    </th>
                  )}
                  {columns.map((col) => (
                    <th
                      key={col.key}
                      className={cn(
                        'px-3.5 py-2.5 font-medium whitespace-nowrap',
                        col.align === 'right' && 'text-right',
                        col.widthClass
                      )}
                    >
                      {col.sortable && onSort ? (
                        <button
                          type="button"
                          onClick={() => onSort(col.key)}
                          className={cn(
                            'inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100',
                            col.align === 'right' && 'flex-row-reverse'
                          )}
                        >
                          <span>{col.label}</span>
                          {sortKey === col.key ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3 w-3 text-indigo-500" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-indigo-500" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-45" />
                          )}
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  ))}
                  {rowActions && <th className="w-12 px-3 py-2.5 text-right" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {items.map((item) => {
                  const isChecked = selectedIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() => onRowClick?.(item)}
                      onContextMenu={(e) => openContextFor(item, e)}
                      className={cn(
                        'h-11 transition-colors',
                        onRowClick && 'cursor-pointer',
                        isChecked
                          ? 'bg-indigo-500/[0.06] dark:bg-indigo-500/[0.09]'
                          : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.025]'
                      )}
                    >
                      {selectable && (
                        <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleOne(item.id)}
                            aria-label={t('selectRow')}
                            className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                          />
                        </td>
                      )}
                      {columns.map((col) => (
                        <td
                          key={col.key}
                          className={cn(
                            'px-3.5 py-2.5 align-middle',
                            col.align === 'right' && 'text-right font-mono tabular-nums',
                            col.widthClass
                          )}
                        >
                          {col.render(item)}
                        </td>
                      ))}
                      {rowActions && (
                        <td
                          className="px-3 py-2 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {renderRowMenu(item)}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div
        className={cn(
          'grid gap-3',
          viewMode === 'grid'
            ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2 lg:hidden'
        )}
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="min-w-0"
            onContextMenu={(e) => openContextFor(item, e)}
            onTouchStart={() => startLongPressFor(item)}
            onTouchEnd={clearLongPress}
            onTouchMove={clearLongPress}
          >
            {renderCard(item, renderRowMenu(item, true))}
          </div>
        ))}
      </div>

      {/* Desktop Right-Click Context Menu */}
      {contextMenu && rowActions && (
        <div
          style={{
            top: Math.min(
              contextMenu.y,
              typeof window !== 'undefined' ? window.innerHeight - 240 : contextMenu.y
            ),
            left: Math.min(
              contextMenu.x,
              typeof window !== 'undefined' ? window.innerWidth - 210 : contextMenu.x
            ),
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[120] min-w-[184px] rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-1 shadow-xl backdrop-blur-xl"
        >
          {rowActions(contextMenu.item).map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                disabled={act.disabled}
                onClick={() => {
                  act.onSelect();
                  setContextMenu(null);
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-normal transition-colors disabled:opacity-40',
                  act.tone === 'danger'
                    ? 'text-rose-600 hover:bg-rose-500/10 dark:text-rose-400'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10'
                )}
              >
                {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                <span className="truncate">{act.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Mobile Long-Press / Touch Context Action Sheet */}
      {rowActions && (
        <BottomActionSheet
          open={Boolean(mobileSheetItem)}
          onClose={() => setMobileSheetItem(null)}
          title={t('recordActions')}
          actions={mobileSheetItem ? rowActions(mobileSheetItem) : []}
        />
      )}
    </>
  );
}
