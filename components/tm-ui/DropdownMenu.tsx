'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PageAction } from './types';

interface DropdownMenuProps {
  trigger: (props: { open: boolean; toggle: () => void }) => React.ReactNode;
  actions: PageAction[];
  align?: 'left' | 'right';
  sheetTitle?: string;
  widthClass?: string;
}

/**
 * Adaptive Dropdown Menu:
 * - Desktop (sm+): crisp anchored floating popover menu with outside-click & Escape dismiss
 * - Mobile (< sm): thumb-zone bottom action sheet with 44px+ hit targets
 */
export function DropdownMenu({
  trigger,
  actions,
  align = 'right',
  sheetTitle = 'Thao tác',
  widthClass = 'w-52',
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (actions.length === 0) return null;

  return (
    <div ref={containerRef} className="relative inline-flex">
      {trigger({ open, toggle: () => setOpen((o) => !o) })}

      {/* Desktop Anchored Dropdown */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            role="menu"
            className={cn(
              'absolute top-full z-40 mt-1.5 hidden rounded-xl border border-slate-200/90 bg-white/95 p-1.5 shadow-lg backdrop-blur-md dark:border-white/10 dark:bg-[#141821]/95 sm:block',
              align === 'right' ? 'right-0' : 'left-0',
              widthClass
            )}
          >
            {actions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  type="button"
                  role="menuitem"
                  disabled={act.disabled}
                  onClick={() => {
                    act.onSelect();
                    setOpen(false);
                  }}
                  className={cn(
                    'flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-medium transition-colors disabled:opacity-40',
                    act.tone === 'danger'
                      ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/12'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-white/[0.08] dark:hover:text-white'
                  )}
                >
                  {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{act.label}</span>
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Sheet */}
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 flex items-end justify-center sm:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-full rounded-t-2xl border-t border-slate-200 bg-white pb-safe dark:border-white/10 dark:bg-[#13161d]"
            >
              <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/15" />
              <div className="flex items-center justify-between border-b border-slate-200/70 px-4 py-3 dark:border-white/8">
                <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {sheetTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/8"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-col p-2">
                {actions.map((act) => {
                  const Icon = act.icon;
                  return (
                    <button
                      key={act.id}
                      type="button"
                      disabled={act.disabled}
                      onClick={() => {
                        act.onSelect();
                        setOpen(false);
                      }}
                      className={cn(
                        'flex min-h-[46px] w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors disabled:opacity-45',
                        act.tone === 'danger'
                          ? 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10'
                          : 'text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/8'
                      )}
                    >
                      {Icon && <Icon className="h-4 w-4 shrink-0" />}
                      <span className="truncate">{act.label}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
