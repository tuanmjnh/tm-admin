'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Globe,
  Plus,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import {
  buildCompanyLegalTokens,
  resolveLegalTokens,
  type CompanyTokenSource,
} from '@/lib/legalPlaceholders';
import { Button } from '@/components/ui/button';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import type { StaticPageItem } from '../types';
import { PageDetailPreview } from './content/PageDetailPreview';
import { PageFormWorkspace, type PageFormSubmitPayload } from './content/PageFormWorkspace';

interface PagesViewProps {
  pages: StaticPageItem[];
  setPages: React.Dispatch<React.SetStateAction<StaticPageItem[]>>;
  company?: CompanyTokenSource | null;
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onRecordAudit?: (
    action: string,
    summary: string,
    targetCode?: string,
    severity?: 'info' | 'warning' | 'critical'
  ) => void;
}

export function PagesView({
  pages,
  setPages,
  company,
  defaultEditor,
  allowEditorSwitch,
  dbConnected,
  showToast,
  onRecordAudit,
}: PagesViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | StaticPageItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [previewPage, setPreviewPage] = useState<StaticPageItem | null>(null);

  const legalTokens = useMemo(
    () =>
      company
        ? buildCompanyLegalTokens(company, locale, defaultContentLocale, {
            brandName: company.brandName?.trim() || '',
            email: company.email?.trim() || '',
          })
        : null,
    [company, locale, defaultContentLocale]
  );

  const resolvePageTitle = (item: StaticPageItem) => {
    const raw = resolveLocalized(item.title, locale, defaultContentLocale);
    return legalTokens ? resolveLegalTokens(raw, legalTokens) : raw;
  };

  // Full-Page 2-Column Workspace Editor
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StaticPageItem | null>(null);
  const [savingPage, setSavingPage] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StaticPageItem | null>(null);

  const templateLabel: Record<StaticPageItem['template'], string> = {
    standard: t('pagesTplStandard'),
    landing: t('pagesTplLanding'),
    policy: t('pagesTplPolicy'),
    contact: t('pagesTplContact'),
  };

  const statusMeta: Record<StaticPageItem['status'], { text: string; color: string }> = {
    published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
    draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
  };

  const filteredPages = useMemo(() => {
    return pages.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      return matchesSearch(
        search,
        ...Object.values(p.title),
        ...Object.values(p.slug),
        templateLabel[p.template]
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, search, statusFilter, locale]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (item: StaticPageItem) => {
    setPreviewPage(null);
    setEditing(item);
    setFormOpen(true);
  };

  const handleSavePage = async (payload: PageFormSubmitPayload) => {
    if (savingPage) return;
    setSavingPage(true);
    const resolvedTitle = resolveLocalized(payload.title, locale, defaultContentLocale);
    const primarySlug = payload.slug[defaultContentLocale] ?? '';

    try {
      if (editing) {
        if (dbConnected) {
          try {
            const res = await apiFetch(`/api/pages/${encodeURIComponent(editing.id)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
            });
            if (res.ok) {
              const data = await res.json();
              if (data?.item) {
                setPages((prev) => prev.map((p) => (p.id === editing.id ? data.item : p)));
                onRecordAudit?.(t('pagesEditTitle'), resolvedTitle, primarySlug);
                showToast(t('toastSavedPage'));
                setFormOpen(false);
                return;
              }
            }
          } catch {
            // Fall through
          }
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        setPages((prev) =>
          prev.map((p) =>
            p.id === editing.id ? { ...p, ...payload, updatedAt: todayStr } : p
          )
        );
        onRecordAudit?.(t('pagesEditTitle'), resolvedTitle, primarySlug);
        showToast(t('toastSavedPage'));
        setFormOpen(false);
      } else {
        if (dbConnected) {
          try {
            const res = await apiFetch('/api/pages', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...payload, author: 'Minh Tuấn' }),
            });
            if (res.ok) {
              const data = await res.json();
              if (data?.item) {
                setPages((prev) => [data.item, ...prev]);
                onRecordAudit?.(t('pagesCreateTitle'), resolvedTitle, primarySlug);
                showToast(t('toastSavedPage'));
                setFormOpen(false);
                return;
              }
            }
          } catch {
            // Fall through
          }
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        const created: StaticPageItem = {
          id: `page-${Date.now()}`,
          ...payload,
          author: 'Minh Tuấn',
          updatedAt: todayStr,
        };
        setPages((prev) => [created, ...prev]);
        onRecordAudit?.(t('pagesCreateTitle'), resolvedTitle, primarySlug);
        showToast(t('toastSavedPage'));
        setFormOpen(false);
      }
    } finally {
      setSavingPage(false);
    }
  };

  const handleToggleStatus = (item: StaticPageItem) => {
    const nextStatus = item.status === 'published' ? 'draft' : 'published';
    setPages((prev) => prev.map((p) => (p.id === item.id ? { ...p, status: nextStatus } : p)));
    if (dbConnected) {
      void apiFetch(`/api/pages/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
    }
    showToast(t('toastUpdatedStatus'));
  };

  const handleExportCsv = () => {
    downloadCsv(
      'tm-admin-static-pages.csv',
      [
        t('colTitle'),
        t('fieldSlug'),
        t('pagesColTemplate'),
        t('colStatus'),
        t('pagesFieldSeoTitle'),
        t('colUpdated'),
      ],
      filteredPages.map((p) => [
        resolveLocalized(p.title, locale, defaultContentLocale),
        resolveLocalized(p.slug, locale, defaultContentLocale),
        templateLabel[p.template],
        statusMeta[p.status].text,
        resolveLocalized(p.seoTitle, locale, defaultContentLocale),
        p.updatedAt,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const handleExportJson = () => {
    downloadJson('tm-admin-static-pages.json', {
      exportedAt: new Date().toISOString(),
      total: filteredPages.length,
      items: filteredPages,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-page',
        label: t('actionCreatePage'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
      {
        id: 'export-pages',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: handleExportCsv,
      },
      {
        id: 'export-pages-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: handleExportJson,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filteredPages, defaultEditor, defaultContentLocale]
  );

  const statusFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'published', label: t('filterPublished'), onSelect: () => setStatusFilter('published') },
      { id: 'draft', label: t('filterDraft'), onSelect: () => setStatusFilter('draft') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<StaticPageItem>[] = [
    {
      key: 'title',
      label: t('colTitle'),
      render: (item) => {
        const displayTitle = resolvePageTitle(item);
        const displaySlug = resolveLocalized(item.slug, locale, defaultContentLocale);
        return (
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900 dark:text-slate-100">
              {displayTitle}
            </div>
            {displaySlug && (
              <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                /{displaySlug}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'template',
      label: t('pagesColTemplate'),
      widthClass: 'w-52',
      render: (item) => (
        <div className="flex flex-nowrap items-center gap-1.5 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
          <span className="truncate">{templateLabel[item.template]}</span>
          {item.showInSitemap && (
            <span className="shrink-0 rounded-md border border-emerald-200/80 bg-emerald-50/70 px-1.5 py-0.5 text-[10px] font-medium leading-none text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
              {t('pagesSitemapBadge')}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'author',
      label: t('colAuthor'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="truncate text-xs text-slate-600 dark:text-slate-300">
          {item.author || '—'}
        </span>
      ),
    },
    {
      key: 'languages',
      label: t('colLanguages'),
      widthClass: 'w-28',
      render: (item) => {
        const filled = enabledLanguages.filter((l) => item.title[l.code]?.trim());
        return (
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {filled.map((l) => l.code.toUpperCase()).join(' · ')}
          </span>
        );
      },
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-28',
      render: (item) => (
        <span className={cn('text-xs font-medium', statusMeta[item.status].color)}>
          {statusMeta[item.status].text}
        </span>
      ),
    },
    {
      key: 'updatedAt',
      label: t('colUpdated'),
      align: 'right',
      widthClass: 'w-28',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {item.updatedAt}
        </span>
      ),
    },
  ];

  const activeFilterLabel =
    statusFilter === 'all' ? t('filterAll') : statusMeta[statusFilter].text;

  if (formOpen) {
    return (
      <PageFormWorkspace
        initialPage={editing}
        defaultEditor={defaultEditor}
        allowEditorSwitch={allowEditorSwitch}
        saving={savingPage}
        onCancel={() => setFormOpen(false)}
        onSubmit={handleSavePage}
        showToast={showToast}
      />
    );
  }

  return (
    <Page
      title={t('pagesTitle')}
      subtitle={t('pagesSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('pagesSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={statusFilterActions}
          align="left"
          sheetTitle={t('colStatus')}
          widthClass="w-44"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {t('colStatus')}: {activeFilterLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filteredPages.length} / {pages.length} {t('recordsCount')}
        </span>
      }
      fill
    >
      <GridList
        items={filteredPages}
        scrollable
        columns={columns}
        viewMode={viewMode}
        onRowClick={(item) => setPreviewPage(item)}
        rowActions={(item) => [
          {
            id: 'preview',
            label: t('pageQuickViewSeo'),
            icon: Eye,
            onSelect: () => setPreviewPage(item),
          },
          {
            id: 'edit',
            label: t('actionEdit'),
            icon: Edit3,
            onSelect: () => openEdit(item),
          },
          {
            id: 'toggle',
            label: item.status === 'published' ? t('actionMoveToDraft') : t('actionPublishNow'),
            icon: Globe,
            onSelect: () => handleToggleStatus(item),
          },
          {
            id: 'delete',
            label: t('actionDelete'),
            icon: Trash2,
            tone: 'danger',
            onSelect: () => setDeleteTarget(item),
          },
        ]}
        renderCard={(item, actionsMenu) => {
          const displayTitle = resolvePageTitle(item);
          const displaySlug = resolveLocalized(item.slug, locale, defaultContentLocale);
          return (
            <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewPage(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <h3 className="font-display line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {displayTitle}
                  </h3>
                  {displaySlug && (
                    <p className="mt-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      /{displaySlug}
                    </p>
                  )}
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                <span className={cn('font-medium', statusMeta[item.status].color)}>
                  {statusMeta[item.status].text} · {templateLabel[item.template]}
                  {item.showInSitemap && ` · ${t('pagesSitemapBadge')}`}
                </span>
                <span className="font-mono tabular-nums">{item.updatedAt}</span>
              </div>
              <div className="mt-1.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                {t('colAuthor')}: {item.author || '—'}
              </div>
            </article>
          );
        }}
      />

      {/* QUICK PREVIEW & SEO SLIDEOVER */}
      <ResponsiveSlideover
        open={Boolean(previewPage)}
        onClose={() => setPreviewPage(null)}
        title={previewPage ? resolvePageTitle(previewPage) : ''}
        description={
          previewPage
            ? `${templateLabel[previewPage.template]} · ${statusMeta[previewPage.status].text} · ${previewPage.updatedAt}`
            : undefined
        }
        size="lg"
        footer={
          previewPage && (
            <>
              <Button variant="outline" size="md" onClick={() => setPreviewPage(null)}>
                {t('close')}
              </Button>
              <Button size="md" onClick={() => openEdit(previewPage)}>
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('actionEdit')}</span>
              </Button>
            </>
          )
        }
      >
        {previewPage && (
          <PageDetailPreview
            key={previewPage.id}
            page={previewPage}
            company={company}
            templateLabel={templateLabel}
            statusMeta={statusMeta}
            onEdit={openEdit}
          />
        )}
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const targetId = deleteTarget.id;
          const deletedTitle = resolveLocalized(deleteTarget.title, locale, defaultContentLocale);
          setPages((prev) => prev.filter((p) => p.id !== targetId));
          if (dbConnected) {
            void apiFetch(`/api/pages/${encodeURIComponent(targetId)}`, {
              method: 'DELETE',
            });
          }
          onRecordAudit?.(t('actionDelete'), deletedTitle, targetId, 'warning');
          showToast(t('toastDeletedPage'));
          setDeleteTarget(null);
        }}
        title={t('pagesDeleteConfirm')}
        message={
          deleteTarget
            ? resolveLocalized(deleteTarget.title, locale, defaultContentLocale)
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
