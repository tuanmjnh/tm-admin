'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCheck,
  ChevronDown,
  Download,
  FileJson,
  Filter,
  Plus,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import type { NotificationItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

const NOTI_PREFS_STORAGE_KEY = 'tm-admin-noti-prefs';

type CategoryPrefs = Record<NotificationItem['category'], boolean>;
type BrowserPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

const DEFAULT_CATEGORY_PREFS: CategoryPrefs = {
  order: true,
  inventory: true,
  finance: true,
  system: true,
};

function loadSavedCategoryPrefs(): CategoryPrefs {
  if (typeof window === 'undefined') return DEFAULT_CATEGORY_PREFS;
  try {
    const raw = window.localStorage.getItem(NOTI_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_CATEGORY_PREFS;
    const parsed = JSON.parse(raw) as Partial<CategoryPrefs>;
    return {
      order: parsed.order ?? true,
      inventory: parsed.inventory ?? true,
      finance: parsed.finance ?? true,
      system: parsed.system ?? true,
    };
  } catch {
    return DEFAULT_CATEGORY_PREFS;
  }
}

function readBrowserPermission(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

interface NotificationsViewProps {
  notifications: NotificationItem[];
  setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function NotificationsView({
  notifications,
  setNotifications: setParentNotifications,
  dbConnected,
  showToast,
}: NotificationsViewProps) {
  const { locale, t } = useI18n();
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationItem['category']>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  // Create internal announcement slideover
  const [createOpen, setCreateOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftMessage, setDraftMessage] = useState('');
  const [draftCategory, setDraftCategory] = useState<NotificationItem['category']>('system');
  const [draftSeverity, setDraftSeverity] = useState<NotificationItem['severity']>('info');

  // Preferences & Browser Web Push slideover
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [categoryPrefs, setCategoryPrefs] = useState<CategoryPrefs>(loadSavedCategoryPrefs);
  const [browserPermission, setBrowserPermission] =
    useState<BrowserPermissionState>(readBrowserPermission);
  const [pushServerState, setPushServerState] = useState<{
    checked: boolean;
    enabled: boolean;
  }>({ checked: false, enabled: false });

  useEffect(() => {
    if (!prefsOpen) return;
    let cancelled = false;
    async function loadPushReadiness() {
      try {
        const res = await apiFetch('/api/v1/public/push-config', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled) {
          setPushServerState({ checked: true, enabled: Boolean(data?.enabled) });
          setBrowserPermission(readBrowserPermission());
        }
      } catch {
        if (!cancelled) {
          setPushServerState({ checked: true, enabled: false });
        }
      }
    }
    void loadPushReadiness();
    return () => {
      cancelled = true;
    };
  }, [prefsOpen]);

  const toggleCategoryPref = (cat: NotificationItem['category']) => {
    setCategoryPrefs((prev) => {
      const next = { ...prev, [cat]: !prev[cat] };
      try {
        window.localStorage.setItem(NOTI_PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const handleRequestBrowserPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setBrowserPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
      showToast(
        result === 'granted' ? t('notifBrowserEnabled') : t('notifBrowserDenied')
      );
    } catch {
      showToast(t('notifPermissionError'));
    }
  };

  const handleSendTestBrowserAlert = () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    new Notification('TM-Admin', {
      body: t('notifTestBody'),
      icon: '/tenants/default/pwa-192.png',
    });
    showToast(t('notifTestSent'));
  };

  const categoryLabel: Record<NotificationItem['category'], string> = {
    order: t('notiCatOrder'),
    inventory: t('notiCatInventory'),
    finance: t('notiCatFinance'),
    system: t('notiCatSystem'),
  };

  const severityTone: Record<NotificationItem['severity'], StatusTone> = {
    info: 'info',
    success: 'success',
    warning: 'warning',
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (dbConnected) {
      void apiFetch('/api/notifications', { method: 'PATCH' });
    }
    showToast(t('toastMarkedAllRead'));
  };

  const handleToggleRead = async (item: NotificationItem) => {
    const nextRead = !item.read;
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: nextRead } : n))
    );
    if (dbConnected) {
      void apiFetch(`/api/notifications/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: nextRead }),
      });
    }
  };

  const { isRoot } = useAuth();
  const [deleteTarget, setDeleteTarget] = useState<NotificationItem | null>(null);

  const handleDelete = async (id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (dbConnected) {
      void apiFetch(`/api/notifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    showToast(t('toastDeletedNotice'));
  };

  const handleCreate = async () => {
    if (!draftTitle.trim()) return;
    const payload = {
      title: draftTitle.trim(),
      message: draftMessage.trim(),
      category: draftCategory,
      severity: draftSeverity,
      actor: 'Minh Tuấn',
    };

    if (dbConnected) {
      try {
        const res = await apiFetch('/api/notifications', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setNotifications((prev) => [data.item, ...prev]);
            showToast(t('toastCreatedNotice'));
            setCreateOpen(false);
            return;
          }
        }
      } catch {
        // Fall back locally
      }
    }

    setNotifications((prev) => [
      {
        id: `noti-${Date.now()}`,
        ...payload,
        read: false,
        createdAt: 'Vừa xong',
      },
      ...prev,
    ]);
    showToast(t('toastCreatedNotice'));
    setCreateOpen(false);
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const notificationFilters = useMemo(
    () => ({
      category: categoryFilter,
      read: unreadOnly ? 'false' : undefined,
    }),
    [categoryFilter, unreadOnly]
  );
  const paginatedNotifications = useServerPaginatedResource<NotificationItem>({
    endpoint: '/api/notifications',
    enabled: dbConnected,
    fallbackItems: notifications,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: notificationFilters,
    accumulate: true,
  });

  const notificationAutocomplete = useSearchAutocomplete<NotificationItem>({
    endpoint: '/api/notifications',
    enabled: dbConnected,
    query: search,
    submittedQuery: submittedSearch,
    filters: notificationFilters,
    limit: 8,
  });

  const { setItems: setPaginatedNotificationItems } = paginatedNotifications;
  const setNotifications: React.Dispatch<React.SetStateAction<NotificationItem[]>> = useCallback(
    (updater) => {
      setParentNotifications(updater);
      setPaginatedNotificationItems(updater);
    },
    [setParentNotifications, setPaginatedNotificationItems]
  );

  const filtered = useMemo(() => {
    if (dbConnected) {
      return paginatedNotifications.items.filter((n) => categoryPrefs[n.category]);
    }
    return notifications.filter((n) => {
      if (!categoryPrefs[n.category]) return false;
      if (unreadOnly && n.read) return false;
      if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
      return matchesSearch(search, n.title, n.message, n.actor);
    });
  }, [dbConnected, paginatedNotifications.items, notifications, search, categoryFilter, unreadOnly, categoryPrefs]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-notice',
        label: t('actionCreateNotice'),
        icon: Plus,
        primary: true,
        onSelect: () => {
          setDraftTitle('');
          setDraftMessage('');
          setDraftCategory('system');
          setDraftSeverity('info');
          setCreateOpen(true);
        },
      },
      {
        id: 'mark-all-read',
        label: t('actionMarkAllRead'),
        icon: CheckCheck,
        primary: true,
        tone: 'neutral',
        disabled: unreadCount === 0,
        onSelect: () => void handleMarkAllRead(),
      },
      {
        id: 'noti-prefs',
        label: t('notifActionPrefs'),
        icon: SlidersHorizontal,
        onSelect: () => setPrefsOpen(true),
      },
      {
        id: 'export-noti-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-notifications.csv',
            [t('fieldNoticeTitle'), t('fieldNoticeCategory'), t('fieldNoticeSeverity'), t('auditColActor'), t('colUpdated'), t('fieldNoticeMessage')],
            filtered.map((n) => [
              n.title,
              categoryLabel[n.category],
              n.severity,
              n.actor,
              n.createdAt,
              n.message,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-noti-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-notifications.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, unreadCount, dbConnected, filtered]
  );

  const filterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('notiCatAll'), onSelect: () => setCategoryFilter('all') },
      { id: 'order', label: t('notiCatOrder'), onSelect: () => setCategoryFilter('order') },
      {
        id: 'inventory',
        label: t('notiCatInventory'),
        onSelect: () => setCategoryFilter('inventory'),
      },
      { id: 'finance', label: t('notiCatFinance'), onSelect: () => setCategoryFilter('finance') },
      { id: 'system', label: t('notiCatSystem'), onSelect: () => setCategoryFilter('system') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const activeCatLabel =
    categoryFilter === 'all' ? t('notiCatAll') : categoryLabel[categoryFilter];

  const activeFilterCount = (categoryFilter !== 'all' ? 1 : 0) + (unreadOnly ? 1 : 0);

  const columns = useMemo<GridColumn<NotificationItem>[]>(
    () => [
      {
        key: 'title',
        label: t('fieldNoticeTitle'),
        render: (item) => (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {!item.read && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-indigo-600 dark:bg-indigo-400"
                  aria-hidden="true"
                />
              )}
              <p className="truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">
                {item.title}
              </p>
            </div>
            {item.message && (
              <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                {item.message}
              </p>
            )}
          </div>
        ),
      },
      {
        key: 'category',
        label: t('fieldNoticeCategory'),
        render: (item) => (
          <StatusBadge label={categoryLabel[item.category]} tone={severityTone[item.severity]} />
        ),
      },
      {
        key: 'actor',
        label: t('auditColActor'),
        render: (item) => (
          <span className="text-xs text-slate-600 dark:text-slate-300">{item.actor}</span>
        ),
      },
      {
        key: 'state',
        label: t('accountsColStatus'),
        render: (item) => (
          <StatusBadge
            label={item.read ? t('notiMarkRead') : t('notiUnreadOnly')}
            tone={item.read ? 'neutral' : 'accent'}
            dot={!item.read}
          />
        ),
      },
      {
        key: 'createdAt',
        label: t('colUpdated'),
        align: 'right',
        render: (item) => (
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {item.createdAt}
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const rowActionsFor = (item: NotificationItem): PageAction[] => [
    {
      id: 'toggle-read',
      label: item.read ? t('notiMarkUnread') : t('notiMarkRead'),
      icon: Check,
      onSelect: () => void handleToggleRead(item),
    },
    ...(isRoot
      ? [
          {
            id: 'delete',
            label: t('deleteConfirmBtn'),
            icon: Trash2,
            tone: 'danger' as const,
            onSelect: () => setDeleteTarget(item),
          },
        ]
      : []),
  ];

  return (
    <Page
      title={t('notificationsTitle')}
      subtitle={t('notificationsSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected ? notificationAutocomplete.loading : false}
      searchSuggestions={(dbConnected ? notificationAutocomplete.items : filtered).slice(0, 8).map((n) => ({
        id: n.id,
        label: n.title,
        sublabel: n.actor || undefined,
        value: n.title,
        meta: n.category,
      }))}
      searchPlaceholder={t('notificationsSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filterPopover
      activeFilterCount={activeFilterCount}
      onResetFilters={() => {
        setCategoryFilter('all');
        setUnreadOnly(false);
      }}
      filters={
        <div className="flex flex-col gap-2">
          <DropdownMenu
            actions={filterActions}
            align="left"
            sheetTitle={t('fieldNoticeCategory')}
            widthClass="w-44"
            trigger={({ toggle }) => (
              <button
                type="button"
                onClick={toggle}
                className="inline-flex h-8 w-full items-center justify-between gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200 whitespace-nowrap"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <span>{activeCatLabel}</span>
                </span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </button>
            )}
          />
          <button
            type="button"
            onClick={() => setUnreadOnly((u) => !u)}
            className={cn(
              'inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border px-3 text-xs font-normal transition-colors whitespace-nowrap',
              unreadOnly
                ? 'border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200'
                : 'border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
            )}
          >
            <span>
              {t('notiUnreadOnly')} ({unreadCount})
            </span>
          </button>
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {paginatedNotifications.total} {t('recordsCount')}
        </span>
      }
      loading={paginatedNotifications.loading}
      fill
    >
      <GridList
        items={filtered}
        columns={columns}
        viewMode={viewMode}
        loading={paginatedNotifications.loading && filtered.length === 0}
        scrollable
        hasMore={dbConnected && paginatedNotifications.hasMore}
        loadingMore={paginatedNotifications.loadingMore}
        onLoadMore={paginatedNotifications.loadMore}
        onRowClick={(item) => {
          if (!item.read) void handleToggleRead(item);
        }}
        rowActions={rowActionsFor}
        emptyTitle={t('notiEmpty')}
        renderCard={(item, actionsMenu) => (
          <div
            onClick={() => {
              if (!item.read) void handleToggleRead(item);
            }}
            className={cn(
              'glass-panel surface-solid flex h-full cursor-pointer flex-col justify-between gap-3 p-4 transition-colors hover:border-indigo-500/35',
              !item.read && 'border-indigo-500/30 bg-indigo-50/35 dark:bg-indigo-500/[0.05]'
            )}
          >
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  {!item.read && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full bg-indigo-600 dark:bg-indigo-400"
                      aria-hidden="true"
                    />
                  )}
                  <h3 className="truncate font-display text-xs font-medium text-slate-900 dark:text-slate-100">
                    {item.title}
                  </h3>
                </div>
                <div onClick={(e) => e.stopPropagation()}>{actionsMenu}</div>
              </div>
              {item.message && (
                <p className="line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.message}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
              <StatusBadge label={categoryLabel[item.category]} tone={severityTone[item.severity]} />
              <span className="font-mono tabular-nums">
                {item.actor} · {item.createdAt}
              </span>
            </div>
          </div>
        )}
      />

      <ResponsiveSlideover
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={t('createNoticeTitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftTitle.trim()}
              onClick={() => void handleCreate()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
            >
              {t('actionCreateNotice')}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldNoticeTitle')}
            </span>
            <AppInput
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldNoticeCategory')}
              </span>
              <AppSelect
                value={draftCategory}
                onChange={(e) =>
                  setDraftCategory(e.target.value as NotificationItem['category'])
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="system">{t('notiCatSystem')}</option>
                <option value="order">{t('notiCatOrder')}</option>
                <option value="inventory">{t('notiCatInventory')}</option>
                <option value="finance">{t('notiCatFinance')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldNoticeSeverity')}
              </span>
              <AppSelect
                value={draftSeverity}
                onChange={(e) =>
                  setDraftSeverity(e.target.value as NotificationItem['severity'])
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="info">{t('severityInfo')}</option>
                <option value="success">{t('severitySuccess')}</option>
                <option value="warning">{t('severityWarning')}</option>
              </AppSelect>
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldNoticeMessage')}
            </span>
            <AppTextarea
              rows={4}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ResponsiveSlideover
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title={t('notifPrefsTitle')}
        size="sm"
        footer={
          <button
            type="button"
            onClick={() => setPrefsOpen(false)}
            className="btn-glass-primary min-h-[40px] px-4"
          >
            {t('notifPrefsDone')}
          </button>
        }
      >
        <div className="space-y-6">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {t('notifPrefsCategoriesTitle')}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('notifPrefsCategoriesDesc')}
            </p>
            <div className="mt-3 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
              {(['order', 'inventory', 'finance', 'system'] as const).map((cat) => {
                const enabled = categoryPrefs[cat];
                return (
                  <label
                    key={cat}
                    className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {categoryLabel[cat]}
                    </span>
                    <AppInput
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleCategoryPref(cat)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200/80 pt-5 dark:border-white/10">
            <div className="flex items-center gap-2">
              <BellRing className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {t('notifPushSectionTitle')}
              </h3>
            </div>

            <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-xs dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">
                  {t('notifPushPermissionLabel')}
                </span>
                <StatusBadge
                  label={
                    browserPermission === 'granted'
                      ? t('notifPushPermGranted')
                      : browserPermission === 'denied'
                        ? t('notifPushPermBlocked')
                        : browserPermission === 'unsupported'
                          ? t('notifPushPermUnsupported')
                          : t('notifPushPermDefault')
                  }
                  tone={
                    browserPermission === 'granted'
                      ? 'success'
                      : browserPermission === 'denied'
                        ? 'danger'
                        : 'neutral'
                  }
                  dot
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-400">
                  {t('notifPushVapidLabel')}
                </span>
                <StatusBadge
                  label={
                    !pushServerState.checked
                      ? t('notifPushChecking')
                      : pushServerState.enabled
                        ? t('notifPushConfigured')
                        : t('notifPushNotConfigured')
                  }
                  tone={pushServerState.enabled ? 'success' : 'neutral'}
                  dot
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {browserPermission === 'default' && (
                <button
                  type="button"
                  onClick={() => void handleRequestBrowserPermission()}
                  className="btn-glass-primary min-h-[38px] gap-1.5 px-3.5"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>{t('notifPushEnableBtn')}</span>
                </button>
              )}
              {browserPermission === 'granted' && (
                <button
                  type="button"
                  onClick={handleSendTestBrowserAlert}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{t('notifPushTestBtn')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void handleDelete(deleteTarget.id);
        }}
        variant="danger"
        icon={Trash2}
        title={t('deleteConfirmBtn')}
        message={deleteTarget ? deleteTarget.title : ''}
        confirmLabel={t('deleteConfirmBtn')}
      />
    </Page>
  );
}
