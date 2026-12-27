'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchesSearch } from '@/lib/search';
import dynamic from 'next/dynamic';
import {
  Box,
  ChevronDown,
  Download,
  Edit3,
  Eye,
  FileJson,
  Filter,
  Globe,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { cn } from '@/lib/utils';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { KanbanBoard, type KanbanColumnDef } from '@/components/tm-ui/KanbanBoard';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SavedViewsBar } from '@/components/tm-ui/SavedViewsBar';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import { Button } from '@/components/ui/button';
import type { AuditLogItem, CategoryItem, ProductModel3DItem } from '../types';
import { PostFormWorkspace, type PostFormSubmitPayload } from './content/PostFormWorkspace';

const Model3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-xs text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading 3D...
    </div>
  ),
});

export type PostFormatType =
  | 'standard'
  | 'gallery'
  | 'video'
  | 'audio'
  | 'quote'
  | 'link'
  | 'dynamic'
  | '3d';

export interface ContentPost {
  id: string;
  title: LocalizedText;
  slug: LocalizedText;
  excerpt?: LocalizedText;
  body: LocalizedText;
  category: string;
  format?: PostFormatType;
  status: 'published' | 'draft' | 'scheduled';
  editorPreference: EditorEngine;
  thumbnail?: string;
  gallery?: string[];
  media?: Array<{ type: 'video' | 'audio' | 'iframe'; url: string; title?: string }>;
  model3d?: ProductModel3DItem | null;
  quote?: { text?: LocalizedText; author?: string } | null;
  linkUrl?: string;
  tags?: string[];
  seoTitle?: LocalizedText;
  seoDescription?: LocalizedText;
  seoKeywords?: string[];
  views: number;
  updatedAt: string;
  author: string;
}

interface PostsViewProps {
  posts: ContentPost[];
  setPosts: React.Dispatch<React.SetStateAction<ContentPost[]>>;
  categories: CategoryItem[];
  defaultEditor: EditorEngine;
  allowEditorSwitch: boolean;
  authorName: string;
  dbConnected: boolean;
  isLoadingList: boolean;
  onRefresh: () => void;
  createSignal?: number;
  previewRequest?: { post: ContentPost; seq: number } | null;
  onRecordAudit: (
    module: AuditLogItem['module'],
    action: string,
    summary: string,
    targetCode?: string,
    severity?: AuditLogItem['severity']
  ) => void;
  showToast: (msg: string) => void;
}

function parseDmyDateValue(raw?: string): number {
  if (!raw) return 0;
  const parts = raw.split('/');
  if (parts.length === 3) {
    const [dd, mm, yyyy] = parts.map((n) => Number.parseInt(n, 10));
    if (Number.isFinite(dd) && Number.isFinite(mm) && Number.isFinite(yyyy)) {
      return yyyy * 10000 + mm * 100 + dd;
    }
  }
  const ts = Date.parse(raw);
  return Number.isNaN(ts) ? 0 : ts;
}

