'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  flattenNavGroupItems,
  type AdminNavGroup,
  type AdminNavItem,
  type AdminNavSubGroup,
} from '@/lib/adminRbac';
import { getPathForTab, type NavTab } from '@/lib/adminRoutes';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export type NavIconComponent = React.ComponentType<{ className?: string }>;
export type SidebarNavGroup = AdminNavGroup<NavIconComponent>;

export interface NavItemCountMap {
  notifications?: number;
  orders?: number;
  inventory?: number;
}

const COLLAPSED_STORAGE_KEY = 'tm_admin_nav_collapsed_v2';

function normalizeSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

function getTabBadgeMeta(
  tab: NavTab,
  counts?: NavItemCountMap
): { value: number; className: string } | null {
  if (!counts) return null;
  if (tab === 'notifications' && (counts.notifications ?? 0) > 0) {
    return {
      value: counts.notifications ?? 0,
      className: 'text-indigo-600 dark:text-indigo-400',
    };
  }
  if (tab === 'orders' && (counts.orders ?? 0) > 0) {
    return {
      value: counts.orders ?? 0,
      className: 'text-amber-600 dark:text-amber-400',
    };
  }
  if (tab === 'inventory' && (counts.inventory ?? 0) > 0) {
    return {
      value: counts.inventory ?? 0,
      className: 'text-rose-600 dark:text-rose-400',
    };
  }
  return null;
}

function filterNavGroupsByQuery(
  groups: SidebarNavGroup[],
  rawQuery: string
): SidebarNavGroup[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return groups;

  const result: SidebarNavGroup[] = [];
  for (const group of groups) {
    const groupMatches = normalizeSearchText(group.label).includes(q);
    if (groupMatches) {
      result.push(group);
      continue;
    }

    const matchedDirect = group.items.filter(
      (item) =>
        normalizeSearchText(item.label).includes(q) ||
        normalizeSearchText(item.id).includes(q) ||
        normalizeSearchText(getPathForTab(item.id)).includes(q)
    );

    const matchedSubGroups: AdminNavSubGroup<NavIconComponent>[] = [];
    for (const sub of group.subGroups ?? []) {
      const subMatches = normalizeSearchText(sub.label).includes(q);
      if (subMatches) {
        matchedSubGroups.push(sub);
        continue;
      }
      const matchedItems = sub.items.filter(
        (item) =>
          normalizeSearchText(item.label).includes(q) ||
          normalizeSearchText(item.id).includes(q) ||
          normalizeSearchText(getPathForTab(item.id)).includes(q)
      );
      if (matchedItems.length > 0) {
        matchedSubGroups.push({ ...sub, items: matchedItems });
      }
    }

    if (matchedDirect.length > 0 || matchedSubGroups.length > 0) {
      result.push({
        ...group,
        items: matchedDirect,
        ...(matchedSubGroups.length > 0 ? { subGroups: matchedSubGroups } : {}),
      });
    }
  }
  return result;
}

function readCollapsedSet(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'boolean') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function estimateRailFlyoutHeight(group: SidebarNavGroup): number {
  const directCount = group.items.length;
  const subCount = group.subGroups?.length ?? 0;
  const subItemsCount = (group.subGroups ?? []).reduce((sum, s) => sum + s.items.length, 0);
  return Math.min(460, 48 + (directCount + subItemsCount) * 36 + subCount * 28);
}

interface AdminExpandedSidebarNavProps {
  groups: SidebarNavGroup[];
  activeTab: NavTab;
  counts?: NavItemCountMap;
}

