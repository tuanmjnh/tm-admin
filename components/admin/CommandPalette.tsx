'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CornerDownLeft,
  PanelLeftOpen,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { CodeScannerModal } from '@/components/tm-ui/CodeScannerModal';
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
  initialQuery?: string;
  onScanCode?: (code: string) => void;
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
  initialQuery = '',
  onScanCode,
}: CommandPaletteProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const [activeIndex, setActiveIndex] = useState(0);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setActiveIndex(0);
    } else {
      setScannerOpen(false);
    }
  }, [open, initialQuery]);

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

  const closePalette = () => {
    setQuery('');
    setActiveIndex(0);
    setScannerOpen(false);
    onClose();
  };

  const runItem = (item: CommandItem) => {
    setQuery('');
    setActiveIndex(0);
    setScannerOpen(false);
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

  const handleScanResult = (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return false;
    setQuery(trimmed);
    setActiveIndex(0);
    if (onScanCode) {
      onScanCode(trimmed);
    }
    return true;
  };

  return (
    <>
      <ResponsiveModal
        open={open}
        onClose={closePalette}
        title={t('cmdTitle')}
        size="md"
        bodyClassName="flex flex-col"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          {sidebarHidden && (
            <div className="flex shrink-0 items-start gap-2 rounded-md border border-indigo-500/20 bg-indigo-500/8 px-3 py-2 text-[11px] leading-relaxed text-indigo-700 dark:border-indigo-400/20 dark:bg-indigo-500/12 dark:text-indigo-200">
              <PanelLeftOpen className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{t('cmdHiddenMenuBanner')}</span>
            </div>
          )}

          <div className="relative shrink-0">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              ref={inputRef}
              type="text"
              autoFocus={!isCompactViewport}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleKeyDown}
              placeholder={isCompactViewport ? t('cmdPlaceholderShort') : t('cmdPlaceholder')}
              className={cn(
                'h-10 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-slate-50/70 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:bg-white/[0.04] dark:text-slate-100 dark:focus:bg-[#0d1017] sm:text-sm',
                query.length > 0 ? 'pr-20' : 'pr-11'
              )}
            />
            <div className="absolute top-1/2 right-1.5 flex -translate-y-1/2 items-center gap-0.5">
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  aria-label={t('scannerClearBtn')}
                  title={t('scannerClearBtn')}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  inputRef.current?.blur();
                  setScannerOpen(true);
                }}
                aria-label={t('scannerModalTitle')}
                title={t('scannerModalTitle')}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-indigo-600 transition-colors hover:bg-indigo-500/12 dark:text-indigo-400 dark:hover:bg-indigo-500/20"
              >
                <ScanLine className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5 sm:max-h-[58vh]">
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

          <div className="hidden shrink-0 items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-400 dark:border-white/[0.06] sm:flex">
            <span>{t('cmdHintNav')}</span>
            <span className="font-mono">ESC</span>
          </div>
        </div>
      </ResponsiveModal>

      {scannerOpen && (
        <CodeScannerModal
          open={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={handleScanResult}
        />
      )}
    </>
  );
}
