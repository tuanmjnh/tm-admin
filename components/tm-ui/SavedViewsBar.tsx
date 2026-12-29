'use client';

import React, { useState } from 'react';
import { Bookmark, BookmarkPlus, X } from 'lucide-react';
import { useLocalStorageJson } from '@/lib/useLocalStorageState';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { useI18n } from './I18nProvider';
import { ResponsiveModal } from './ResponsiveModal';
import type { ViewMode } from './types';

export interface SavedViewSnapshot {
  search: string;
  statusFilter: string;
  orderTypeFilter?: string;
  viewMode: ViewMode;
}

export interface SavedViewPreset {
  id: string;
  label: string;
  state: SavedViewSnapshot;
  builtin?: boolean;
}

interface SavedViewsBarProps {
  storageKey: string;
  currentState: SavedViewSnapshot;
  onApplyView: (state: SavedViewSnapshot) => void;
  builtinPresets?: Array<{ id: string; label: string; state: SavedViewSnapshot }>;
  onToast?: (msg: string) => void;
  className?: string;
}

const STORAGE_PREFIX = 'tm-admin-saved-views-v1:';
const EMPTY_CUSTOM_VIEWS: SavedViewPreset[] = [];

function parseCustomViews(raw: unknown): SavedViewPreset[] {
  if (!Array.isArray(raw)) return EMPTY_CUSTOM_VIEWS;
  return (raw as SavedViewPreset[]).slice(0, 12);
}

export function SavedViewsBar({
  storageKey,
  currentState,
  onApplyView,
  builtinPresets = [],
  onToast,
  className,
}: SavedViewsBarProps) {
  const { t } = useI18n();
  const [customViews, setCustomViews] = useLocalStorageJson<SavedViewPreset[]>(
    `${STORAGE_PREFIX}${storageKey}`,
    EMPTY_CUSTOM_VIEWS,
    parseCustomViews
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [draftName, setDraftName] = useState('');

  const allPresets: SavedViewPreset[] = [
    ...builtinPresets.map((p) => ({ ...p, builtin: true })),
    ...customViews,
  ];

  const isMatchesCurrent = (state: SavedViewSnapshot) =>
    state.search === currentState.search &&
    state.statusFilter === currentState.statusFilter &&
    state.viewMode === currentState.viewMode;

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftName.trim();
    if (!clean) return;
    const newPreset: SavedViewPreset = {
      id: `sv-${Date.now()}`,
      label: clean,
      state: { ...currentState },
    };
    setCustomViews((prev) => [...prev, newPreset].slice(-12));
    setDraftName('');
    setModalOpen(false);
    onToast?.(t('savedViewToastSaved'));
  };

  const handleDeletePreset = (id: string) => {
    setCustomViews((prev) => prev.filter((item) => item.id !== id));
    onToast?.(t('savedViewToastDeleted'));
  };

  return (
    <>
      <div
        className={cn(
          'mb-3 flex flex-wrap items-center gap-1.5 text-xs',
          className
        )}
      >
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <Bookmark className="h-3 w-3" />
          <span>{t('savedViewsLabel')}:</span>
        </span>

        {allPresets.map((preset) => {
          const active = isMatchesCurrent(preset.state);
          return (
            <div
              key={preset.id}
              className={cn(
                'inline-flex h-7 shrink-0 items-center overflow-hidden rounded-md border transition-colors',
                active
                  ? 'border-indigo-500/60 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200'
                  : 'border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.05]'
              )}
            >
              <button
                type="button"
                onClick={() => {
                  onApplyView(preset.state);
                  onToast?.(`${t('savedViewToastApplied')}: ${preset.label}`);
                }}
                className="inline-flex h-full items-center whitespace-nowrap px-2.5 text-xs font-normal leading-none"
              >
                {preset.label}
              </button>
              {!preset.builtin && (
                <button
                  type="button"
                  onClick={() => handleDeletePreset(preset.id)}
                  aria-label={`${t('savedViewDeleteAria')} ${preset.label}`}
                  className="inline-flex h-full items-center px-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setModalOpen(true)}
          className="h-7 shrink-0 gap-1 px-2.5 text-xs font-normal"
        >
          <BookmarkPlus className="h-3.5 w-3.5" />
          <span>{t('savedViewSaveBtn')}</span>
        </Button>
      </div>

      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={t('savedViewModalTitle')}
        description={t('savedViewModalDesc')}
        size="sm"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setModalOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              form={`saved-view-form-${storageKey}`}
              size="sm"
              disabled={!draftName.trim()}
            >
              {t('savedViewSaveConfirm')}
            </Button>
          </div>
        }
      >
        <form id={`saved-view-form-${storageKey}`} onSubmit={handleSavePreset} className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('savedViewNameLabel')}
            </span>
            <AppInput
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder={t('savedViewNamePlaceholder')}
              className="mt-1.5 h-9 w-full"
              autoFocus
            />
          </label>
        </form>
      </ResponsiveModal>
    </>
  );
}
