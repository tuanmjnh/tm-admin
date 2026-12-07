'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AdminNavGroup, AdminNavItem } from '@/lib/adminRbac';
import { getPathForTab, type NavTab } from '@/lib/adminRoutes';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Button } from '@/components/ui/button';

export type NavIconComponent = React.ComponentType<{ className?: string }>;
export type SidebarNavGroup = AdminNavGroup<NavIconComponent>;

export interface NavItemCountMap {
  notifications?: number;
  orders?: number;
  inventory?: number;
}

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
    if (normalizeSearchText(group.label).includes(q)) {
      result.push(group);
      continue;
    }

    const matchedItems = group.items.filter(
      (item) =>
        normalizeSearchText(item.label).includes(q) ||
        normalizeSearchText(item.id).includes(q) ||
        normalizeSearchText(getPathForTab(item.id)).includes(q)
    );

    if (matchedItems.length > 0) {
      result.push({ ...group, items: matchedItems });
    }
  }
  return result;
}

export function estimateRailFlyoutHeight(group: SidebarNavGroup): number {
  return Math.min(460, 48 + group.items.length * 36);
}

interface AdminExpandedSidebarNavProps {
  groups: SidebarNavGroup[];
  activeTab: NavTab;
  counts?: NavItemCountMap;
}

/**
 * Always-expanded 2-level sidebar navigation (Level 1: section label, Level 2: direct items).
 */
export function AdminExpandedSidebarNav({
  groups,
  activeTab,
  counts,
}: AdminExpandedSidebarNavProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  const filteredGroups = useMemo(() => filterNavGroupsByQuery(groups, query), [groups, query]);
  const isFiltering = query.trim().length > 0;

  const renderLeafLink = (item: AdminNavItem<NavIconComponent>) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const badge = getTabBadgeMeta(item.id, counts);
    return (
      <Link
        key={item.id}
        href={getPathForTab(item.id)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex h-9 items-center justify-between gap-2 rounded-md border px-2.5 text-left text-[13px] font-normal transition-colors whitespace-nowrap',
          active
            ? 'border-indigo-500/35 bg-indigo-600/10 font-medium text-indigo-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-white'
            : 'border-transparent text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-300/90 dark:hover:bg-white/[0.05] dark:hover:text-white'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon
            className={cn(
              'h-4 w-4 shrink-0',
              active
                ? 'text-indigo-600 dark:text-indigo-400'
                : 'text-slate-400 dark:text-slate-400'
            )}
          />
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
      {/* Compact quick filter */}
      <div className="shrink-0 border-b border-[var(--tm-hairline)] px-2.5 py-2">
        <div className="relative">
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
      </div>

      {/* Always-open 2-level navigation list */}
      <nav
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2.5 py-3"
        aria-label={t('brand')}
      >
        {filteredGroups.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-3 py-8 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('navFilterEmpty')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setQuery('')}>
              {t('navFilterClear')}
            </Button>
          </div>
        ) : (
          filteredGroups.map((group) => (
            <div key={group.id} className="flex flex-col gap-1">
              <div className="px-2.5 pb-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              <div className="flex flex-col gap-0.5">{group.items.map(renderLeafLink)}</div>
            </div>
          ))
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
          'flex h-8.5 items-center justify-between gap-2 rounded-md border px-2.5 text-xs font-normal transition-colors whitespace-nowrap',
          active
            ? 'border-indigo-500/35 bg-indigo-600/10 font-medium text-indigo-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-white'
            : 'border-transparent text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300 dark:hover:bg-white/[0.06]'
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon
            className={cn(
              'h-3.5 w-3.5 shrink-0',
              active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
            )}
          />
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
      <div className="flex max-h-[420px] flex-col gap-0.5 overflow-y-auto p-1.5">
        {group.items.map(renderFlyoutLink)}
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
            ? 'border-indigo-500/40 bg-indigo-600/10 font-medium text-indigo-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-white'
            : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200 dark:hover:bg-white/[0.06]'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Icon
            className={cn(
              'h-4 w-4 shrink-0',
              active ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
            )}
          />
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
          <div key={group.id} className="space-y-1.5">
            <div className="px-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              {group.label}
            </div>
            <div className="grid grid-cols-2 gap-1.5">{group.items.map(renderMobileCard)}</div>
          </div>
        ))
      )}
    </div>
  );
}
