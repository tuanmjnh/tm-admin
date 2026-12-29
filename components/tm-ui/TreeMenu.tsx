'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  GripVertical,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { BottomActionSheet } from './ResponsiveModal';
import { RowActions } from './RowActions';
import type { PageAction } from './types';

export interface TreeFieldNames {
  id?: string;
  label?: string;
  children?: string;
}

export type TreeDropPosition = 'before' | 'inside' | 'after';

export interface TreeMenuProps<TNode extends Record<string, unknown>> {
  items: TNode[];
  onChange?: (
    nextItems: TNode[],
    meta: { dragId: string; targetId: string; position: TreeDropPosition }
  ) => void;
  fieldNames?: TreeFieldNames;
  selectedKeys?: Set<string> | string[];
  defaultExpandAll?: boolean;
  expandedIds?: string[];
  onExpandedIdsChange?: (ids: string[]) => void;
  draggable?: boolean;
  cardClickable?: boolean;
  hideCheckbox?: boolean;
  hideIcon?: boolean;
  actionOptions?: (node: TNode) => PageAction[];
  onNodeClick?: (node: TNode) => void;
  onNodeToggle?: (payload: { node: TNode; isOpen: boolean }) => void;
  onNodeSelect?: (payload: { node: TNode; isSelected: boolean }) => void;
  renderLabel?: (node: TNode) => React.ReactNode;
  emptyText?: string;
  className?: string;
}

function getFieldStr(node: Record<string, unknown>, key: string): string {
  const val = node[key];
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if (obj.$oid) return String(obj.$oid);
    const fallback = obj.vi ?? obj.en ?? obj._id ?? obj.id;
    if (typeof fallback === 'string' || typeof fallback === 'number') return String(fallback);
  }
  return '';
}

function containsDescendant<TNode extends Record<string, unknown>>(
  root: TNode,
  targetId: string,
  idKey: string,
  childrenKey: string
): boolean {
  const kids = root[childrenKey];
  if (!Array.isArray(kids)) return false;
  for (const child of kids as TNode[]) {
    if (getFieldStr(child, idKey) === targetId) return true;
    if (containsDescendant(child, targetId, idKey, childrenKey)) return true;
  }
  return false;
}

function removeNodeById<TNode extends Record<string, unknown>>(
  list: TNode[],
  id: string,
  idKey: string,
  childrenKey: string
): { removed: TNode | null; tree: TNode[] } {
  let removed: TNode | null = null;
  const next: TNode[] = [];
  for (const item of list) {
    if (getFieldStr(item, idKey) === id) {
      removed = item;
      continue;
    }
    const kids = item[childrenKey];
    if (Array.isArray(kids) && kids.length > 0 && !removed) {
      const res = removeNodeById(kids as TNode[], id, idKey, childrenKey);
      if (res.removed) {
        removed = res.removed;
        next.push({ ...item, [childrenKey]: res.tree });
        continue;
      }
    }
    next.push(item);
  }
  return { removed, tree: next };
}

function insertNodeAt<TNode extends Record<string, unknown>>(
  list: TNode[],
  targetId: string,
  nodeToInsert: TNode,
  position: TreeDropPosition,
  idKey: string,
  childrenKey: string
): { inserted: boolean; tree: TNode[] } {
  const next: TNode[] = [];
  let inserted = false;

  for (const item of list) {
    const itemId = getFieldStr(item, idKey);
    if (itemId === targetId) {
      inserted = true;
      if (position === 'before') {
        next.push(nodeToInsert, item);
      } else if (position === 'after') {
        next.push(item, nodeToInsert);
      } else {
        const existingKids = Array.isArray(item[childrenKey]) ? (item[childrenKey] as TNode[]) : [];
        next.push({ ...item, [childrenKey]: [...existingKids, nodeToInsert] });
      }
      continue;
    }

    const kids = item[childrenKey];
    if (Array.isArray(kids) && kids.length > 0 && !inserted) {
      const res = insertNodeAt(
        kids as TNode[],
        targetId,
        nodeToInsert,
        position,
        idKey,
        childrenKey
      );
      if (res.inserted) {
        inserted = true;
        next.push({ ...item, [childrenKey]: res.tree });
        continue;
      }
    }
    next.push(item);
  }

  return { inserted, tree: next };
}

function collectAllIds<TNode extends Record<string, unknown>>(
  list: TNode[],
  idKey: string,
  childrenKey: string
): string[] {
  const out: string[] = [];
  for (const item of list) {
    const id = getFieldStr(item, idKey);
    if (id) out.push(id);
    const kids = item[childrenKey];
    if (Array.isArray(kids) && kids.length > 0) {
      out.push(...collectAllIds(kids as TNode[], idKey, childrenKey));
    }
  }
  return out;
}

/**
 * Portable hierarchical tree menu with drag-and-drop sorting/nesting,
 * multi-select checkboxes, dropdown actions, and mobile context action sheet.
 * React conversion of HeTreeMenu.vue.
 */
