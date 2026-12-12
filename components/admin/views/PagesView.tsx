'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Globe,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { CHROME_AI_ERROR_KEY_MAP, translateCmsContentHybrid } from '@/lib/hybridAi';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { slugifyText, type StaticPageItem } from '../types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface PagesViewProps {
  pages: StaticPageItem[];
  setPages: React.Dispatch<React.SetStateAction<StaticPageItem[]>>;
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

  // Full Editor Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StaticPageItem | null>(null);
  const [editLocale, setEditLocale] = useState<string>(defaultContentLocale);
  const [draftTitle, setDraftTitle] = useState<LocalizedText>({});
  const [draftSlug, setDraftSlug] = useState<LocalizedText>({});
  const [draftBody, setDraftBody] = useState<LocalizedText>({});
  const [draftSeoTitle, setDraftSeoTitle] = useState<LocalizedText>({});
  const [draftSeoDesc, setDraftSeoDesc] = useState<LocalizedText>({});
  const [draftTemplate, setDraftTemplate] = useState<StaticPageItem['template']>('standard');
  const [draftStatus, setDraftStatus] = useState<StaticPageItem['status']>('draft');
  const [draftEngine, setDraftEngine] = useState<EditorEngine>(defaultEditor);
  const [draftSitemap, setDraftSitemap] = useState<boolean>(true);
  const [deleteTarget, setDeleteTarget] = useState<StaticPageItem | null>(null);
  const [isTranslatingPage, setIsTranslatingPage] = useState(false);

  const handleTranslatePage = async () => {
    if (isTranslatingPage) return;
    const sourceLocale: 'vi' | 'en' = editLocale === 'en' ? 'en' : 'vi';
    const targetLocale: 'vi' | 'en' = sourceLocale === 'vi' ? 'en' : 'vi';
    const sourceTitle = (draftTitle[sourceLocale] ?? '').trim();
    const sourceBody = (draftBody[sourceLocale] ?? '').trim();
    const sourceSeoTitle = (draftSeoTitle[sourceLocale] ?? '').trim();
    const sourceSeoDesc = (draftSeoDesc[sourceLocale] ?? '').trim();

    if (!sourceTitle && !sourceBody && !sourceSeoTitle && !sourceSeoDesc) {
      showToast(t('aiTranslateEmptySource'));
      return;
    }

    setIsTranslatingPage(true);
    try {
      const res = await translateCmsContentHybrid({
        sourceLocale,
        targetLocale,
        title: sourceTitle,
        seoTitle: sourceSeoTitle,
        seoDescription: sourceSeoDesc,
        bodyHtml: sourceBody,
      });
      if (!res.ok || !res.data) {
        const errMsg =
          res.error ||
          (res.chromeErrorCode ? t(CHROME_AI_ERROR_KEY_MAP[res.chromeErrorCode]) : '') ||
          t('aiTranslateFailed');
        showToast(errMsg);
        return;
      }
      const { title, seoTitle, seoDescription, bodyHtml } = res.data;
      if (title) {
        setDraftTitle((prev) => ({ ...prev, [targetLocale]: title }));
        setDraftSlug((prev) =>
          prev[targetLocale]?.trim() ? prev : { ...prev, [targetLocale]: slugifyText(title) }
        );
      }
      if (bodyHtml) {
        setDraftBody((prev) => ({ ...prev, [targetLocale]: bodyHtml }));
      }
      if (seoTitle) {
        setDraftSeoTitle((prev) => ({ ...prev, [targetLocale]: seoTitle }));
      }
      if (seoDescription) {
        setDraftSeoDesc((prev) => ({ ...prev, [targetLocale]: seoDescription }));
      }
      setEditLocale(targetLocale);
      showToast(`${t('aiTranslateSuccess')} (${res.providerLabel || 'AI'})`);
    } finally {
      setIsTranslatingPage(false);
    }
  };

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
    const q = search.trim().toLowerCase();
    return pages.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const inTitle = Object.values(p.title).some((v) => v.toLowerCase().includes(q));
      const inSlug = Object.values(p.slug).some((v) => v.toLowerCase().includes(q));
      return inTitle || inSlug || templateLabel[p.template].toLowerCase().includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages, search, statusFilter, locale]);

  const openCreate = () => {
    setEditing(null);
    setEditLocale(defaultContentLocale);
    setDraftTitle({ [defaultContentLocale]: '' });
    setDraftSlug({ [defaultContentLocale]: '' });
    setDraftBody({ [defaultContentLocale]: '' });
    setDraftSeoTitle({ [defaultContentLocale]: '' });
    setDraftSeoDesc({ [defaultContentLocale]: '' });
    setDraftTemplate('standard');
    setDraftStatus('draft');
    setDraftEngine(defaultEditor);
    setDraftSitemap(true);
    setModalOpen(true);
  };

  const openEdit = (item: StaticPageItem, initialLocale?: string) => {
    setPreviewPage(null);
    setEditing(item);
    setEditLocale(
      initialLocale ??
        (enabledLanguages.some((l) => l.code === locale) ? locale : defaultContentLocale)
    );
    setDraftTitle({ ...item.title });
    setDraftSlug({ ...item.slug });
    setDraftBody({ ...item.body });
    setDraftSeoTitle({ ...item.seoTitle });
    setDraftSeoDesc({ ...item.seoDescription });
    setDraftTemplate(item.template);
    setDraftStatus(item.status);
    setDraftEngine(item.editorPreference);
    setDraftSitemap(item.showInSitemap);
    setModalOpen(true);
  };

  const handleSavePage = async () => {
    const nextTitle: LocalizedText = { ...draftTitle };
    const nextSlug: LocalizedText = { ...draftSlug };
    const nextBody: LocalizedText = { ...draftBody };
    const nextSeoTitle: LocalizedText = { ...draftSeoTitle };
    const nextSeoDesc: LocalizedText = { ...draftSeoDesc };

    if (!Object.values(nextTitle).some((v) => v.trim())) {
      nextTitle[defaultContentLocale] = t('pageUntitledFallback');
    }

    for (const lang of enabledLanguages) {
      const ttl = nextTitle[lang.code]?.trim();
      if (ttl && !nextSlug[lang.code]?.trim()) {
        nextSlug[lang.code] = slugifyText(ttl);
      }
      if (ttl && !nextSeoTitle[lang.code]?.trim()) {
        nextSeoTitle[lang.code] = ttl;
      }
    }

    const payload = {
      title: nextTitle,
      slug: nextSlug,
      body: nextBody,
      seoTitle: nextSeoTitle,
      seoDescription: nextSeoDesc,
      template: draftTemplate,
      status: draftStatus,
      editorPreference: draftEngine,
      showInSitemap: draftSitemap,
    };

    const resolvedTitle = resolveLocalized(nextTitle, locale, defaultContentLocale);
    const primarySlug = nextSlug[defaultContentLocale] ?? '';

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
              setModalOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setPages((prev) =>
        prev.map((p) =>
          p.id === editing.id ? { ...p, ...payload, updatedAt: '25/11/2026' } : p
        )
      );
      onRecordAudit?.(t('pagesEditTitle'), resolvedTitle, primarySlug);
      showToast(t('toastSavedPage'));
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
              setModalOpen(false);
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: StaticPageItem = {
        id: `page-${Date.now()}`,
        ...payload,
        author: 'Minh Tuấn',
        updatedAt: '25/11/2026',
      };
      setPages((prev) => [created, ...prev]);
      onRecordAudit?.(t('pagesCreateTitle'), resolvedTitle, primarySlug);
      showToast(t('toastSavedPage'));
    }
    setModalOpen(false);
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
        const displayTitle = resolveLocalized(item.title, locale, defaultContentLocale);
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
      widthClass: 'w-36',
      render: (item) => (
        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <span>{templateLabel[item.template]}</span>
          {item.showInSitemap && (
            <span className="rounded-full border border-emerald-200/80 bg-emerald-50/70 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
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

  const currentSeoTitlePreview =
    draftSeoTitle[editLocale]?.trim() ||
    draftTitle[editLocale]?.trim() ||
    t('pageSeoTitleFallback');

  const currentSeoSlugPreview =
    draftSlug[editLocale]?.trim() || slugifyText(draftTitle[editLocale] ?? '') || 'trang-moi';

  const currentSeoDescPreview =
    draftSeoDesc[editLocale]?.trim() ||
    t('pageSeoDescFallback');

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
          const displayTitle = resolveLocalized(item.title, locale, defaultContentLocale);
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
        title={
          previewPage
            ? resolveLocalized(previewPage.title, locale, defaultContentLocale)
            : ''
        }
        description={
          previewPage
            ? `${templateLabel[previewPage.template]} · ${statusMeta[previewPage.status].text} · ${previewPage.updatedAt}`
            : undefined
        }
        size="md"
        footer={
          previewPage && (
            <>
              <button
                type="button"
                onClick={() => setPreviewPage(null)}
                className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
              >
                {t('close')}
              </button>
              <button
                type="button"
                onClick={() => openEdit(previewPage)}
                className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('actionEdit')}</span>
              </button>
            </>
          )
        }
      >
        {previewPage && (
          <div className="space-y-5">
            {/* Search Result Preview */}
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.025]">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Search className="h-3.5 w-3.5" />
                <span>{t('pagesSeoPreview')}</span>
              </p>
              <p className="mt-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                sentuan.vn/{resolveLocalized(previewPage.slug, locale, defaultContentLocale)}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                {resolveLocalized(
                  previewPage.seoTitle,
                  locale,
                  defaultContentLocale,
                  resolveLocalized(previewPage.title, locale, defaultContentLocale)
                )}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                {resolveLocalized(previewPage.seoDescription, locale, defaultContentLocale) || '—'}
              </p>
            </div>

            {/* Translation Coverage */}
            <div>
              <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('colLanguages')}
              </h4>
              <div className="mt-2 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {enabledLanguages.map((lang) => (
                  <div
                    key={lang.code}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {lang.nativeName}{' '}
                        <span className="font-mono text-[11px] font-normal text-slate-400">
                          ({lang.code})
                        </span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {previewPage.title[lang.code]?.trim() || t('missingTranslationHint')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(previewPage, lang.code)}
                      className="shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
                    >
                      {t('actionEdit')}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Sanitized Content Preview */}
            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('fieldContent')} ({locale.toUpperCase()})
              </h4>
              <div
                className="tm-editor-prose rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-200"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRichHtml(
                    resolveLocalized(
                      previewPage.body,
                      locale,
                      defaultContentLocale,
                      `<p>${t('missingTranslationHint')}</p>`
                    )
                  ),
                }}
              />
            </div>
          </div>
        )}
      </ResponsiveSlideover>

      {/* MULTI-LANGUAGE PAGE & SEO EDITOR MODAL */}
      <ResponsiveModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('pagesEditTitle') : t('pagesCreateTitle')}
        description={t('pagesModalDesc')}
        size="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('close')}
            </button>
            <button
              type="button"
              onClick={() => void handleSavePage()}
              className="btn-glass-primary min-h-[40px] px-4"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Dynamic Language Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.025]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('editingLocaleHint')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {enabledLanguages.map((lang) => {
                const hasVal = Boolean(draftTitle[lang.code]?.trim());
                const active = editLocale === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setEditLocale(lang.code)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-normal transition-colors',
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/12'
                    )}
                  >
                    <span>{lang.nativeName}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {hasVal ? '✓' : '—'}
                    </span>
                  </button>
                );
              })}
              {(editLocale === 'vi' || editLocale === 'en') && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isTranslatingPage}
                  onClick={() => void handleTranslatePage()}
                  className="ml-1 border-indigo-200/80 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100/80 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
                >
                  {isTranslatingPage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isTranslatingPage
                      ? t('aiTranslating')
                      : editLocale === 'vi'
                        ? t('aiTranslateToEn')
                        : t('aiTranslateToVi')}
                  </span>
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldTitle')} ({editLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftTitle[editLocale] ?? ''}
                onChange={(e) =>
                  setDraftTitle((prev) => ({ ...prev, [editLocale]: e.target.value }))
                }
                placeholder={t('fieldTitlePlaceholder')}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldSlug')} ({editLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftSlug[editLocale] ?? ''}
                onChange={(e) =>
                  setDraftSlug((prev) => ({ ...prev, [editLocale]: e.target.value }))
                }
                placeholder="gioi-thieu"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('pagesColTemplate')}
                </span>
                <AppSelect
                  value={draftTemplate}
                  onChange={(e) =>
                    setDraftTemplate(e.target.value as StaticPageItem['template'])
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="standard">{t('pagesTplStandard')}</option>
                  <option value="landing">{t('pagesTplLanding')}</option>
                  <option value="policy">{t('pagesTplPolicy')}</option>
                  <option value="contact">{t('pagesTplContact')}</option>
                </AppSelect>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldStatus')}
                </span>
                <AppSelect
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as StaticPageItem['status'])}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="draft">{t('statusDraft')}</option>
                  <option value="published">{t('statusPublished')}</option>
                </AppSelect>
              </label>
            </div>
          </div>

          <RichTextEditor
            key={editLocale}
            value={draftBody[editLocale] ?? ''}
            onChange={(html) =>
              setDraftBody((prev) => ({ ...prev, [editLocale]: html }))
            }
            engine={draftEngine}
            onEngineChange={setDraftEngine}
            allowEngineSwitch={allowEditorSwitch}
            contentLocale={editLocale}
            onAiNotice={showToast}
          />

          {/* SEO Metadata Section */}
          <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 dark:border-white/10 dark:bg-white/[0.02]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {t('pagesSeoSection')} ({editLocale.toUpperCase()})
              </h4>
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <AppInput
                  type="checkbox"
                  checked={draftSitemap}
                  onChange={(e) => setDraftSitemap(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                <span>{t('pagesShowInSitemap')}</span>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="space-y-3">
                <label className="block">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {t('pagesFieldSeoTitle')}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {(draftSeoTitle[editLocale] ?? '').length}/65
                    </span>
                  </div>
                  <AppInput
                    type="text"
                    value={draftSeoTitle[editLocale] ?? ''}
                    onChange={(e) =>
                      setDraftSeoTitle((prev) => ({ ...prev, [editLocale]: e.target.value }))
                    }
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {t('pagesFieldSeoDesc')}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {(draftSeoDesc[editLocale] ?? '').length}/160
                    </span>
                  </div>
                  <AppTextarea
                    rows={2}
                    value={draftSeoDesc[editLocale] ?? ''}
                    onChange={(e) =>
                      setDraftSeoDesc((prev) => ({ ...prev, [editLocale]: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="flex flex-col justify-center rounded-lg border border-slate-200/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#0d1017]">
                <span className="text-[11px] font-medium text-slate-400">
                  {t('pagesSeoPreview')}
                </span>
                <span className="mt-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                  sentuan.vn/{currentSeoSlugPreview}
                </span>
                <span className="mt-0.5 line-clamp-1 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                  {currentSeoTitlePreview}
                </span>
                <span className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                  {currentSeoDescPreview}
                </span>
              </div>
            </div>
          </div>
        </div>
      </ResponsiveModal>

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
