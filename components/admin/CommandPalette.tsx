'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CornerDownLeft,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';

export interface CommandItem {
  id: string;
  group: 'quick' | 'nav' | 'record';
  label: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
}

export function CommandPalette({ open, onClose, items }: CommandPaletteProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.filter((it) => it.group !== 'record').slice(0, 14);
    return items
      .filter((it) => {
        const haystack = `${it.label} ${it.subtitle ?? ''} ${it.keywords ?? ''}`.toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 18);
  }, [items, query]);

  const safeIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const runItem = (item: CommandItem) => {
    setQuery('');
    setActiveIndex(0);
    onClose();
    item.onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) setActiveIndex((safeIndex + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((safeIndex - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter' && filtered[safeIndex]) {
      e.preventDefault();
      runItem(filtered[safeIndex]);
    }
  };

  const groups: { key: CommandItem['group']; label: string }[] = [
    { key: 'quick', label: t('cmdGroupQuick') },
    { key: 'nav', label: t('cmdGroupNav') },
    { key: 'record', label: t('cmdGroupRecords') },
  ];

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
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:focus:bg-[#0d1017]"
          />
        </div>

        <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('cmdNoResults')}
            </div>
          ) : (
            groups.map((grp) => {
              const groupItems = filtered.filter((it) => it.group === grp.key);
              if (groupItems.length === 0) return null;
              return (
                <div key={grp.key}>
                  <p className="px-2 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {grp.label}
                  </p>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const flatIndex = filtered.indexOf(item);
                      const isActive = flatIndex === safeIndex;
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => runItem(item)}
                          className={cn(
                            'flex min-h-[42px] w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                            isActive
                              ? 'bg-indigo-600/12 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                              : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.05]'
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0 opacity-75" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium">{item.label}</p>
                              {item.subtitle && (
                                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {item.subtitle}
                                </p>
                              )}
                            </div>
                          </div>
                          {isActive ? (
                            <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-70" />
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-30" />
                          )}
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
