'use client';

import React, { useMemo, useState } from 'react';
import { matchesSearch } from '@/lib/search';
import { ChevronDown, Download, Eye, FileJson, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import type { AuditLogItem } from '../types';

interface AuditLogViewProps {
  logs: AuditLogItem[];
  dbConnected?: boolean;
  showToast: (msg: string) => void;
}

export function AuditLogView({ logs, dbConnected = false, showToast }: AuditLogViewProps) {
  const { locale, t } = useI18n();
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [moduleFilter, setModuleFilter] = useState<'all' | AuditLogItem['module']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [detailLog, setDetailLog] = useState<AuditLogItem | null>(null);

  const moduleLabel: Record<AuditLogItem['module'], string> = {
    orders: t('auditModOrders'),
    products: t('auditModProducts'),
    finance: t('auditModFinance'),
    content: t('auditModContent'),
    menus: t('auditModMenus'),
    staff: t('auditModStaff'),
    accounts: t('navAccounts'),
    inquiries: t('navInquiries'),
    settings: t('auditModSettings'),
    data: t('auditModData'),
  };

  const severityMeta: Record<AuditLogItem['severity'], { text: string; color: string }> = {
    info: { text: t('auditSevInfo'), color: 'text-slate-600 dark:text-slate-300' },
    warning: { text: t('auditSevWarning'), color: 'text-amber-600 dark:text-amber-400' },
    critical: { text: t('auditSevCritical'), color: 'text-rose-600 dark:text-rose-400' },
  };

  const auditFilters = useMemo(() => ({ module: moduleFilter }), [moduleFilter]);
  const paginatedLogs = useServerPaginatedResource<AuditLogItem>({
    endpoint: '/api/audit',
    enabled: dbConnected,
    fallbackItems: logs,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: auditFilters,
    accumulate: true,
  });

  const auditAutocomplete = useSearchAutocomplete<AuditLogItem>({
    endpoint: '/api/audit',
    enabled: dbConnected,
    query: search,
    submittedQuery: submittedSearch,
    filters: auditFilters,
    limit: 8,
  });

  const filteredLogs = useMemo(() => {
    if (dbConnected) return paginatedLogs.items;
    return logs.filter((l) => {
      if (moduleFilter !== 'all' && l.module !== moduleFilter) return false;
      if (!search.trim()) return true;
      const actorStr =
        typeof l.actor === 'string'
          ? l.actor
          : typeof l.actor === 'object' && l.actor !== null
            ? String((l.actor as { name?: string; email?: string }).name ?? (l.actor as { email?: string }).email ?? '')
            : '';
      return matchesSearch(
        search,
        String(l.action ?? ''),
        String(l.summary ?? ''),
        actorStr,
        String(l.targetCode ?? '')
      );
    });
  }, [dbConnected, paginatedLogs.items, logs, search, moduleFilter]);

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-activity-log.csv',
      [
        t('auditColTime'),
        t('auditColModule'),
        t('auditColAction'),
        t('auditColTarget'),
        t('auditColActor'),
        t('fieldNoticeMessage'),
      ],
      filteredLogs.map((l) => [
        l.createdAt,
        moduleLabel[l.module],
        l.action,
        l.targetCode,
        l.actor,
        l.summary,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-activity-log.json', {
      exportedAt: new Date().toISOString(),
      total: filteredLogs.length,
      items: filteredLogs,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'export-audit-csv',
        label: t('actionExportCsv'),
        icon: Download,
        primary: true,
        onSelect: handleExportCsv,
      },
      {
        id: 'export-audit-json',
        label: t('actionExportJson'),
        icon: FileJson,
        primary: true,
        tone: 'neutral',
        onSelect: handleExportJson,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filteredLogs]
  );

  const moduleFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('auditModAll'), onSelect: () => setModuleFilter('all') },
      { id: 'orders', label: t('auditModOrders'), onSelect: () => setModuleFilter('orders') },
      { id: 'products', label: t('auditModProducts'), onSelect: () => setModuleFilter('products') },
      { id: 'finance', label: t('auditModFinance'), onSelect: () => setModuleFilter('finance') },
      { id: 'content', label: t('auditModContent'), onSelect: () => setModuleFilter('content') },
      { id: 'menus', label: t('auditModMenus'), onSelect: () => setModuleFilter('menus') },
      { id: 'staff', label: t('auditModStaff'), onSelect: () => setModuleFilter('staff') },
      { id: 'settings', label: t('auditModSettings'), onSelect: () => setModuleFilter('settings') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const activeModuleLabel =
    moduleFilter === 'all' ? t('auditModAll') : moduleLabel[moduleFilter];

  const columns: GridColumn<AuditLogItem>[] = [
    {
      key: 'action',
      label: t('auditColAction'),
      render: (item) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900 dark:text-slate-100">{item.action}</p>
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
            {item.summary}
          </p>
        </div>
      ),
    },
    {
      key: 'module',
      label: t('auditColModule'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {moduleLabel[item.module]}
        </span>
      ),
    },
    {
      key: 'target',
      label: t('auditColTarget'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
          {item.targetCode || '—'}
        </span>
      ),
    },
    {
      key: 'actor',
      label: t('auditColActor'),
      widthClass: 'w-36',
      render: (item) => (
        <span className="text-xs text-slate-700 dark:text-slate-200">{item.actor}</span>
      ),
    },
    {
      key: 'time',
      label: t('auditColTime'),
      align: 'right',
      widthClass: 'w-40',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {item.createdAt}
        </span>
      ),
    },
  ];

  return (
    <Page
      title={t('auditTitle')}
      subtitle={t('auditSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected ? auditAutocomplete.loading : false}
      searchSuggestions={(dbConnected ? auditAutocomplete.items : filteredLogs).slice(0, 8).map((log) => ({
        id: log.id,
        label: log.summary,
        sublabel: [log.actor, log.targetCode].filter(Boolean).join(' · '),
        value: log.targetCode || log.actor || log.summary,
        meta: log.module,
      }))}
      searchPlaceholder={t('auditSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={moduleFilterActions}
          align="left"
          sheetTitle={t('auditColModule')}
          widthClass="w-48"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>{activeModuleLabel}</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {paginatedLogs.total} {t('recordsCount')}
        </span>
      }
      loading={paginatedLogs.loading}
      fill
    >
      <GridList
        items={filteredLogs}
        columns={columns}
        viewMode={viewMode}
        loading={paginatedLogs.loading && filteredLogs.length === 0}
        scrollable
        hasMore={dbConnected && paginatedLogs.hasMore}
        loadingMore={paginatedLogs.loadingMore}
        onLoadMore={paginatedLogs.loadMore}
        onRowClick={(item) => setDetailLog(item)}
        rowActions={(item) => [
          {
            id: 'view',
            label: t('auditDetailTitle'),
            icon: Eye,
            onSelect: () => setDetailLog(item),
          },
        ]}
        renderCard={(item, actionsMenu) => (
          <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => setDetailLog(item)}
                className="min-w-0 flex-1 text-left"
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {item.action}
                </p>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {item.summary}
                </p>
              </button>
              <div className="shrink-0">{actionsMenu}</div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
              <span>
                {moduleLabel[item.module]} · {item.actor}
              </span>
              <span className="font-mono tabular-nums">{item.createdAt}</span>
            </div>
          </article>
        )}
      />

      <ResponsiveSlideover
        open={Boolean(detailLog)}
        onClose={() => setDetailLog(null)}
        title={t('auditDetailTitle')}
        description={detailLog?.createdAt}
        size="sm"
      >
        {detailLog && (
          <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
            <div className="py-3">
              <p className="text-slate-400">{t('auditColAction')}</p>
              <p className="mt-1 font-medium text-slate-900 dark:text-slate-100">
                {detailLog.action}
              </p>
            </div>
            <div className="py-3">
              <p className="text-slate-400">{t('fieldNoticeMessage')}</p>
              <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200">
                {detailLog.summary}
              </p>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-400">{t('auditColModule')}</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {moduleLabel[detailLog.module]}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-400">{t('auditColTarget')}</span>
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {detailLog.targetCode || '—'}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-400">{t('auditColActor')}</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {detailLog.actor}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-400">{t('fieldNoticeSeverity')}</span>
              <span className={cn('font-medium', severityMeta[detailLog.severity].color)}>
                {severityMeta[detailLog.severity].text}
              </span>
            </div>
          </div>
        )}
      </ResponsiveSlideover>
    </Page>
  );
}
