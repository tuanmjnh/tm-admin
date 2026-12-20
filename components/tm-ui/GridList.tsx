'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from './AuthProvider';
import { EmptyState } from './EmptyState';
import { useI18n } from './I18nProvider';
import { BottomActionSheet } from './ResponsiveModal';
import { RowActions } from './RowActions';
import type { GridColumn, PageAction, ViewMode } from './types';
import { Button } from '@/components/ui/button';

const HARD_DELETE_ACTION_IDS = new Set(['delete', 'delete-remote']);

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
  /** `both` (default) keeps the per-record button; `context` relies on right-click / long-press only. */
  actionsMode?: 'both' | 'context';
  renderCard: (item: T, actionsMenu: React.ReactNode) => React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  /** Let the list own the scroll area (auto height fill + internal scrolling). */
  scrollable?: boolean;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
  /** Enable drag & drop reordering (drag handle, optimistic order, onReorder callback). */
  draggable?: boolean;
  onReorder?: (items: T[]) => void;
  /** Override the card-view grid classes (density control per screen). */
  gridClassName?: string;
  /** Optional expandable inline sub-row panel (e.g. product variants preview). */
  isRowExpandable?: (item: T) => boolean;
  renderExpandedRow?: (item: T) => React.ReactNode;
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
  actionsMode = 'both',
  renderCard,
  emptyTitle,
  emptyDescription,
  emptyAction,
  scrollable = false,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
  draggable = false,
  onReorder,
  gridClassName,
  isRowExpandable,
  renderExpandedRow,
}: GridListProps<T>) {
  const { t } = useI18n();
  const { isRoot } = useAuth();
  const [contextMenu, setContextMenu] = useState<{
    item: T;
    x: number;
    y: number;
  } | null>(null);
  const [mobileSheetItem, setMobileSheetItem] = useState<T | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreGuardRef = useRef(false);

  const itemsSignature = useMemo(() => items.map((item) => item.id).join('|'), [items]);

  // Optimistic order survives re-renders until the item set itself changes.
  useEffect(() => {
    setOrder(null);
  }, [itemsSignature]);

  const orderedItems = useMemo(() => {
    if (!order) return items;
    const byId = new Map(items.map((item) => [item.id, item]));
    const next: T[] = [];
    for (const id of order) {
      const item = byId.get(id);
      if (item) next.push(item);
    }
    for (const item of items) {
      if (!order.includes(item.id)) next.push(item);
    }
    return next;
  }, [items, order]);

  useEffect(() => {
    if (!scrollable || !onLoadMore || !hasMore || loading) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (loadMoreGuardRef.current || loadingMore) return;
        loadMoreGuardRef.current = true;
        onLoadMore();
      },
      { root: scrollRef.current, rootMargin: '320px 0px', threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [scrollable, hasMore, loading, loadingMore, onLoadMore, items.length, viewMode]);

  useEffect(() => {
    if (!loadingMore) loadMoreGuardRef.current = false;
  }, [loadingMore]);

  const getVisibleRowActions = (item: T): PageAction[] => {
    if (!rowActions) return [];
    const list = rowActions(item);
    return isRoot ? list : list.filter((act) => !HARD_DELETE_ACTION_IDS.has(act.id));
  };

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
    const acts = getVisibleRowActions(item);
    if (acts.length === 0) return;
    e.preventDefault();
    if (window.innerWidth < 768) {
      setMobileSheetItem(item);
    } else {
      setContextMenu({ item, x: e.clientX, y: e.clientY });
    }
  };

  const openContextAtElement = (item: T, element: HTMLElement) => {
    if (!rowActions) return;
    const acts = getVisibleRowActions(item);
    if (acts.length === 0) return;
    const rect = element.getBoundingClientRect();
    setContextMenu({
      item,
      x: Math.min(rect.right - 8, window.innerWidth - 210),
      y: Math.min(rect.top + 16, window.innerHeight - 240),
    });
  };

  const startLongPressFor = (item: T) => {
    if (!rowActions) return;
    const acts = getVisibleRowActions(item);
    if (acts.length === 0) return;
    clearLongPress();
    longPressRef.current = setTimeout(() => {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(10);
      }
      setMobileSheetItem(item);
    }, 520);
  };

  const allSelected = items.length > 0 && selectedIds.length === items.length;

  const toggleAll = () => {
    if (!onSelectionChange) return;
    onSelectionChange(allSelected ? [] : items.map((i) => i.id));
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleOne = (id: string) => {
    if (!onSelectionChange) return;
    if (selectedIds.includes(id)) {
      onSelectionChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectionChange([...selectedIds, id]);
    }
  };

  const startDrag = (item: T, e: React.DragEvent) => {
    draggingIdRef.current = item.id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', item.id);
  };

  const endDrag = () => {
    draggingIdRef.current = null;
    setDragOverId(null);
  };

  const dropOn = (targetId: string) => {
    const sourceId = draggingIdRef.current;
    draggingIdRef.current = null;
    setDragOverId(null);
    if (!sourceId || sourceId === targetId) return;
    const current = orderedItems.map((item) => item.id);
    const from = current.indexOf(sourceId);
    if (from < 0) return;
    current.splice(from, 1);
    const to = current.indexOf(targetId);
    if (to < 0) return;
    current.splice(to, 0, sourceId);
    const byId = new Map(items.map((item) => [item.id, item]));
    const nextItems = current
      .map((id) => byId.get(id))
      .filter((item): item is T => Boolean(item));
    setOrder(current);
    onReorder?.(nextItems);
  };

  const dragHandle = (item: T, extraClassName?: string) => (
    <span
      draggable
      onDragStart={(e) => {
        e.stopPropagation();
        startDrag(item, e);
      }}
      onDragEnd={endDrag}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.stopPropagation()}
      aria-label={t('gridDragToReorder')}
      title={t('gridDragToReorder')}
      className={cn(
        'inline-flex shrink-0 cursor-grab items-center justify-center rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-500/10 hover:text-slate-600 active:cursor-grabbing dark:text-slate-500 dark:hover:text-slate-300',
        extraClassName
      )}
    >
      <GripVertical className="h-3.5 w-3.5" />
    </span>
  );

  const showActionButton = Boolean(rowActions) && actionsMode === 'both';

  const allSelectedCheckbox = selectable ? (
    <input
      type="checkbox"
      checked={allSelected}
      onChange={toggleAll}
      aria-label={t('selectAll')}
      className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
    />
  ) : null;

  const rowCheckbox = (item: T) => (
    <input
      type="checkbox"
      checked={selectedIds.includes(item.id)}
      onChange={() => toggleOne(item.id)}
      onClick={(e) => e.stopPropagation()}
      aria-label={t('selectRow')}
      className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
    />
  );

  if (loading) {
    return (
      <div className="glass-panel surface-solid overflow-hidden">
        <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 px-4 py-3">
              <div className="h-9 w-11 animate-pulse rounded-md bg-slate-200 dark:bg-white/10" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="h-3 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
                <div className="h-2.5 w-1/5 animate-pulse rounded bg-slate-200/70 dark:bg-white/[0.07]" />
              </div>
              <div className="h-3 w-20 animate-pulse rounded bg-slate-200 dark:bg-white/10" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title={emptyTitle ?? t('emptyTitle')}
        description={emptyDescription ?? t('emptyDesc')}
        className="glass-panel py-14"
      >
        {emptyAction && <div className="mt-4">{emptyAction}</div>}
      </EmptyState>
    );
  }

  const renderRowMenu = (item: T) => {
    if (!rowActions || !showActionButton) return null;
    const list = getVisibleRowActions(item);
    return (
      <RowActions
        actions={list}
        label={t('rowActionsLabel')}
        sheetTitle={t('recordActions')}
      />
    );
  };

  const isCardView = viewMode === 'grid' || viewMode === 'kanban';

  const cellClass = (col: GridColumn<T>, index: number) =>
    cn(
      'min-w-0',
      index === 0 ? 'flex-1' : 'shrink-0',
      col.align === 'right' && 'text-right',
      col.widthClass
    );

  const handleRowKeyDown = (item: T, e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
      e.preventDefault();
      openContextAtElement(item, e.currentTarget);
      return;
    }
    if (!onRowClick) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowClick(item);
    }
  };

  return (
    <>
      <div
        ref={scrollRef}
        className={cn(scrollable && 'min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5')}
      >
        {!isCardView && (
          <div className="glass-panel surface-solid hidden lg:block">
            {/* Column header (table semantics without a table) */}
            <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-slate-200/80 bg-slate-50/90 px-3 py-2 text-[11px] font-medium text-slate-500 backdrop-blur-sm dark:border-white/[0.07] dark:bg-[#0d1017]/90 dark:text-slate-400">
              {draggable && <span className="w-5 shrink-0" aria-hidden />}
              {renderExpandedRow && <span className="w-5 shrink-0" aria-hidden />}
              {selectable && <span className="w-4 shrink-0">{allSelectedCheckbox}</span>}
              {columns.map((col, index) => (
                <div key={col.key} className={cellClass(col, index)}>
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
                </div>
              ))}
              {showActionButton && <span className="w-7 shrink-0" aria-hidden />}
            </div>

            <div className="flex flex-col">
              {orderedItems.map((item) => {
                const isChecked = selectedIds.includes(item.id);
                const isDropTarget =
                  dragOverId === item.id && draggingIdRef.current !== item.id;
                const canExpand = Boolean(
                  renderExpandedRow && (isRowExpandable ? isRowExpandable(item) : true)
                );
                const isExpanded = canExpand && expandedIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className="border-b border-slate-200/60 last:border-b-0 dark:border-white/[0.05]"
                  >
                    <div
                      role={onRowClick ? 'button' : undefined}
                      tabIndex={onRowClick ? 0 : undefined}
                      onClick={() => onRowClick?.(item)}
                      onKeyDown={(e) => handleRowKeyDown(item, e)}
                      onContextMenu={(e) => openContextFor(item, e)}
                      onDragOver={
                        draggable
                          ? (e) => {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverId !== item.id) setDragOverId(item.id);
                            }
                          : undefined
                      }
                      onDragLeave={
                        draggable
                          ? () => setDragOverId((curr) => (curr === item.id ? null : curr))
                          : undefined
                      }
                      onDrop={
                        draggable
                          ? (e) => {
                              e.preventDefault();
                              dropOn(item.id);
                            }
                          : undefined
                      }
                      className={cn(
                        'flex items-center gap-3 px-3 py-2 text-[13px] transition-colors',
                        onRowClick && 'cursor-pointer',
                        isChecked
                          ? 'bg-indigo-500/[0.06] dark:bg-indigo-500/[0.09]'
                          : isExpanded
                            ? 'bg-slate-50/80 dark:bg-white/[0.03]'
                            : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.025]',
                        isDropTarget && 'ring-1 ring-indigo-500/60 ring-inset bg-indigo-500/[0.04]'
                      )}
                    >
                      {draggable && dragHandle(item)}
                      {renderExpandedRow && (
                        <span className="flex w-5 shrink-0 items-center justify-center">
                          {canExpand ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpand(item.id);
                              }}
                              aria-expanded={isExpanded}
                              aria-label={t('expandRowToggle')}
                              title={t('expandRowToggle')}
                              className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-200"
                            >
                              <ChevronRight
                                className={cn(
                                  'h-3.5 w-3.5 transition-transform duration-150',
                                  isExpanded && 'rotate-90 text-indigo-600 dark:text-indigo-400'
                                )}
                              />
                            </button>
                          ) : null}
                        </span>
                      )}
                      {selectable && <span className="w-4 shrink-0">{rowCheckbox(item)}</span>}
                      {columns.map((col, index) => (
                        <div
                          key={col.key}
                          className={cn(
                            cellClass(col, index),
                            'truncate',
                            col.align === 'right' && 'font-mono tabular-nums'
                          )}
                        >
                          {col.render(item)}
                        </div>
                      ))}
                      {showActionButton && (
                        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                          {renderRowMenu(item)}
                        </div>
                      )}
                    </div>
                    {isExpanded && renderExpandedRow && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="border-t border-slate-200/60 bg-slate-50/55 px-4 py-2.5 dark:border-white/[0.05] dark:bg-white/[0.02]"
                      >
                        {renderExpandedRow(item)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div
          className={cn(
            'grid gap-3',
            isCardView
              ? gridClassName ?? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
              : 'grid-cols-1 sm:grid-cols-2 lg:hidden'
          )}
        >
          {orderedItems.map((item) => {
            const isDropTarget =
              dragOverId === item.id && draggingIdRef.current !== item.id;
            return (
              <div
                key={item.id}
                className={cn(
                  'group relative min-w-0 rounded-xl transition-shadow',
                  isDropTarget && 'ring-2 ring-indigo-500/60 ring-offset-1 ring-offset-transparent'
                )}
                onContextMenu={(e) => openContextFor(item, e)}
                onTouchStart={() => startLongPressFor(item)}
                onTouchEnd={clearLongPress}
                onTouchMove={clearLongPress}
                onDragOver={
                  draggable
                    ? (e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverId !== item.id) setDragOverId(item.id);
                      }
                    : undefined
                }
                onDragLeave={
                  draggable
                    ? () => setDragOverId((curr) => (curr === item.id ? null : curr))
                    : undefined
                }
                onDrop={
                  draggable
                    ? (e) => {
                        e.preventDefault();
                        dropOn(item.id);
                      }
                    : undefined
                }
              >
                {draggable && (
                  <div className="absolute top-1.5 left-1.5 z-20 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)]/90 backdrop-blur-sm">
                    {dragHandle(item)}
                  </div>
                )}
                {renderCard(item, renderRowMenu(item))}
              </div>
            );
          })}
        </div>

        {scrollable && (hasMore || loadingMore) && (
          <div
            ref={sentinelRef}
            aria-hidden={!loadingMore && !hasMore}
            className="flex h-12 items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400"
          >
            {loadingMore ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
                <span>{t('loading')}</span>
              </>
            ) : (
              hasMore &&
              onLoadMore && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onLoadMore}
                  className="h-7 rounded-md font-normal"
                >
                  {t('loadMore')}
                </Button>
              )
            )}
          </div>
        )}
      </div>

      {/* Desktop Right-Click / Keyboard Context Menu via Portal */}
      {contextMenu &&
        rowActions &&
        typeof document !== 'undefined' &&
        createPortal(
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
            {getVisibleRowActions(contextMenu.item).map((act) => {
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
          </div>,
          document.body
        )}

      {/* Mobile Long-Press / Touch Context Action Sheet */}
      {rowActions && (
        <BottomActionSheet
          open={Boolean(mobileSheetItem)}
          onClose={() => setMobileSheetItem(null)}
          title={t('recordActions')}
          actions={mobileSheetItem ? getVisibleRowActions(mobileSheetItem) : []}
        />
      )}
    </>
  );
}