export function TreeMenu<TNode extends Record<string, unknown>>({
  items,
  onChange,
  fieldNames,
  selectedKeys,
  defaultExpandAll = false,
  expandedIds,
  onExpandedIdsChange,
  draggable = true,
  cardClickable = false,
  hideCheckbox = false,
  hideIcon = false,
  actionOptions,
  onNodeClick,
  onNodeToggle,
  onNodeSelect,
  renderLabel,
  emptyText = 'Không có dữ liệu cây',
  className,
}: TreeMenuProps<TNode>) {
  const idKey = fieldNames?.id ?? 'id';
  const labelKey = fieldNames?.label ?? 'label';
  const childrenKey = fieldNames?.children ?? 'children';

  const [internalExpanded, setInternalExpanded] = useState<Set<string>>(() => {
    if (expandedIds) return new Set(expandedIds);
    if (defaultExpandAll) return new Set(collectAllIds(items, idKey, childrenKey));
    return new Set();
  });

  const activeExpandedSet = useMemo(
    () => (expandedIds ? new Set(expandedIds) : internalExpanded),
    [expandedIds, internalExpanded]
  );

  const selectedSet = useMemo(() => {
    if (!selectedKeys) return new Set<string>();
    return selectedKeys instanceof Set ? selectedKeys : new Set(selectedKeys);
  }, [selectedKeys]);

  // Drag & drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: TreeDropPosition;
  } | null>(null);

  // Desktop right-click context menu & Mobile long-press / sheet
  const [contextNode, setContextNode] = useState<{
    node: TNode;
    x: number;
    y: number;
  } | null>(null);
  const [mobileSheetNode, setMobileSheetNode] = useState<TNode | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!contextNode) return;
    const close = () => setContextNode(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextNode]);

  const toggleExpand = useCallback(
    (node: TNode, id: string) => {
      const next = new Set(activeExpandedSet);
      const isOpen = !next.has(id);
      if (isOpen) next.add(id);
      else next.delete(id);
      setInternalExpanded(next);
      onExpandedIdsChange?.(Array.from(next));
      onNodeToggle?.({ node, isOpen });
    },
    [activeExpandedSet, onExpandedIdsChange, onNodeToggle]
  );

  const handleDropOnNode = useCallback(
    (targetNode: TNode, position: TreeDropPosition) => {
      const targetId = getFieldStr(targetNode, idKey);
      if (!draggingId || !targetId || draggingId === targetId) {
        setDraggingId(null);
        setDropTarget(null);
        return;
      }

      const { removed, tree: withoutDragged } = removeNodeById(
        items,
        draggingId,
        idKey,
        childrenKey
      );
      if (!removed) {
        setDraggingId(null);
        setDropTarget(null);
        return;
      }

      if (containsDescendant(removed, targetId, idKey, childrenKey)) {
        setDraggingId(null);
        setDropTarget(null);
        return;
      }

      const { tree: nextTree } = insertNodeAt(
        withoutDragged,
        targetId,
        removed,
        position,
        idKey,
        childrenKey
      );

      if (position === 'inside' && !activeExpandedSet.has(targetId)) {
        const nextOpen = new Set(activeExpandedSet);
        nextOpen.add(targetId);
        setInternalExpanded(nextOpen);
        onExpandedIdsChange?.(Array.from(nextOpen));
      }

      onChange?.(nextTree, { dragId: draggingId, targetId, position });
      setDraggingId(null);
      setDropTarget(null);
    },
    [activeExpandedSet, childrenKey, draggingId, idKey, items, onChange, onExpandedIdsChange]
  );

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const renderNodes = (nodes: TNode[], depth = 0): React.ReactNode => {
    return nodes.map((node) => {
      const id = getFieldStr(node, idKey);
      const children = Array.isArray(node[childrenKey]) ? (node[childrenKey] as TNode[]) : [];
      const hasKids = children.length > 0 || node.hasChildren === true;
      const isOpen = activeExpandedSet.has(id);
      const isChecked = selectedSet.has(id);
      const actions = actionOptions ? actionOptions(node) : [];
      const isDropBefore = dropTarget?.id === id && dropTarget.position === 'before';
      const isDropInside = dropTarget?.id === id && dropTarget.position === 'inside';
      const isDropAfter = dropTarget?.id === id && dropTarget.position === 'after';

      return (
        <div key={id} className="select-none">
          <div
            draggable={draggable}
            onDragStart={(e) => {
              if (!draggable) return;
              e.stopPropagation();
              setDraggingId(id);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', id);
            }}
            onDragEnd={() => {
              setDraggingId(null);
              setDropTarget(null);
            }}
            onDragOver={(e) => {
              if (!draggable || !draggingId || draggingId === id) return;
              e.preventDefault();
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const offsetY = e.clientY - rect.top;
              const ratio = rect.height > 0 ? offsetY / rect.height : 0.5;
              const position: TreeDropPosition =
                ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
              setDropTarget({ id, position });
            }}
            onDrop={(e) => {
              if (!draggable || !draggingId) return;
              e.preventDefault();
              e.stopPropagation();
              handleDropOnNode(node, dropTarget?.id === id ? dropTarget.position : 'inside');
            }}
            onContextMenu={(e) => {
              if (actions.length === 0) return;
              e.preventDefault();
              e.stopPropagation();
              if (window.innerWidth < 768) {
                setMobileSheetNode(node);
              } else {
                setContextNode({ node, x: e.clientX, y: e.clientY });
              }
            }}
            onTouchStart={() => {
              if (actions.length === 0) return;
              clearLongPress();
              longPressTimerRef.current = setTimeout(() => {
                setMobileSheetNode(node);
              }, 500);
            }}
            onTouchEnd={clearLongPress}
            onTouchMove={clearLongPress}
            onClick={() => {
              if (cardClickable) onNodeClick?.(node);
            }}
            style={
              {
                '--tm-tree-pl': `${Math.min(depth, 3) * 12 + 4}px`,
                '--tm-tree-pl-sm': `${depth * 20 + 8}px`,
              } as React.CSSProperties
            }
            className={cn(
              'group relative flex items-center gap-1 rounded-md border border-transparent py-1.5 pr-1 pl-[var(--tm-tree-pl)] text-xs transition-colors hover:bg-[var(--tm-surface-subtle)] sm:gap-1.5 sm:pr-2 sm:pl-[var(--tm-tree-pl-sm)]',
              cardClickable && 'cursor-pointer',
              draggingId === id && 'opacity-50',
              isDropInside && 'border-indigo-500/40 bg-indigo-500/10',
              isDropBefore && 'border-t-2 border-t-indigo-500',
              isDropAfter && 'border-b-2 border-b-indigo-500'
            )}
          >
            {draggable && (
              <span
                className="hidden h-5 w-4 shrink-0 cursor-grab items-center justify-center text-slate-400 opacity-60 group-hover:opacity-100 active:cursor-grabbing sm:inline-flex"
                aria-hidden="true"
              >
                <GripVertical className="h-3.5 w-3.5" />
              </span>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasKids) toggleExpand(node, id);
              }}
              className={cn(
                'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-slate-200',
                !hasKids && 'pointer-events-none opacity-0'
              )}
              aria-label={isOpen ? 'Collapse' : 'Expand'}
            >
              {isOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>

            {!hideCheckbox && (
              <input
                type="checkbox"
                checked={isChecked}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onNodeSelect?.({ node, isSelected: e.target.checked })}
                className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-white/20"
              />
            )}

            {!hideIcon && (
              <span className="inline-flex shrink-0 text-slate-400 dark:text-slate-500">
                {isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 text-indigo-500" />
                ) : (
                  <Folder className="h-3.5 w-3.5" />
                )}
              </span>
            )}

            <div
              onClick={(e) => {
                if (!cardClickable && onNodeClick) {
                  e.stopPropagation();
                  onNodeClick(node);
                }
              }}
              className={cn(
                'min-w-0 flex-1 font-normal text-slate-800 dark:text-slate-200',
                !renderLabel && 'truncate',
                !cardClickable && onNodeClick && 'cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-300'
              )}
            >
              {renderLabel ? renderLabel(node) : getFieldStr(node, labelKey) || id}
            </div>

            {actions.length > 0 && (
              <div className="shrink-0">
                <RowActions actions={actions} />
              </div>
            )}
          </div>

          {hasKids && isOpen && <div>{renderNodes(children, depth + 1)}</div>}
        </div>
      );
    });
  };

  const contextActions = contextNode && actionOptions ? actionOptions(contextNode.node) : [];
  const mobileActions = mobileSheetNode && actionOptions ? actionOptions(mobileSheetNode) : [];

  return (
    <div className={cn('space-y-0.5', className)}>
      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {emptyText}
        </div>
      ) : (
        renderNodes(items, 0)
      )}

      {/* Desktop floating context menu */}
      {contextNode && contextActions.length > 0 && (
        <div
          style={{
            top: Math.min(contextNode.y, typeof window !== 'undefined' ? window.innerHeight - 220 : contextNode.y),
            left: Math.min(contextNode.x, typeof window !== 'undefined' ? window.innerWidth - 200 : contextNode.x),
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-[120] min-w-[180px] rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] p-1 shadow-xl backdrop-blur-xl"
        >
          {contextActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.id}
                type="button"
                disabled={act.disabled}
                onClick={() => {
                  act.onSelect();
                  setContextNode(null);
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

      {/* Mobile bottom action sheet */}
      <BottomActionSheet
        open={Boolean(mobileSheetNode)}
        onClose={() => setMobileSheetNode(null)}
        title={mobileSheetNode ? getFieldStr(mobileSheetNode, labelKey) : ''}
        actions={mobileActions}
      />
    </div>
  );
}
