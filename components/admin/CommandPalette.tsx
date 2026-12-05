'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CornerDownLeft,
  PanelLeftOpen,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';

export interface CommandItem {
  id: string;
  group: 'quick' | 'nav' | 'legal' | 'record';
  label: string;
  subtitle?: string;
  badge?: string;
  active?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
  sidebarHidden?: boolean;
}

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase();
}

export function CommandPalette({
  open,
  onClose,
  items,
  sidebarHidden = false,
}: CommandPaletteProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const filtered = useMemo(() => {
    const qRaw = query.trim();
    if (!qRaw) {
      return items.filter((it) => it.group !== 'record');
    }
    const tokens = normalizeSearchText(qRaw).split(/\s+/).filter(Boolean);
    return items
      .filter((it) => {
        const haystack = normalizeSearchText(
          `${it.label} ${it.subtitle ?? ''} ${it.badge ?? ''} ${it.keywords ?? ''}`
        );
        return tokens.every((tok) => haystack.includes(tok));
      })
      .slice(0, 40);
  }, [items, query]);

  const groups: { key: CommandItem['group']; label: string }[] = useMemo(
    () =>
      sidebarHidden
        ? [
            { key: 'nav', label: t('cmdGroupNav') },
            { key: 'quick', label: t('cmdGroupQuick') },
            { key: 'legal', label: t('cmdGroupLegal') },
            { key: 'record', label: t('cmdGroupRecords') },
          ]
        : [
            { key: 'quick', label: t('cmdGroupQuick') },
            { key: 'nav', label: t('cmdGroupNav') },
            { key: 'legal', label: t('cmdGroupLegal') },
            { key: 'record', label: t('cmdGroupRecords') },
          ],
    [sidebarHidden, t]
  );

  // Ordered flat list matching visual group order so ArrowUp/ArrowDown never jumps erratically
  const orderedItems = useMemo(() => {
    const out: CommandItem[] = [];
    for (const grp of groups) {
      for (const item of filtered) {
        if (item.group === grp.key) out.push(item);
      }
    }
    return out;
  }, [filtered, groups]);

  const safeIndex = orderedItems.length === 0 ? 0 : Math.min(activeIndex, orderedItems.length - 1);

  useEffect(() => {
    const activeItem = orderedItems[safeIndex];
    if (!activeItem) return;
    const node = itemRefs.current[activeItem.id];
    node?.scrollIntoView({ block: 'nearest' });
  }, [orderedItems, safeIndex]);

  const runItem = (item: CommandItem) => {
    setQuery('');
    setActiveIndex(0);
    onClose();
    item.onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (orderedItems.length > 0) setActiveIndex((safeIndex + 1) % orderedItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (orderedItems.length > 0) {
        setActiveIndex((safeIndex - 1 + orderedItems.length) % orderedItems.length);
      }
    } else if (e.key === 'Enter' && orderedItems[safeIndex]) {
      e.preventDefault();
      runItem(orderedItems[safeIndex]);
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={() => {
        setQuery('');
        setActiveIndex(0);
        onClose();
      }}
      title={t('cmdTitle')}
      size="md"
    >
      <div className="space-y-3">
        {sidebarHidden && (
          <div className="flex items-start gap-2 rounded-md border border-indigo-500/20 bg-indigo-500/8 px-3 py-2 text-[11px] leading-relaxed text-indigo-700 dark:border-indigo-400/20 dark:bg-indigo-500/12 dark:text-indigo-200">
            <PanelLeftOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{t('cmdHiddenMenuBanner')}</span>
          </div>
        )}

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder={t('cmdPlaceholder')}
            className="h-10 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:bg-white/[0.04] dark:text-slate-100 dark:focus:bg-[#0d1017]"
          />
        </div>

        <div className="max-h-[58vh] space-y-3 overflow-y-auto pr-0.5">
          {orderedItems.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('cmdNoResults')}
            </div>
          ) : (
            groups.map((grp) => {
              const groupItems = orderedItems.filter((it) => it.group === grp.key);
              if (groupItems.length === 0) return null;
              return (
                <div key={grp.key}>
                  <div className="flex items-center justify-between px-2 pb-1">
                    <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                      {grp.label}
                    </p>
                    <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                      {groupItems.length}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const flatIndex = orderedItems.indexOf(item);
                      const isActive = flatIndex === safeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          ref={(node) => {
                            itemRefs.current[item.id] = node;
                          }}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => runItem(item)}
                          className={cn(
                            'flex min-h-[42px] w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left transition-colors',
                            isActive
                              ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.05]'
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0 opacity-75" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="truncate text-xs font-medium">{item.label}</p>
                                {item.active && (
                                  <span className="shrink-0 rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-normal text-indigo-600 dark:text-indigo-300">
                                    {t('cmdCurrentScreen')}
                                  </span>
                                )}
                              </div>
                              {item.subtitle && (
                                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            {item.badge && (
                              <span className="hidden rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-1.5 py-0.5 text-[10px] font-normal text-slate-500 dark:text-slate-400 sm:inline-block">
                                {item.badge}
                              </span>
                            )}
                            {isActive ? (
                              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-70" />
                            ) : (
                              <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-30" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-400 dark:border-white/[0.06]">
          <span>{t('cmdHintNav')}</span>
          <span className="font-mono">ESC</span>
        </div>
      </div>
    </ResponsiveModal>
  );
}