export function AdminExpandedSidebarNav({
  groups,
  activeTab,
  counts,
}: AdminExpandedSidebarNavProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setCollapsed(readCollapsedSet());
    setHydrated(true);
  }, []);

  const persistCollapsed = useCallback((next: Record<string, boolean>) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  // Ensure the group and sub-group containing the newly active tab stay open.
  useEffect(() => {
    if (!hydrated) return;
    let activeGroupKey: string | null = null;
    let activeSubKey: string | null = null;

    for (const group of groups) {
      if (group.items.some((item) => item.id === activeTab)) {
        activeGroupKey = `g:${group.id}`;
        break;
      }
      for (const sub of group.subGroups ?? []) {
        if (sub.items.some((item) => item.id === activeTab)) {
          activeGroupKey = `g:${group.id}`;
          activeSubKey = `s:${group.id}:${sub.id}`;
          break;
        }
      }
      if (activeGroupKey) break;
    }

    if (!activeGroupKey && !activeSubKey) return;
    setCollapsed((prev) => {
      const needsGroupOpen = activeGroupKey && prev[activeGroupKey];
      const needsSubOpen = activeSubKey && prev[activeSubKey];
      if (!needsGroupOpen && !needsSubOpen) return prev;
      const next = { ...prev };
      if (activeGroupKey) next[activeGroupKey] = false;
      if (activeSubKey) next[activeSubKey] = false;
      persistCollapsed(next);
      return next;
    });
  }, [activeTab, groups, hydrated, persistCollapsed]);

  const collapsibleKeys = useMemo(() => {
    const keys: string[] = [];
    for (const group of groups) {
      if (group.id !== 'overview') {
        keys.push(`g:${group.id}`);
      }
      for (const sub of group.subGroups ?? []) {
        keys.push(`s:${group.id}:${sub.id}`);
      }
    }
    return keys;
  }, [groups]);

  const allCollapsed = useMemo(() => {
    const groupOnlyKeys = groups.filter((g) => g.id !== 'overview').map((g) => `g:${g.id}`);
    return groupOnlyKeys.length > 0 && groupOnlyKeys.every((k) => Boolean(collapsed[k]));
  }, [collapsed, groups]);

  const toggleKey = useCallback(
    (key: string) => {
      setCollapsed((prev) => {
        const next = { ...prev, [key]: !prev[key] };
        persistCollapsed(next);
        return next;
      });
    },
    [persistCollapsed]
  );

  const handleToggleAll = useCallback(() => {
    const shouldCollapse = !allCollapsed;
    const next: Record<string, boolean> = {};
    for (const key of collapsibleKeys) {
      next[key] = shouldCollapse;
    }
    setCollapsed(next);
    persistCollapsed(next);
  }, [allCollapsed, collapsibleKeys, persistCollapsed]);

  const filteredGroups = useMemo(() => filterNavGroupsByQuery(groups, query), [groups, query]);
  const isFiltering = query.trim().length > 0;

  const renderLeafLink = (item: AdminNavItem<NavIconComponent>, nested: boolean) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const badge = getTabBadgeMeta(item.id, counts);
    return (
      <Link
        key={item.id}
        href={getPathForTab(item.id)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex h-8.5 items-center justify-between gap-2 rounded-md text-left text-[13px] font-normal transition-colors whitespace-nowrap',
          nested ? 'pr-2.5 pl-6' : 'px-2.5',
          active
            ? 'bg-indigo-600/12 font-medium text-indigo-700 dark:bg-indigo-500/18 dark:text-indigo-200'
            : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-slate-100'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {badge && (
          <span
            className={cn(
              'shrink-0 font-mono text-[11px] font-medium tabular-nums',
              badge.className
            )}
          >
            {badge.value > 99 ? '99+' : badge.value}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Compact quick filter + expand/collapse all toggle */}
      <div className="flex shrink-0 items-center gap-1.5 border-b border-[var(--tm-hairline)] px-2.5 py-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('navFilterPlaceholder')}
            aria-label={t('navFilterPlaceholder')}
            className="h-7 w-full rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 pr-6 pl-7 text-xs text-slate-800 placeholder:text-slate-400 transition-colors focus:border-indigo-500/50 focus:bg-white focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-white/[0.05]"
          />
          {isFiltering && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('navFilterClear')}
              className="absolute top-1/2 right-1.5 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        <TooltipProvider delayDuration={180}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleAll}
                aria-label={allCollapsed ? t('navExpandAllGroups') : t('navCollapseAllGroups')}
                className="!h-7 !w-7 shrink-0 !px-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                {allCollapsed ? (
                  <ChevronsUpDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronsDownUp className="h-3.5 w-3.5" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              {allCollapsed ? t('navExpandAllGroups') : t('navCollapseAllGroups')}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {/* Deep-grouped navigation tree */}
      <nav
        className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-2.5"
        aria-label={t('brand')}
      >
        {filteredGroups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-3 py-8 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('navFilterEmpty')}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuery('')}
            >
              {t('navFilterClear')}
            </Button>
          </div>
        ) : (
          filteredGroups.map((group) => {
            const groupKey = `g:${group.id}`;
            const allGroupItems = flattenNavGroupItems(group);
            const groupHasActive = allGroupItems.some((item) => item.id === activeTab);
            const isPinnedOverview = group.id === 'overview';
            const isGroupCollapsed = !isFiltering && !isPinnedOverview && Boolean(collapsed[groupKey]);
            const DomainIcon = group.icon;

            return (
              <div key={group.id} className="flex flex-col gap-0.5">
                {isPinnedOverview ? (
                  <div className="flex h-6 items-center gap-1.5 px-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    <span className="truncate">{group.label}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleKey(groupKey)}
                    aria-expanded={!isGroupCollapsed}
                    className={cn(
                      'group flex h-7 w-full items-center justify-between gap-1.5 rounded-md px-2 text-left text-[11px] font-medium transition-colors',
                      isGroupCollapsed && groupHasActive
                        ? 'bg-indigo-600/8 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
                        : 'text-slate-500 hover:bg-slate-200/50 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-white/[0.05] dark:hover:text-slate-200'
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {isGroupCollapsed ? (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      )}
                      {DomainIcon && <DomainIcon className="h-3.5 w-3.5 shrink-0 opacity-75" />}
                      <span className="truncate">{group.label}</span>
                    </span>
                    {isGroupCollapsed && (
                      <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                        {allGroupItems.length}
                      </span>
                    )}
                  </button>
                )}

                {!isGroupCollapsed && (
                  <div className="flex flex-col gap-0.5 pt-0.5">
                    {group.items.map((item) => renderLeafLink(item, false))}

                    {(group.subGroups ?? []).map((sub) => {
                      const subKey = `s:${group.id}:${sub.id}`;
                      const subHasActive = sub.items.some((item) => item.id === activeTab);
                      const isSubCollapsed = !isFiltering && Boolean(collapsed[subKey]);

                      return (
                        <div key={sub.id} className="mt-0.5 flex flex-col gap-0.5">
                          <button
                            type="button"
                            onClick={() => toggleKey(subKey)}
                            aria-expanded={!isSubCollapsed}
                            className={cn(
                              'flex h-7 w-full items-center justify-between gap-1.5 rounded-md px-2.5 text-left text-[11px] font-normal transition-colors',
                              isSubCollapsed && subHasActive
                                ? 'bg-indigo-600/8 font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200'
                                : 'text-slate-400 hover:bg-slate-200/45 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-white/[0.04] dark:hover:text-slate-300'
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              {isSubCollapsed ? (
                                <ChevronRight className="h-3 w-3 shrink-0" />
                              ) : (
                                <ChevronDown className="h-3 w-3 shrink-0" />
                              )}
                              <span className="truncate">{sub.label}</span>
                            </span>
                            {isSubCollapsed && (
                              <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-80">
                                {sub.items.length}
                              </span>
                            )}
                          </button>

                          {!isSubCollapsed && (
                            <div className="flex flex-col gap-0.5">
                              {sub.items.map((item) => renderLeafLink(item, true))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>
    </div>
  );
}

interface AdminRailFlyoutContentProps {
  group: SidebarNavGroup;
  activeTab: NavTab;
  counts?: NavItemCountMap;
  onSelectItem: () => void;
}

export function AdminRailFlyoutContent({
  group,
  activeTab,
  counts,
  onSelectItem,
}: AdminRailFlyoutContentProps) {
  const renderFlyoutLink = (item: AdminNavItem<NavIconComponent>) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const badge = getTabBadgeMeta(item.id, counts);
    return (
      <Link
        key={item.id}
        href={getPathForTab(item.id)}
        role="menuitem"
        aria-current={active ? 'page' : undefined}
        onClick={onSelectItem}
        className={cn(
          'flex h-8.5 items-center justify-between gap-2 rounded-md px-2.5 text-xs font-normal transition-colors whitespace-nowrap',
          active
            ? 'bg-indigo-600/12 font-medium text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
            : 'text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300 dark:hover:bg-white/[0.06]'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {badge && (
          <span
            className={cn(
              'shrink-0 font-mono text-[11px] font-medium tabular-nums',
              badge.className
            )}
          >
            {badge.value > 99 ? '99+' : badge.value}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="glass-panel surface-solid w-60 overflow-hidden rounded-xl border border-[var(--tm-hairline-strong)] shadow-xl">
      <div className="border-b border-[var(--tm-hairline)] px-3 py-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
        {group.label}
      </div>
      <div className="flex max-h-[420px] flex-col gap-1 overflow-y-auto p-1.5">
        {group.items.length > 0 && (
          <div className="flex flex-col gap-0.5">{group.items.map(renderFlyoutLink)}</div>
        )}
        {(group.subGroups ?? []).map((sub, idx) => (
          <div
            key={sub.id}
            className={cn(
              'flex flex-col gap-0.5',
              (idx > 0 || group.items.length > 0) &&
                'mt-1 border-t border-[var(--tm-hairline)] pt-1.5'
            )}
          >
            <div className="px-2.5 py-0.5 text-[10px] font-medium text-slate-400 dark:text-slate-500">
              {sub.label}
            </div>
            {sub.items.map(renderFlyoutLink)}
          </div>
        ))}
      </div>
    </div>
  );
}

interface AdminMobileNavContentProps {
  groups: SidebarNavGroup[];
  activeTab: NavTab;
  counts?: NavItemCountMap;
  onSelectItem: () => void;
}

export function AdminMobileNavContent({
  groups,
  activeTab,
  counts,
  onSelectItem,
}: AdminMobileNavContentProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const filteredGroups = useMemo(() => filterNavGroupsByQuery(groups, query), [groups, query]);
  const isFiltering = query.trim().length > 0;

  const renderMobileCard = (item: AdminNavItem<NavIconComponent>) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const badge = getTabBadgeMeta(item.id, counts);
    return (
      <Link
        key={item.id}
        href={getPathForTab(item.id)}
        aria-current={active ? 'page' : undefined}
        onClick={onSelectItem}
        className={cn(
          'flex h-10 items-center justify-between gap-2 rounded-md border px-2.5 text-left text-xs font-normal transition-colors',
          active
            ? 'border-indigo-500/40 bg-indigo-600/12 font-medium text-indigo-700 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-200'
            : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200 dark:hover:bg-white/[0.06]'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" />
          <span className="truncate">{item.label}</span>
        </span>
        {badge && (
          <span
            className={cn(
              'shrink-0 font-mono text-[11px] font-medium tabular-nums',
              badge.className
            )}
          >
            {badge.value > 99 ? '99+' : badge.value}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('navFilterPlaceholder')}
          aria-label={t('navFilterPlaceholder')}
          className="h-9 w-full rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/60 pr-8 pl-8.5 text-xs text-slate-800 placeholder:text-slate-400 transition-colors focus:border-indigo-500/50 focus:bg-white focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-white/[0.05]"
        />
        {isFiltering && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label={t('navFilterClear')}
            className="absolute top-1/2 right-2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {filteredGroups.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('navFilterEmpty')}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setQuery('')}>
            {t('navFilterClear')}
          </Button>
        </div>
      ) : (
        filteredGroups.map((group) => (
          <div key={group.id} className="space-y-2">
            <div className="px-1 text-xs font-medium text-slate-700 dark:text-slate-200">
              {group.label}
            </div>

            {group.items.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">{group.items.map(renderMobileCard)}</div>
            )}

            {(group.subGroups ?? []).map((sub) => (
              <div key={sub.id} className="space-y-1.5 pt-0.5">
                <div className="px-1 text-[11px] font-normal text-slate-400 dark:text-slate-500">
                  {sub.label}
                </div>
                <div className="grid grid-cols-2 gap-1.5">{sub.items.map(renderMobileCard)}</div>
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}