export function PostsView({
  posts,
  setPosts: setParentPosts,
  categories,
  defaultEditor,
  allowEditorSwitch,
  authorName,
  dbConnected,
  isLoadingList,
  onRefresh,
  createSignal = 0,
  previewRequest = null,
  onRecordAudit,
  showToast,
}: PostsViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();

  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
    clear: clearSearch,
    apply: applySearch,
  } = useDeferredSearch('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentPost['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [kanbanMovingId, setKanbanMovingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isSavingPost, setIsSavingPost] = useState(false);

  // Quick Preview Slideover
  const [previewPost, setPreviewPost] = useState<ContentPost | null>(null);

  // Full-Page 2-Column Editor Workspace
  const [formOpen, setFormOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContentPost | null>(null);

  const lastCreateSignalRef = useRef<number>(0);
  const lastPreviewSeqRef = useRef<number>(0);

  const statusMeta = useMemo<Record<ContentPost['status'], { text: string; color: string }>>(
    () => ({
      published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
      draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
      scheduled: { text: t('statusScheduled'), color: 'text-amber-600 dark:text-amber-400' },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const formatLabel = useMemo<Record<PostFormatType, string>>(
    () => ({
      standard: t('postFormatStandard'),
      gallery: t('postFormatGallery'),
      video: t('postFormatVideo'),
      audio: t('postFormatAudio'),
      quote: t('postFormatQuote'),
      link: t('postFormatLink'),
      dynamic: t('postFormatDynamic'),
      '3d': t('postFormat3d'),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const openCreatePost = useCallback(() => {
    setEditingPost(null);
    setFormOpen(true);
  }, []);

  const openEditPost = useCallback((post: ContentPost) => {
    setPreviewPost(null);
    setEditingPost(post);
    setFormOpen(true);
  }, []);

  // React to external "Create Post" trigger from Dashboard or CommandPalette
  useEffect(() => {
    if (createSignal > 0 && createSignal !== lastCreateSignalRef.current) {
      lastCreateSignalRef.current = createSignal;
      const timer = window.setTimeout(() => openCreatePost(), 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [createSignal, openCreatePost]);

  // React to external "Preview Post" trigger from CommandPalette
  useEffect(() => {
    if (previewRequest && previewRequest.seq !== lastPreviewSeqRef.current) {
      lastPreviewSeqRef.current = previewRequest.seq;
      const target = previewRequest.post;
      const timer = window.setTimeout(() => setPreviewPost(target), 0);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [previewRequest]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleSavePost = async (payload: PostFormSubmitPayload) => {
    if (isSavingPost) return;
    const resolvedTitle = resolveLocalized(payload.title, locale, defaultContentLocale);

    const formatApiError = (status: number, rawError?: string) => {
      if (status === 409) {
        return t('postSlugConflictError');
      }
      if (rawError) return rawError;
      return t('postSaveServerError');
    };

    setIsSavingPost(true);
    try {
      if (editingPost) {
        if (dbConnected) {
          const res = await apiFetch(`/api/posts/${encodeURIComponent(editingPost.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.item) {
            showToast(formatApiError(res.status, data?.error));
            return;
          }
          setPosts((prev) => prev.map((p) => (p.id === editingPost.id ? data.item : p)));
          onRecordAudit(
            'content',
            t('editPost'),
            resolvedTitle,
            payload.slug[defaultContentLocale] ?? ''
          );
          showToast(t('toastSavedPost'));
          setFormOpen(false);
          return;
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        setPosts((prev) =>
          prev.map((p) => (p.id === editingPost.id ? { ...p, ...payload, updatedAt: todayStr } : p))
        );
        onRecordAudit(
          'content',
          t('editPost'),
          resolvedTitle,
          payload.slug[defaultContentLocale] ?? ''
        );
        showToast(t('toastSavedPost'));
        setFormOpen(false);
      } else {
        if (dbConnected) {
          const res = await apiFetch('/api/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.item) {
            showToast(formatApiError(res.status, data?.error));
            return;
          }
          setPosts((prev) => [data.item, ...prev]);
          onRecordAudit(
            'content',
            t('createPost'),
            resolvedTitle,
            payload.slug[defaultContentLocale] ?? ''
          );
          showToast(t('toastCreatedPost'));
          setFormOpen(false);
          return;
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        const created: ContentPost = {
          id: `post-${Date.now()}`,
          ...payload,
          views: 0,
          updatedAt: todayStr,
        };
        setPosts((prev) => [created, ...prev]);
        onRecordAudit(
          'content',
          t('createPost'),
          resolvedTitle,
          payload.slug[defaultContentLocale] ?? ''
        );
        showToast(t('toastCreatedPost'));
        setFormOpen(false);
      }
    } catch {
      showToast(t('postSaveNetworkError'));
    } finally {
      setIsSavingPost(false);
    }
  };

  const postFilters = useMemo(() => ({ status: statusFilter }), [statusFilter]);
  const serverPostSort = sortKey === 'views' || sortKey === 'updatedAt' ? sortKey : 'updatedAt';
  const paginatedPosts = useServerPaginatedResource<ContentPost>({
    endpoint: '/api/posts',
    enabled: dbConnected,
    fallbackItems: posts,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: postFilters,
    sortKey: serverPostSort,
    sortDir,
    accumulate: true,
  });

  const postAutocomplete = useSearchAutocomplete<ContentPost>({
    endpoint: '/api/posts',
    enabled: dbConnected,
    query: search,
    submittedQuery: submittedSearch,
    filters: postFilters,
    limit: 8,
  });

  const { setItems: setPaginatedPostItems } = paginatedPosts;
  const setPosts: React.Dispatch<React.SetStateAction<ContentPost[]>> = useCallback(
    (updater) => {
      setParentPosts(updater);
      setPaginatedPostItems(updater);
    },
    [setParentPosts, setPaginatedPostItems]
  );

  const filteredPosts = useMemo(() => {
    if (dbConnected) {
      if (sortKey === 'title') {
        const dir = sortDir === 'asc' ? 1 : -1;
        return [...paginatedPosts.items].sort((a, b) => {
          const ta = resolveLocalized(a.title ?? {}, locale, defaultContentLocale);
          const tb = resolveLocalized(b.title ?? {}, locale, defaultContentLocale);
          return ta.localeCompare(tb) * dir;
        });
      }
      return paginatedPosts.items;
    }
    const list = posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      return matchesSearch(
        search,
        ...Object.values(p.title ?? {}).map((v) => String(v ?? '')),
        ...Object.values(p.slug ?? {}).map((v) => String(v ?? '')),
        p.category
      );
    });

    return [...list].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'views') return ((a.views ?? 0) - (b.views ?? 0)) * dir;
      if (sortKey === 'title') {
        const ta = resolveLocalized(a.title ?? {}, locale, defaultContentLocale);
        const tb = resolveLocalized(b.title ?? {}, locale, defaultContentLocale);
        return ta.localeCompare(tb) * dir;
      }
      return (parseDmyDateValue(a.updatedAt) - parseDmyDateValue(b.updatedAt)) * dir;
    });
  }, [dbConnected, paginatedPosts.items, posts, search, statusFilter, sortKey, sortDir, locale, defaultContentLocale]);

  const contentActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-post',
        label: t('actionCreatePost'),
        icon: Plus,
        primary: true,
        onSelect: openCreatePost,
      },
      {
        id: 'refresh-posts',
        label: t('actionRefresh'),
        icon: RefreshCw,
        primary: true,
        tone: 'neutral',
        onSelect: onRefresh,
      },
      {
        id: 'bulk-clear',
        label: `${t('actionClearSelection')} (${selectedIds.length})`,
        icon: X,
        disabled: selectedIds.length === 0,
        onSelect: () => setSelectedIds([]),
      },
      {
        id: 'export-posts',
        label: t('actionExportList'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-articles.csv',
            [
              t('colTitle'),
              t('fieldSlug'),
              t('colCategory'),
              t('colStatus'),
              t('colEditor'),
              t('colViews'),
              t('colUpdated'),
            ],
            filteredPosts.map((p) => [
              resolveLocalized(p.title, locale, defaultContentLocale),
              resolveLocalized(p.slug, locale, defaultContentLocale),
              p.category,
              (statusMeta[p.status] ?? statusMeta.draft).text,
              p.editorPreference,
              p.views,
              p.updatedAt,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-posts-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-articles.json', {
            exportedAt: new Date().toISOString(),
            total: filteredPosts.length,
            items: filteredPosts,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, selectedIds.length, defaultEditor, defaultContentLocale, filteredPosts, openCreatePost, onRefresh]
  );

  const statusFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setStatusFilter('all') },
      { id: 'published', label: t('filterPublished'), onSelect: () => setStatusFilter('published') },
      { id: 'draft', label: t('filterDraft'), onSelect: () => setStatusFilter('draft') },
      { id: 'scheduled', label: t('filterScheduled'), onSelect: () => setStatusFilter('scheduled') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const activeFilterLabel =
    statusFilter === 'all'
      ? t('filterAll')
      : statusFilter === 'published'
        ? t('filterPublished')
        : statusFilter === 'draft'
          ? t('filterDraft')
          : t('filterScheduled');

  const columns: GridColumn<ContentPost>[] = [
    {
      key: 'title',
      label: t('colTitle'),
      sortable: true,
      render: (item) => {
        const displayTitle = resolveLocalized(item.title, locale, defaultContentLocale);
        const displaySlug = resolveLocalized(item.slug, locale, defaultContentLocale);
        const excerpt = resolveLocalized(item.excerpt ?? {}, locale, defaultContentLocale)
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        return (
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-[var(--tm-hairline)]">
              <SmartImage
                src={item.thumbnail}
                alt={displayTitle}
                preset="xs"
                fit="cover"
                showZoomHint={false}
                containerClassName="h-full w-full"
                fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
              />
            </div>
            <div className="min-w-0">
              <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                {displayTitle}
              </div>
              {displaySlug && (
                <div className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  /{displaySlug}
                </div>
              )}
              {excerpt && (
                <div className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500">
                  {excerpt}
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: 'format',
      label: t('colFormat'),
      widthClass: 'w-28',
      render: (item) => (
        <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
          {(item.format === '3d' || Boolean(item.model3d?.url)) && (
            <Box className="h-3 w-3 shrink-0 text-indigo-500" />
          )}
          <span>{formatLabel[item.format ?? 'standard']}</span>
        </span>
      ),
    },
    {
      key: 'category',
      label: t('colCategory'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">{item.category}</span>
      ),
    },
    {
      key: 'languages',
      label: t('colLanguages'),
      widthClass: 'w-32',
      render: (item) => {
        const filled = enabledLanguages.filter((l) => item.title[l.code]?.trim());
        return (
          <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            <span>{filled.map((l) => l.code.toUpperCase()).join(' · ')}</span>
            {filled.length < enabledLanguages.length && (
              <span className="text-amber-600 dark:text-amber-400">
                ({filled.length}/{enabledLanguages.length})
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-32',
      render: (item) => {
        const meta = statusMeta[item.status] ?? statusMeta.draft;
        return <span className={cn('text-xs font-medium', meta.color)}>{meta.text}</span>;
      },
    },
    {
      key: 'editor',
      label: t('colEditor'),
      widthClass: 'w-24',
      render: (item) => (
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {item.editorPreference === 'tiptap' ? 'TipTap' : 'TinyMCE'}
        </span>
      ),
    },
    {
      key: 'views',
      label: t('colViews'),
      align: 'right',
      sortable: true,
      widthClass: 'w-24',
      render: (item) => (
        <span className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200">
          {(item.views ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
        </span>
      ),
    },
    {
      key: 'updatedAt',
      label: t('colUpdated'),
      align: 'right',
      sortable: true,
      widthClass: 'w-28',
      render: (item) => (
        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
          {item.updatedAt}
        </span>
      ),
    },
  ];

  if (formOpen) {
    return (
      <PostFormWorkspace
        initialPost={editingPost}
        categories={categories}
        defaultEditor={defaultEditor}
        allowEditorSwitch={allowEditorSwitch}
        defaultAuthor={authorName}
        saving={isSavingPost}
        onCancel={() => setFormOpen(false)}
        onSubmit={handleSavePost}
        showToast={showToast}
      />
    );
  }

  return (
    <Page
      title={t('contentTitle')}
      subtitle={t('contentSubtitle')}
      actions={contentActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={dbConnected ? postAutocomplete.loading : false}
      searchSuggestions={(dbConnected ? postAutocomplete.items : filteredPosts).slice(0, 8).map((p) => {
        const title = resolveLocalized(p.title, locale, defaultContentLocale) || p.id;
        return {
          id: p.id,
          label: title,
          sublabel: p.category || undefined,
          value: title,
        };
      })}
      searchPlaceholder={t('contentSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      allowKanban
      totalCount={paginatedPosts.total}
      loading={isLoadingList || paginatedPosts.loading}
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
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200/90 bg-white/85 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8"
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
          {paginatedPosts.total} {t('recordsCount')}
          {selectedIds.length > 0 ? ` · ${t('selectedCount')} ${selectedIds.length}` : ''}
          {enabledLanguages.length > 0
            ? ` · ${enabledLanguages.map((l) => l.code.toUpperCase()).join('/')}`
            : ''}
        </span>
      }
      footerRight={
        viewMode === 'kanban' ? (
          <ServerPaginationBar
            page={paginatedPosts.page}
            limit={paginatedPosts.limit}
            total={paginatedPosts.total}
            totalPages={paginatedPosts.totalPages}
            loading={paginatedPosts.loading}
            onPageChange={paginatedPosts.setPage}
            onLimitChange={paginatedPosts.setLimit}
          />
        ) : undefined
      }
      fill={viewMode !== 'kanban'}
    >
      <SavedViewsBar
        storageKey="posts"
        currentState={{ search, statusFilter, viewMode }}
        onApplyView={(next) => {
          applySearch(next.search);
          setStatusFilter(next.statusFilter as 'all' | ContentPost['status']);
          setViewMode(next.viewMode);
        }}
        builtinPresets={[
          {
            id: 'default-list',
            label: t('savedViewAllDefault'),
            state: { search: '', statusFilter: 'all', viewMode: 'list' },
          },
          {
            id: 'drafts',
            label: t('filterDraft'),
            state: { search: '', statusFilter: 'draft', viewMode: 'list' },
          },
          {
            id: 'kanban-editorial',
            label: t('viewKanban'),
            state: { search: '', statusFilter: 'all', viewMode: 'kanban' },
          },
        ]}
        onToast={showToast}
      />

      {viewMode === 'kanban' ? (
        <KanbanBoard<ContentPost, ContentPost['status']>
          items={filteredPosts}
          loading={isLoadingList || paginatedPosts.loading}
          movingId={kanbanMovingId}
          getColumnId={(item) => item.status}
          onMoveItem={async (item, nextStatus) => {
            const prevStatus = item.status;
            if (prevStatus === nextStatus) return;
            setKanbanMovingId(item.id);
            setPosts((prev) =>
              prev.map((p) => (p.id === item.id ? { ...p, status: nextStatus } : p))
            );
            if (dbConnected) {
              try {
                const res = await apiFetch(`/api/posts/${encodeURIComponent(item.id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ status: nextStatus }),
                });
                if (!res.ok) {
                  setPosts((prev) =>
                    prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p))
                  );
                  showToast(t('postStatusUpdateError'));
                  setKanbanMovingId(null);
                  return;
                }
                const data = await res.json().catch(() => null);
                if (data?.item) {
                  setPosts((prev) => prev.map((p) => (p.id === item.id ? data.item : p)));
                }
              } catch {
                setPosts((prev) =>
                  prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p))
                );
                showToast(t('postStatusNetworkError'));
                setKanbanMovingId(null);
                return;
              }
            }
            showToast(t('toastUpdatedStatus'));
            setKanbanMovingId(null);
          }}
          onCardClick={(item) => setPreviewPost(item)}
          columns={
            [
              { id: 'draft', title: t('filterDraft'), tone: 'neutral' },
              { id: 'scheduled', title: t('filterScheduled'), tone: 'warning' },
              { id: 'published', title: t('filterPublished'), tone: 'success' },
            ] satisfies KanbanColumnDef<ContentPost, ContentPost['status']>[]
          }
          renderCard={(item) => {
            const displayTitle = resolveLocalized(item.title ?? {}, locale, defaultContentLocale);
            return (
              <div className="space-y-1.5">
                <p className="line-clamp-2 text-xs font-medium text-slate-900 dark:text-slate-100">
                  {displayTitle}
                </p>
                <div className="flex items-center justify-between border-t border-[var(--tm-hairline)] pt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">{item.category}</span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {(item.views ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')} {t('viewsUnit')}
                  </span>
                </div>
              </div>
            );
          }}
        />
      ) : (
      <GridList
        items={filteredPosts}
        columns={columns}
        viewMode={viewMode}
        loading={(isLoadingList || paginatedPosts.loading) && filteredPosts.length === 0}
        scrollable
        hasMore={dbConnected && paginatedPosts.hasMore}
        loadingMore={paginatedPosts.loadingMore}
        onLoadMore={paginatedPosts.loadMore}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        sortKey={sortKey}
        sortDir={sortDir}
        onSort={handleSort}
        onRowClick={(item) => setPreviewPost(item)}
        rowActions={(item) => [
          {
            id: 'preview',
            label: t('postQuickView'),
            icon: Eye,
            onSelect: () => setPreviewPost(item),
          },
          {
            id: 'edit',
            label: t('actionEdit'),
            icon: Edit3,
            onSelect: () => openEditPost(item),
          },
          {
            id: 'toggle-publish',
            label: item.status === 'published' ? t('actionMoveToDraft') : t('actionPublishNow'),
            icon: Globe,
            onSelect: () => {
              const prevStatus = item.status;
              const nextStatus = item.status === 'published' ? 'draft' : 'published';
              setPosts((prev) =>
                prev.map((p) => (p.id === item.id ? { ...p, status: nextStatus } : p))
              );
              if (dbConnected) {
                void apiFetch(`/api/posts/${encodeURIComponent(item.id)}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ status: nextStatus }),
                })
                  .then(async (res) => {
                    if (!res.ok) {
                      setPosts((prev) =>
                        prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p))
                      );
                      showToast(t('postStatusUpdateError'));
                      return;
                    }
                    const data = await res.json().catch(() => null);
                    if (data?.item) {
                      setPosts((prev) => prev.map((p) => (p.id === item.id ? data.item : p)));
                    }
                    showToast(t('toastUpdatedStatus'));
                  })
                  .catch(() => {
                    setPosts((prev) =>
                      prev.map((p) => (p.id === item.id ? { ...p, status: prevStatus } : p))
                    );
                    showToast(t('postStatusNetworkError'));
                  });
              } else {
                showToast(t('toastUpdatedStatus'));
              }
            },
          },
          {
            id: 'delete',
            label: t('actionDeletePost'),
            icon: Trash2,
            tone: 'danger',
            onSelect: () => setDeleteTarget(item),
          },
        ]}
        renderCard={(item, actionsMenu) => {
          const displayTitle = resolveLocalized(item.title ?? {}, locale, defaultContentLocale);
          const displaySlug = resolveLocalized(item.slug ?? {}, locale, defaultContentLocale);
          const excerpt = resolveLocalized(item.excerpt ?? {}, locale, defaultContentLocale)
            .replace(/<[^>]*>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          const filled = enabledLanguages.filter((l) => item.title?.[l.code]?.trim());
          const meta = statusMeta[item.status] ?? statusMeta.draft;
          const tags = (item.tags ?? []).filter(Boolean).slice(0, 3);
          return (
            <article className="glass-panel flex h-full flex-col justify-between p-4 transition-colors hover:border-indigo-500/35">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewPost(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[var(--tm-hairline)]">
                    <SmartImage
                      src={item.thumbnail}
                      alt={displayTitle}
                      preset="xs"
                      fit="cover"
                      showZoomHint={false}
                      containerClassName="h-full w-full"
                      fallbackIcon={<ImageIcon className="h-4 w-4 text-slate-400" />}
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display line-clamp-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {displayTitle}
                    </h3>
                    {displaySlug && (
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        /{displaySlug}
                      </p>
                    )}
                    {excerpt && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {excerpt}
                      </p>
                    )}
                  </div>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>

              {tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-slate-200/80 px-2 py-0.5 text-[10px] text-slate-500 dark:border-white/10 dark:text-slate-400"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5 text-xs text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className={cn('font-medium', meta.color)}>{meta.text}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatLabel[item.format ?? 'standard']}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[11px]">
                    {filled.map((l) => l.code.toUpperCase()).join('/')}
                  </span>
                </div>
                <span className="font-mono tabular-nums">
                  {(item.views ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}{' '}
                  {t('viewsUnit')} · {item.updatedAt}
                </span>
              </div>
            </article>
          );
        }}
        emptyTitle={posts.length === 0 ? t('postEmptyTitle') : undefined}
        emptyDescription={posts.length === 0 ? t('postEmptyDesc') : undefined}
        emptyAction={
          posts.length === 0 && !search.trim() && statusFilter === 'all' ? (
            <Button size="md" onClick={openCreatePost}>
              <Plus className="h-3.5 w-3.5" />
              <span>{t('actionCreatePost')}</span>
            </Button>
          ) : (
            <Button
              size="md"
              onClick={() => {
                clearSearch();
                setStatusFilter('all');
              }}
            >
              {t('resetFilters')}
            </Button>
          )
        }
      />
      )}

      {/* QUICK PREVIEW SLIDEOVER */}
      <ResponsiveSlideover
        open={Boolean(previewPost)}
        onClose={() => setPreviewPost(null)}
        title={
          previewPost ? resolveLocalized(previewPost.title, locale, defaultContentLocale) : ''
        }
        description={
          previewPost
            ? `${previewPost.category} · ${(statusMeta[previewPost.status] ?? statusMeta.draft).text} · ${previewPost.updatedAt}`
            : undefined
        }
        size="md"
        footer={
          previewPost && (
            <>
              <Button variant="outline" size="lg" onClick={() => setPreviewPost(null)}>
                {t('close')}
              </Button>
              <Button size="lg" onClick={() => openEditPost(previewPost)}>
                <Edit3 className="h-3.5 w-3.5" />
                <span>{t('actionEdit')}</span>
              </Button>
            </>
          )
        }
      >
        {previewPost && (
          <div className="space-y-5">
            <div>
              <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('colLanguages')}
              </h4>
              <div className="mt-2 divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
                {enabledLanguages.map((lang) => {
                  const titleVal = previewPost.title[lang.code]?.trim();
                  const slugVal = previewPost.slug[lang.code]?.trim();
                  return (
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
                          {titleVal || t('missingTranslationHint')}
                        </p>
                        {slugVal && (
                          <p className="truncate font-mono text-[11px] text-slate-400">
                            /{slugVal}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditPost(previewPost)}
                        className="shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
                      >
                        {t('actionEdit')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {previewPost.model3d?.url && (
              <div>
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Box className="h-3.5 w-3.5 text-indigo-500" />
                  <span>{t('contentModel3dHeading')}</span>
                </h4>
                <Model3DPreview
                  url={previewPost.model3d.url}
                  posterUrl={previewPost.model3d.posterUrl || previewPost.thumbnail}
                  usdzUrl={previewPost.model3d.usdzUrl}
                  autoRotate={previewPost.model3d.autoRotate}
                  cameraControls={previewPost.model3d.cameraControls}
                  autoPlayAnimation={previewPost.model3d.autoPlayAnimation}
                  className="h-64 w-full"
                />
              </div>
            )}

            <div>
              <h4 className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('fieldContent')} ({locale.toUpperCase()})
              </h4>
              <div
                className="tm-editor-prose rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 text-sm text-slate-700 dark:border-white/10 dark:bg-white/[0.02] dark:text-slate-200"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRichHtml(
                    resolveLocalized(
                      previewPost.body,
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

      {/* Delete Confirm Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const deletedPost = deleteTarget;
          const targetId = deleteTarget.id;
          const deletedTitle = resolveLocalized(deleteTarget.title ?? {}, locale, defaultContentLocale);
          setPosts((prev) => prev.filter((p) => p.id !== targetId));
          setSelectedIds((prev) => prev.filter((id) => id !== targetId));
          setDeleteTarget(null);
          if (dbConnected) {
            void apiFetch(`/api/posts/${encodeURIComponent(targetId)}`, {
              method: 'DELETE',
            })
              .then((res) => {
                if (!res.ok) {
                  setPosts((prev) => [deletedPost, ...prev]);
                  showToast(t('postDeleteServerError'));
                  return;
                }
                onRecordAudit('content', t('actionDeletePost'), deletedTitle, targetId, 'warning');
                showToast(t('toastDeletedPost'));
              })
              .catch(() => {
                setPosts((prev) => [deletedPost, ...prev]);
                showToast(t('postDeleteNetworkError'));
              });
          } else {
            onRecordAudit('content', t('actionDeletePost'), deletedTitle, targetId, 'warning');
            showToast(t('toastDeletedPost'));
          }
        }}
        title={t('deleteConfirmTitle')}
        message={
          deleteTarget
            ? `${resolveLocalized(deleteTarget.title ?? {}, locale, defaultContentLocale)}`
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
