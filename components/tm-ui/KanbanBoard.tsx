'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, GripVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DropdownMenu } from './DropdownMenu';
import { useI18n } from './I18nProvider';
import type { PageAction } from './types';

export type KanbanColumnTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface KanbanColumnDef<T, S extends string = string> {
  id: S;
  title: string;
  tone?: KanbanColumnTone;
  renderSummary?: (items: T[]) => React.ReactNode;
}

interface KanbanBoardProps<T extends { id: string }, S extends string = string> {
  items: T[];
  columns: KanbanColumnDef<T, S>[];
  getColumnId: (item: T) => S;
  onMoveItem?: (item: T, nextColumn: S) => void | Promise<void>;
  canMoveTo?: (item: T, targetColumn: S) => boolean;
  onCardClick?: (item: T) => void;
  renderCard: (item: T) => React.ReactNode;
  movingId?: string | null;
  loading?: boolean;
  className?: string;
}

const TONE_DOT_CLASS: Record<KanbanColumnTone, string> = {
  neutral: 'bg-slate-400',
  info: 'bg-indigo-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
};

export function KanbanBoard<T extends { id: string }, S extends string = string>({
  items,
  columns,
  getColumnId,
  onMoveItem,
  canMoveTo,
  onCardClick,
  renderCard,
  movingId = null,
  loading = false,
  className,
}: KanbanBoardProps<T, S>) {
  const { t } = useI18n();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<S | null>(null);

  const grouped = useMemo(() => {
    const map = new Map<S, T[]>();
    for (const col of columns) {
      map.set(col.id, []);
    }
    for (const item of items) {
      const colId = getColumnId(item);
      const bucket = map.get(colId);
      if (bucket) {
        bucket.push(item);
      }
    }
    return map;
  }, [columns, getColumnId, items]);

  const itemById = useMemo(() => {
    const map = new Map<string, T>();
    for (const item of items) {
      map.set(item.id, item);
    }
    return map;
  }, [items]);

  const colGridClass =
    columns.length <= 3
      ? 'lg:grid-cols-3'
      : columns.length === 4
        ? 'lg:grid-cols-4'
        : 'lg:grid-cols-5';

  return (
    <div
      className={cn(
        'grid grid-flow-col auto-cols-[minmax(265px,82vw)] gap-3 overflow-x-auto pb-2 sm:auto-cols-[290px] lg:grid-flow-row lg:auto-cols-auto lg:overflow-x-visible',
        colGridClass,
        loading && 'opacity-70 transition-opacity',
        className
      )}
    >
      {columns.map((col) => {
        const colItems = grouped.get(col.id) ?? [];
        const isOver = dragOverCol === col.id;
        return (
          <section
            key={col.id}
            aria-label={col.title}
            onDragOver={(e) => {
              if (!onMoveItem || !draggingId) return;
              const draggedItem = itemById.get(draggingId);
              if (!draggedItem) return;
              if (getColumnId(draggedItem) === col.id) return;
              if (canMoveTo && !canMoveTo(draggedItem, col.id)) return;
              e.preventDefault();
              setDragOverCol(col.id);
            }}
            onDragLeave={() => {
              if (dragOverCol === col.id) setDragOverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const idFromTransfer = e.dataTransfer.getData('text/plain') || draggingId;
              setDragOverCol(null);
              setDraggingId(null);
              if (!onMoveItem || !idFromTransfer) return;
              const item = itemById.get(idFromTransfer);
              if (!item || getColumnId(item) === col.id) return;
              if (canMoveTo && !canMoveTo(item, col.id)) return;
              void onMoveItem(item, col.id);
            }}
            className={cn(
              'flex min-h-[260px] flex-col rounded-xl border p-2.5 transition-colors',
              isOver
                ? 'border-indigo-500 bg-indigo-500/[0.06] dark:border-indigo-400/70'
                : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]'
            )}
          >
            <header className="mb-2.5 flex items-center justify-between gap-2 px-1 py-0.5">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    'h-2 w-2 shrink-0 rounded-full',
                    TONE_DOT_CLASS[col.tone ?? 'neutral']
                  )}
                />
                <h3 className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {col.title}
                </h3>
              </div>
              <span className="shrink-0 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                {colItems.length}
              </span>
            </header>

            {col.renderSummary && (
              <div className="mb-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
                {col.renderSummary(colItems)}
              </div>
            )}

            <div className="flex flex-1 flex-col gap-2">
              {colItems.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--tm-hairline)] px-3 py-8 text-center text-[11px] text-slate-400 dark:text-slate-500">
                  {t('kanbanEmptyColumn')}
                </div>
              ) : (
                colItems.map((item) => {
                  const moveActions: PageAction[] = onMoveItem
                    ? columns
                        .filter(
                          (target) =>
                            target.id !== col.id &&
                            (!canMoveTo || canMoveTo(item, target.id))
                        )
                        .map((target) => ({
                          id: `move-${target.id}`,
                          label: `${t('kanbanMoveTo')}: ${target.title}`,
                          icon: ArrowRightLeft,
                          onSelect: () => void onMoveItem(item, target.id),
                        }))
                    : [];

                  return (
                    <article
                      key={item.id}
                      draggable={Boolean(onMoveItem) && movingId !== item.id}
                      onDragStart={(e) => {
                        setDraggingId(item.id);
                        e.dataTransfer.setData('text/plain', item.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverCol(null);
                      }}
                      className={cn(
                        'group rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-3 shadow-2xs transition-all hover:border-indigo-500/40',
                        draggingId === item.id && 'opacity-50',
                        movingId === item.id && 'pointer-events-none opacity-60'
                      )}
                    >
                      <div className="flex items-start gap-1.5">
                        {onMoveItem && (
                          <span
                            className="mt-0.5 hidden shrink-0 cursor-grab text-slate-400 opacity-60 group-hover:opacity-100 sm:inline-flex"
                            aria-hidden="true"
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div
                          role={onCardClick ? 'button' : undefined}
                          tabIndex={onCardClick ? 0 : undefined}
                          onClick={onCardClick ? () => onCardClick(item) : undefined}
                          onKeyDown={
                            onCardClick
                              ? (e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    onCardClick(item);
                                  }
                                }
                              : undefined
                          }
                          className={cn('min-w-0 flex-1', onCardClick && 'cursor-pointer')}
                        >
                          {renderCard(item)}
                        </div>
                        {moveActions.length > 0 && (
                          <DropdownMenu
                            actions={moveActions}
                            align="right"
                            sheetTitle={t('kanbanMoveTo')}
                            widthClass="w-48"
                            trigger={({ toggle }) => (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggle();
                                }}
                                aria-label={t('kanbanMoveTo')}
                                title={t('kanbanMoveTo')}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" />
                              </button>
                            )}
                          />
                        )}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
