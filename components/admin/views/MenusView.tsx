'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CornerDownRight,
  Edit3,
  ExternalLink,
  FileJson,
  MoreHorizontal,
  Plus,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { PageAction } from '@/components/tm-ui/types';
import type { MenuNavItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

interface MenusViewProps {
  menus: MenuNavItem[];
  setMenus: React.Dispatch<React.SetStateAction<MenuNavItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (action: string, summary: string, targetCode?: string) => void;
}

export function MenusView({
  menus,
  setMenus,
  dbConnected,
  showToast,
  onRecordAudit,
}: MenusViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [locationTab, setLocationTab] = useState<MenuNavItem['location']>('header');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MenuNavItem | null>(null);
  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);

  const [draftLocation, setDraftLocation] = useState<MenuNavItem['location']>('header');
  const [draftLabel, setDraftLabel] = useState<LocalizedText>({});
  const [draftHref, setDraftHref] = useState<LocalizedText>({});
  const [draftLinkType, setDraftLinkType] = useState<MenuNavItem['linkType']>('internal');
  const [draftParentId, setDraftParentId] = useState<string>('');
  const [draftSortOrder, setDraftSortOrder] = useState<number>(1);
  const [draftNewTab, setDraftNewTab] = useState<boolean>(false);
  const [draftActive, setDraftActive] = useState<boolean>(true);
  const [deleteTarget, setDeleteTarget] = useState<MenuNavItem | null>(null);

  const locationItems = useMemo(
    () =>
      menus
        .filter((m) => m.location === locationTab)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [menus, locationTab]
  );

  const topLevelOptions = useMemo(
    () =>
      menus.filter(
        (m) => m.location === draftLocation && !m.parentId && m.id !== editing?.id
      ),
    [menus, draftLocation, editing?.id]
  );

  const openCreate = () => {
    setEditing(null);
    setEditLocale(defaultContentLocale);
    setDraftLocation(locationTab);
    setDraftLabel({ [defaultContentLocale]: '' });
    setDraftHref({ [defaultContentLocale]: '/' });
    setDraftLinkType('internal');
    setDraftParentId('');
    setDraftSortOrder(locationItems.length + 1);
    setDraftNewTab(false);
    setDraftActive(true);
    setFormOpen(true);
  };

  const openEdit = (item: MenuNavItem) => {
    setEditing(item);
    setEditLocale(defaultContentLocale);
    setDraftLocation(item.location);
    setDraftLabel({ ...item.label });
    setDraftHref({ ...item.href });
    setDraftLinkType(item.linkType);
    setDraftParentId(item.parentId ?? '');
    setDraftSortOrder(item.sortOrder);
    setDraftNewTab(item.openInNewTab);
    setDraftActive(item.active);
    setFormOpen(true);
  };

  const handleSave = async () => {
    const hasLabel = Object.values(draftLabel).some((v) => v.trim());
    if (!hasLabel) return;

    const payload = {
      location: draftLocation,
      label: draftLabel,
      href: draftHref,
      linkType: draftLinkType,
      parentId: draftParentId || null,
      sortOrder: Math.max(0, Math.round(draftSortOrder)),
      openInNewTab: draftNewTab,
      active: draftActive,
    };

    const displayLabel = resolveLocalized(draftLabel, locale, defaultContentLocale);

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/menus/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setMenus((prev) => prev.map((m) => (m.id === editing.id ? data.item : m)));
              setFormOpen(false);
              showToast(t('toastSavedMenu'));
              onRecordAudit?.(t('menuEditTitle'), displayLabel, editing.id);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setMenus((prev) => prev.map((m) => (m.id === editing.id ? { ...m, ...payload } : m)));
      setFormOpen(false);
      showToast(t('toastSavedMenu'));
      onRecordAudit?.(t('menuEditTitle'), displayLabel, editing.id);
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/menus', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setMenus((prev) => [...prev, data.item]);
              setFormOpen(false);
              showToast(t('toastSavedMenu'));
              onRecordAudit?.(t('menuCreateTitle'), displayLabel, data.item.id);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: MenuNavItem = {
        id: `menu-${Date.now()}`,
        ...payload,
      };
      setMenus((prev) => [...prev, created]);
      setFormOpen(false);
      showToast(t('toastSavedMenu'));
      onRecordAudit?.(t('menuCreateTitle'), displayLabel, created.id);
    }
  };

  const handleToggleActive = async (item: MenuNavItem) => {
    const nextActive = !item.active;
    setMenus((prev) => prev.map((m) => (m.id === item.id ? { ...m, active: nextActive } : m)));
    if (dbConnected) {
      try {
        await apiFetch(`/api/menus/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ active: nextActive }),
        });
      } catch {
        // Ignore
      }
    }
  };

  const handleShiftOrder = async (item: MenuNavItem, delta: -1 | 1) => {
    const idx = locationItems.findIndex((m) => m.id === item.id);
    const swapTarget = locationItems[idx + delta];
    if (!swapTarget) return;

    const nextA = swapTarget.sortOrder;
    const nextB = item.sortOrder === nextA ? nextA + (delta === -1 ? 1 : -1) : item.sortOrder;

    setMenus((prev) =>
      prev.map((m) => {
        if (m.id === item.id) return { ...m, sortOrder: nextA };
        if (m.id === swapTarget.id) return { ...m, sortOrder: nextB };
        return m;
      })
    );

    if (dbConnected) {
      void Promise.all([
        apiFetch(`/api/menus/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sortOrder: nextA }),
        }),
        apiFetch(`/api/menus/${encodeURIComponent(swapTarget.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sortOrder: nextB }),
        }),
      ]);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    const displayLabel = resolveLocalized(deleteTarget.label, locale, defaultContentLocale);
    setMenus((prev) => prev.filter((m) => m.id !== id));
    if (dbConnected) {
      try {
        await apiFetch(`/api/menus/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch {
        // Ignore
      }
    }
    setDeleteTarget(null);
    showToast(t('toastDeletedMenu'));
    onRecordAudit?.(t('menuDeleteConfirm'), displayLabel, id);
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-menu',
        label: t('actionCreateMenu'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'export-menus-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-menus.json', {
            exportedAt: new Date().toISOString(),
            total: menus.length,
            items: menus,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, locationTab, locationItems.length, defaultContentLocale, menus]
  );

  const linkTypeLabel: Record<MenuNavItem['linkType'], string> = {
    internal: t('menuTypeInternal'),
    category: t('menuTypeCategory'),
    external: t('menuTypeExternal'),
  };

  const activeTopLevelPreview = locationItems.filter((m) => m.active && !m.parentId);

  return (
    <Page
      title={t('menusTitle')}
      subtitle={t('menusSubtitle')}
      actions={pageActions}
      filters={
        <div
          className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]"
          role="tablist"
        >
          {(
            [
              ['header', t('menuLocHeader')],
              ['footer', t('menuLocFooter')],
              ['quick', t('menuLocQuick')],
            ] as const
          ).map(([loc, label]) => (
            <button
              key={loc}
              type="button"
              role="tab"
              aria-selected={locationTab === loc}
              onClick={() => setLocationTab(loc)}
              className={cn(
                'h-7 shrink-0 rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap',
                locationTab === loc
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      <BentoGrid>
        {/* Live Storefront Bar Preview */}
        <BentoCard
          span={12}
          spanSm={6}
          blur
          title={t('menuPreviewTitle')}
          subtitle={t('menuPreviewSubtitle')}
        >
          <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200/80 bg-white/80 px-4 py-3 dark:border-white/10 dark:bg-[#0d1017]/80">
            {activeTopLevelPreview.length === 0 ? (
              <span className="text-xs text-slate-400">—</span>
            ) : (
              activeTopLevelPreview.map((item) => {
                const children = locationItems.filter((c) => c.active && c.parentId === item.id);
                return (
                  <div key={item.id} className="flex items-center gap-1.5 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {resolveLocalized(item.label, locale, defaultContentLocale)}
                    </span>
                    {children.length > 0 && (
                      <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                        (+{children.length})
                      </span>
                    )}
                    {item.openInNewTab && <ExternalLink className="h-3 w-3 text-slate-400" />}
                  </div>
                );
              })
            )}
          </div>
        </BentoCard>

        {/* Menu Items List */}
        <BentoCard span={12} spanSm={6} solid flush>
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {locationItems.map((item, idx) => {
              const displayLabel = resolveLocalized(item.label, locale, defaultContentLocale);
              const displayHref = resolveLocalized(item.href, locale, defaultContentLocale, '/');
              const isChild = Boolean(item.parentId);
              const rowActions: PageAction[] = [
                {
                  id: 'edit',
                  label: t('actionEdit'),
                  icon: Edit3,
                  onSelect: () => openEdit(item),
                },
                {
                  id: 'up',
                  label: t('menuMoveUp'),
                  icon: ArrowUp,
                  disabled: idx === 0,
                  onSelect: () => void handleShiftOrder(item, -1),
                },
                {
                  id: 'down',
                  label: t('menuMoveDown'),
                  icon: ArrowDown,
                  disabled: idx === locationItems.length - 1,
                  onSelect: () => void handleShiftOrder(item, 1),
                },
                {
                  id: 'toggle',
                  label: item.active ? t('langStateDisabled') : t('langStateActive'),
                  icon: Check,
                  onSelect: () => void handleToggleActive(item),
                },
                {
                  id: 'delete',
                  label: t('actionDelete'),
                  icon: Trash2,
                  tone: 'danger',
                  onSelect: () => setDeleteTarget(item),
                },
              ];

              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02]',
                    isChild && 'pl-9'
                  )}
                >
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    {isChild && (
                      <CornerDownRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {displayLabel}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          · {linkTypeLabel[item.linkType]}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {displayHref}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-3">
                    <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                      {enabledLanguages
                        .filter((l) => item.label[l.code]?.trim())
                        .map((l) => l.code.toUpperCase())
                        .join(' · ')}
                    </span>
                    <span
                      className={cn(
                        'font-medium',
                        item.active
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400'
                      )}
                    >
                      {item.active ? t('langStateActive') : t('langStateDisabled')}
                    </span>
                    <DropdownMenu
                      actions={rowActions}
                      sheetTitle={displayLabel}
                      widthClass="w-44"
                      trigger={({ toggle }) => (
                        <button
                          type="button"
                          onClick={toggle}
                          aria-label={displayLabel}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      )}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </BentoCard>
      </BentoGrid>

      {/* CREATE / EDIT MENU ITEM SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('menuEditTitle') : t('menuCreateTitle')}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Locale Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.025]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('editingLocaleHint')}
            </span>
            <div className="flex items-center gap-1">
              {enabledLanguages.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setEditLocale(lang.code)}
                  className={cn(
                    'h-7 rounded-md px-2.5 font-mono text-xs uppercase transition-colors',
                    editLocale === lang.code
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-700 hover:bg-slate-100/80 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.1]'
                  )}
                >
                  {lang.code}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('menuFieldLabel')} ({editLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              value={draftLabel[editLocale] ?? ''}
              onChange={(e) =>
                setDraftLabel((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('menuFieldHref')} ({editLocale.toUpperCase()})
            </span>
            <AppInput
              type="text"
              value={draftHref[editLocale] ?? ''}
              onChange={(e) =>
                setDraftHref((prev) => ({ ...prev, [editLocale]: e.target.value }))
              }
              placeholder="/san-pham"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('menuFieldLocation')}
              </span>
              <AppSelect
                value={draftLocation}
                onChange={(e) =>
                  setDraftLocation(e.target.value as MenuNavItem['location'])
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="header">{t('menuLocHeader')}</option>
                <option value="footer">{t('menuLocFooter')}</option>
                <option value="quick">{t('menuLocQuick')}</option>
              </AppSelect>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('menuFieldLinkType')}
              </span>
              <AppSelect
                value={draftLinkType}
                onChange={(e) =>
                  setDraftLinkType(e.target.value as MenuNavItem['linkType'])
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="internal">{t('menuTypeInternal')}</option>
                <option value="category">{t('menuTypeCategory')}</option>
                <option value="external">{t('menuTypeExternal')}</option>
              </AppSelect>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('menuFieldParent')}
              </span>
              <AppSelect
                value={draftParentId}
                onChange={(e) => setDraftParentId(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="">{t('menuParentNone')}</option>
                {topLevelOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {resolveLocalized(opt.label, locale, defaultContentLocale)}
                  </option>
                ))}
              </AppSelect>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldSortOrder')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={draftSortOrder}
                onChange={(e) => setDraftSortOrder(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <div className="space-y-3 border-t border-slate-200/70 pt-3 dark:border-white/[0.06]">
            <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
              <span>{t('menuFieldNewTab')}</span>
              <AppInput
                type="checkbox"
                checked={draftNewTab}
                onChange={(e) => setDraftNewTab(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
              />
            </label>
            <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-200">
              <span>{t('fieldActiveState')}</span>
              <AppInput
                type="checkbox"
                checked={draftActive}
                onChange={(e) => setDraftActive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-indigo-600"
              />
            </label>
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={t('menuDeleteConfirm')}
        message={
          deleteTarget
            ? resolveLocalized(deleteTarget.label, locale, defaultContentLocale)
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
