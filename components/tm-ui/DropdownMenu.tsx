'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  RadixDropdownMenu,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { PageAction } from './types';

interface DropdownMenuProps {
  actions: PageAction[];
  align?: 'left' | 'right';
  sheetTitle: string;
  widthClass?: string;
  trigger: (opts: { open: boolean; toggle: () => void }) => React.ReactNode;
}

export function DropdownMenu({
  actions,
  align = 'right',
  sheetTitle,
  widthClass = 'w-48',
  trigger,
}: DropdownMenuProps) {
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Desktop Radix Dropdown (Portaled + collision-aware + keyboard nav) */}
      <div className="hidden sm:inline-block">
        <RadixDropdownMenu open={desktopOpen} onOpenChange={setDesktopOpen}>
          <RadixDropdownMenuTrigger asChild>
            {trigger({ open: desktopOpen, toggle: () => setDesktopOpen((o) => !o) })}
          </RadixDropdownMenuTrigger>
          <RadixDropdownMenuContent align={align === 'right' ? 'end' : 'start'} className={widthClass}>
            {actions.map((act) => {
              const Icon = act.icon;
              return (
                <RadixDropdownMenuItem
                  key={act.id}
                  disabled={act.disabled}
                  danger={act.tone === 'danger'}
                  onSelect={() => act.onSelect()}
                >
                  {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{act.label}</span>
                </RadixDropdownMenuItem>
              );
            })}
          </RadixDropdownMenuContent>
        </RadixDropdownMenu>
      </div>

      {/* Mobile Bottom Sheet Trigger */}
      <div className="inline-block sm:hidden">
        {trigger({ open: mobileOpen, toggle: () => setMobileOpen((o) => !o) })}
      </div>

      {/* Mobile Bottom Sheet (Portaled to body) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {mobileOpen && (
              <div className="fixed inset-0 z-50 flex items-end justify-center sm:hidden">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => setMobileOpen(false)}
                  className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
                />
                <motion.div
                  initial={{ opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 24 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 w-full rounded-t-2xl border-t border-[var(--tm-hairline-strong)] bg-white pb-safe dark:bg-[#13161d]"
                >
                  <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-slate-300 dark:bg-white/15" />
                  <div className="flex items-center justify-between border-b border-[var(--tm-hairline)] px-4 py-3">
                    <span className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {sheetTitle}
                    </span>
                    <button
                      type="button"
                      onClick={() => setMobileOpen(false)}
                      aria-label="Close"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="flex max-h-[65vh] flex-col overflow-y-auto p-2">
                    {actions.map((act) => {
                      const Icon = act.icon;
                      return (
                        <button
                          key={act.id}
                          type="button"
                          disabled={act.disabled}
                          onClick={() => {
                            act.onSelect();
                            setMobileOpen(false);
                          }}
                          className={cn(
                            'flex min-h-[46px] w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors disabled:opacity-45',
                            act.tone === 'danger'
                              ? 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10'
                              : 'text-slate-800 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200'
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
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
