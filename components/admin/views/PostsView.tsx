'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { CHROME_AI_ERROR_KEY_MAP, translateCmsContentHybrid } from '@/lib/hybridAi';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { cn } from '@/lib/utils';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { KanbanBoard, type KanbanColumnDef } from '@/components/tm-ui/KanbanBoard';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { RichTextEditor } from '@/components/tm-ui/RichTextEditor';
import { SavedViewsBar } from '@/components/tm-ui/SavedViewsBar';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import type { EditorEngine, GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import type { AuditLogItem, CategoryItem } from '../types';

export type PostFormatType =
  | 'standard'
  | 'gallery'
  | 'video'
  | 'audio'
  | 'quote'
  | 'link'
  | 'dynamic';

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
  quote?: { text?: LocalizedText; author?: string } | null;
  linkUrl?: string;
  tags?: string[];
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

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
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

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ContentPost['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [kanbanMovingId, setKanbanMovingId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<string>('updatedAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isSavingPost, setIsSavingPost] = useState(false);

  // Quick Preview Slideover
  const [previewPost, setPreviewPost] = useState<ContentPost | null>(null);

  // Full Editor Modal (multi-language)
  const [editorModalOpen, setEditorModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ContentPost | null>(null);
  const [editingLocale, setEditingLocale] = useState<string>(defaultContentLocale);
  const [draftTitle, setDraftTitle] = useState<LocalizedText>({});
  const [draftSlug, setDraftSlug] = useState<LocalizedText>({});
  const [draftExcerpt, setDraftExcerpt] = useState<LocalizedText>({});
  const [draftBody, setDraftBody] = useState<LocalizedText>({});
  const [draftCategory, setDraftCategory] = useState('Tin tức');
  const [draftFormat, setDraftFormat] = useState<PostFormatType>('standard');
  const [draftStatus, setDraftStatus] = useState<ContentPost['status']>('draft');
  const [draftEngine, setDraftEngine] = useState<EditorEngine>(defaultEditor);
  const [draftThumbnail, setDraftThumbnail] = useState('');
  const [draftGalleryText, setDraftGalleryText] = useState('');
  const [draftMediaUrl, setDraftMediaUrl] = useState('');
  const [draftQuoteText, setDraftQuoteText] = useState<LocalizedText>({});
  const [draftQuoteAuthor, setDraftQuoteAuthor] = useState('');
  const [draftLinkUrl, setDraftLinkUrl] = useState('');
  const [draftTagsText, setDraftTagsText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<ContentPost | null>(null);
  const [isTranslatingPost, setIsTranslatingPost] = useState(false);

  const lastCreateSignalRef = useRef<number>(0);
  const lastPreviewSeqRef = useRef<number>(0);

  const handleTranslatePost = async () => {
    if (isTranslatingPost) return;
    const sourceLocale: 'vi' | 'en' = editingLocale === 'en' ? 'en' : 'vi';
    const targetLocale: 'vi' | 'en' = sourceLocale === 'vi' ? 'en' : 'vi';
    const sourceTitle = (draftTitle[sourceLocale] ?? '').trim();
    const sourceExcerpt = (draftExcerpt[sourceLocale] ?? '').trim();
    const sourceBody = (draftBody[sourceLocale] ?? '').trim();
    if (!sourceTitle && !sourceExcerpt && !sourceBody) {
      showToast(t('aiTranslateEmptySource'));
      return;
    }

    setIsTranslatingPost(true);
    try {
      const res = await translateCmsContentHybrid({
        sourceLocale,
        targetLocale,
        title: sourceTitle,
        excerpt: sourceExcerpt,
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
      const { title, excerpt, bodyHtml } = res.data;
      if (title) {
        setDraftTitle((prev) => ({ ...prev, [targetLocale]: title }));
        setDraftSlug((prev) =>
          prev[targetLocale]?.trim() ? prev : { ...prev, [targetLocale]: slugify(title) }
        );
      }
      if (excerpt) {
        setDraftExcerpt((prev) => ({ ...prev, [targetLocale]: excerpt }));
      }
      if (bodyHtml) {
        setDraftBody((prev) => ({ ...prev, [targetLocale]: bodyHtml }));
      }
      setEditingLocale(targetLocale);
      showToast(`${t('aiTranslateSuccess')} (${res.providerLabel || 'AI'})`);
    } finally {
      setIsTranslatingPost(false);
    }
  };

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
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const openCreatePost = useCallback(() => {
    setEditingPost(null);
    setEditingLocale(defaultContentLocale);
    setDraftTitle({ [defaultContentLocale]: '' });
    setDraftSlug({ [defaultContentLocale]: '' });
    setDraftExcerpt({ [defaultContentLocale]: '' });
    setDraftBody({ [defaultContentLocale]: '' });
    setDraftCategory('Tin tức');
    setDraftFormat('standard');
    setDraftStatus('draft');
    setDraftEngine(defaultEditor);
    setDraftThumbnail('');
    setDraftGalleryText('');
    setDraftMediaUrl('');
    setDraftQuoteText({ [defaultContentLocale]: '' });
    setDraftQuoteAuthor('');
    setDraftLinkUrl('');
    setDraftTagsText('');
    setEditorModalOpen(true);
  }, [defaultContentLocale, defaultEditor]);

  const openEditPost = useCallback(
    (post: ContentPost, initialLocale?: string) => {
      setPreviewPost(null);
      setEditingPost(post);
      setEditingLocale(
        initialLocale ??
          (enabledLanguages.some((l) => l.code === locale) ? locale : defaultContentLocale)
      );
      setDraftTitle({ ...post.title });
      setDraftSlug({ ...post.slug });
      setDraftExcerpt({ ...(post.excerpt ?? {}) });
      setDraftBody({ ...post.body });
      setDraftCategory(post.category);
      setDraftFormat(post.format ?? 'standard');
      setDraftStatus(post.status);
      setDraftEngine(post.editorPreference);
      setDraftThumbnail(post.thumbnail ?? '');
      setDraftGalleryText((post.gallery ?? []).join('\n'));
      setDraftMediaUrl(post.media?.[0]?.url ?? '');
      setDraftQuoteText({ ...(post.quote?.text ?? {}) });
      setDraftQuoteAuthor(post.quote?.author ?? '');
      setDraftLinkUrl(post.linkUrl ?? '');
      setDraftTagsText((post.tags ?? []).join(', '));
      setEditorModalOpen(true);
    },
    [defaultContentLocale, enabledLanguages, locale]
  );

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

  const postCategoryNames = useMemo(() => {
    const names = categories
      .filter((c) => c.type === 'post')
      .map((c) => resolveLocalized(c.name, defaultContentLocale, defaultContentLocale))
      .filter(Boolean);
    const fallback = ['Khuyến mãi', 'Sản phẩm', 'Tin tức', 'Hướng dẫn'];
    const merged = names.length > 0 ? names : fallback;
    if (draftCategory && !merged.includes(draftCategory)) {
      return [...merged, draftCategory];
    }
    return merged;
  }, [categories, defaultContentLocale, draftCategory]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const handleSavePost = async () => {
    if (isSavingPost) return;
    const nextTitle: LocalizedText = { ...draftTitle };
    const nextSlug: LocalizedText = { ...draftSlug };
    const nextBody: LocalizedText = { ...draftBody };

    let wasUntitled = false;
    if (!Object.values(nextTitle).some((v) => v.trim())) {
      wasUntitled = true;
      nextTitle[defaultContentLocale] = t('postUntitledFallback');
    }

    for (const lang of enabledLanguages) {
      const ttl = nextTitle[lang.code]?.trim();
      const rawSlug = nextSlug[lang.code]?.trim().replace(/^\/+|\/+$/g, '') ?? '';
      if (rawSlug) {
        nextSlug[lang.code] = rawSlug;
      } else if (ttl) {
        const base = slugify(ttl);
        nextSlug[lang.code] =
          wasUntitled && !editingPost ? `${base}-${Date.now().toString(36).slice(-4)}` : base;
      }
    }

    const parsedGallery = draftGalleryText
      .split(/\r?\n/)
      .map((u) => u.trim())
      .filter(Boolean);
    const parsedTags = draftTagsText
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    const trimmedMedia = draftMediaUrl.trim();
    const parsedMedia = trimmedMedia
      ? [
          {
            type: (draftFormat === 'audio' ? 'audio' : 'video') as 'audio' | 'video',
            url: trimmedMedia,
            title: '',
          },
        ]
      : [];
    const hasQuote =
      Object.values(draftQuoteText).some((v) => v.trim()) || Boolean(draftQuoteAuthor.trim());

    const payload = {
      title: nextTitle,
      slug: nextSlug,
      excerpt: { ...draftExcerpt },
      body: nextBody,
      category: draftCategory.trim() || 'Tin tức',
      format: draftFormat,
      status: draftStatus,
      editorPreference: draftEngine,
      thumbnail: draftThumbnail.trim(),
      gallery: parsedGallery,
      media: parsedMedia,
      quote: hasQuote ? { text: { ...draftQuoteText }, author: draftQuoteAuthor.trim() } : null,
      linkUrl: draftLinkUrl.trim(),
      tags: parsedTags,
    };

    const resolvedTitle = resolveLocalized(nextTitle, locale, defaultContentLocale);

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
          onRecordAudit('content', t('editPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
          showToast(t('toastSavedPost'));
          setEditorModalOpen(false);
          return;
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        setPosts((prev) =>
          prev.map((p) => (p.id === editingPost.id ? { ...p, ...payload, updatedAt: todayStr } : p))
        );
        onRecordAudit('content', t('editPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
        showToast(t('toastSavedPost'));
        setEditorModalOpen(false);
      } else {
        if (dbConnected) {
          const res = await apiFetch('/api/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, author: authorName }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.item) {
            showToast(formatApiError(res.status, data?.error));
            return;
          }
          setPosts((prev) => [data.item, ...prev]);
          onRecordAudit('content', t('createPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
          showToast(t('toastCreatedPost'));
          setEditorModalOpen(false);
          return;
        }
        const now = new Date();
        const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
        const created: ContentPost = {
          id: `post-${Date.now()}`,
          ...payload,
          views: 0,
          updatedAt: todayStr,
          author: authorName,
        };
        setPosts((prev) => [created, ...prev]);
        onRecordAudit('content', t('createPost'), resolvedTitle, nextSlug[defaultContentLocale] ?? '');
        showToast(t('toastCreatedPost'));
        setEditorModalOpen(false);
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
    query: search,
    filters: postFilters,
    sortKey: serverPostSort,
    sortDir,
    accumulate: true,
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
    const q = search.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const inTitles = Object.values(p.title ?? {}).some((v) =>
        String(v ?? '').toLowerCase().includes(q)
      );
      const inSlugs = Object.values(p.slug ?? {}).some((v) =>
        String(v ?? '').toLowerCase().includes(q)
      );
      return inTitles || inSlugs || (p.category ?? '').toLowerCase().includes(q);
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
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {formatLabel[item.format ?? 'standard']}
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

  return (
    <Page
      title={t('contentTitle')}
      subtitle={t('contentSubtitle')}
      actions={contentActions}
      search={search}
      onSearchChange={setSearch}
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
          setSearch(next.search);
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
                setSearch('');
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
                        onClick={() => openEditPost(previewPost, lang.code)}
                        className="shrink-0 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
                      >
                        {t('actionEdit')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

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

      {/* MULTI-LANGUAGE CONTENT EDITOR MODAL */}
      <ResponsiveModal
        open={editorModalOpen}
        onClose={() => setEditorModalOpen(false)}
        title={editingPost ? t('editPost') : t('createPost')}
        description={t('editorModalDesc')}
        size="xl"
        footer={
          <>
            <Button
              variant="outline"
              size="lg"
              disabled={isSavingPost}
              onClick={() => setEditorModalOpen(false)}
            >
              {t('close')}
            </Button>
            <Button size="lg" disabled={isSavingPost} onClick={() => void handleSavePost()}>
              {isSavingPost ? t('postSaving') : t('savePost')}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.025]">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {t('editingLocaleHint')}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {enabledLanguages.map((lang) => {
                const hasValue = Boolean(draftTitle[lang.code]?.trim());
                const active = editingLocale === lang.code;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setEditingLocale(lang.code)}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-normal transition-colors',
                      active
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-700 hover:bg-slate-100 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/12'
                    )}
                  >
                    <span>{lang.nativeName}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {hasValue ? '✓' : '—'}
                    </span>
                  </button>
                );
              })}
              {(editingLocale === 'vi' || editingLocale === 'en') && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isTranslatingPost}
                  onClick={() => void handleTranslatePost()}
                  className="ml-1 border-indigo-200/80 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100/80 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
                >
                  {isTranslatingPost ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isTranslatingPost
                      ? t('aiTranslating')
                      : editingLocale === 'vi'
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
                {t('fieldTitle')} ({editingLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftTitle[editingLocale] ?? ''}
                onChange={(e) =>
                  setDraftTitle((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                }
                placeholder={t('fieldTitlePlaceholder')}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldSlug')} ({editingLocale.toUpperCase()})
              </span>
              <AppInput
                type="text"
                value={draftSlug[editingLocale] ?? ''}
                onChange={(e) =>
                  setDraftSlug((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                }
                placeholder={t('fieldSlugPlaceholder')}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldCategory')}
                </span>
                <AppSelect
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  {postCategoryNames.map((catName) => (
                    <option key={catName} value={catName}>
                      {catName}
                    </option>
                  ))}
                </AppSelect>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('postFieldFormat')}
                </span>
                <AppSelect
                  value={draftFormat}
                  onChange={(e) => setDraftFormat(e.target.value as PostFormatType)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="standard">{t('postFormatStandard')}</option>
                  <option value="gallery">{t('postFormatGallery')}</option>
                  <option value="video">{t('postFormatVideo')}</option>
                  <option value="audio">{t('postFormatAudio')}</option>
                  <option value="quote">{t('postFormatQuote')}</option>
                  <option value="link">{t('postFormatLink')}</option>
                  <option value="dynamic">{t('postFormatDynamic')}</option>
                </AppSelect>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('fieldStatus')}
                </span>
                <AppSelect
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value as ContentPost['status'])}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                >
                  <option value="draft">{t('statusDraft')}</option>
                  <option value="published">{t('statusPublished')}</option>
                  <option value="scheduled">{t('statusScheduled')}</option>
                </AppSelect>
              </label>
            </div>

            <label className="block sm:col-span-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('postFieldExcerpt')} ({editingLocale.toUpperCase()})
              </span>
              <AppTextarea
                rows={2}
                maxLength={500}
                value={draftExcerpt[editingLocale] ?? ''}
                onChange={(e) =>
                  setDraftExcerpt((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                }
                placeholder={t('postExcerptPlaceholder')}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('postFieldThumbnailUrl')}
              </span>
              <AppInput
                type="url"
                maxLength={500}
                value={draftThumbnail}
                onChange={(e) => setDraftThumbnail(e.target.value)}
                placeholder="https://.../cover.jpg"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('postFieldTags')}
              </span>
              <AppInput
                type="text"
                maxLength={300}
                value={draftTagsText}
                onChange={(e) => setDraftTagsText(e.target.value)}
                placeholder="tin-tuc, khuyen-mai, huong-dan"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            {draftFormat === 'gallery' && (
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('postFieldGalleryUrls')}
                </span>
                <AppTextarea
                  rows={3}
                  maxLength={2000}
                  value={draftGalleryText}
                  onChange={(e) => setDraftGalleryText(e.target.value)}
                  placeholder={'https://.../img1.jpg\nhttps://.../img2.jpg'}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}

            {(draftFormat === 'video' || draftFormat === 'audio') && (
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {draftFormat === 'video' ? 'URL Video (YouTube / MP4)' : 'URL Audio / Podcast'}
                </span>
                <AppInput
                  type="url"
                  maxLength={500}
                  value={draftMediaUrl}
                  onChange={(e) => setDraftMediaUrl(e.target.value)}
                  placeholder={
                    draftFormat === 'video'
                      ? 'https://www.youtube.com/watch?v=...'
                      : 'https://.../audio.mp3'
                  }
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}

            {draftFormat === 'quote' && (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('postFieldQuoteText')}
                  </span>
                  <AppInput
                    type="text"
                    maxLength={500}
                    value={draftQuoteText[editingLocale] ?? ''}
                    onChange={(e) =>
                      setDraftQuoteText((prev) => ({ ...prev, [editingLocale]: e.target.value }))
                    }
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('postFieldQuoteAuthor')}
                  </span>
                  <AppInput
                    type="text"
                    maxLength={120}
                    value={draftQuoteAuthor}
                    onChange={(e) => setDraftQuoteAuthor(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </label>
              </>
            )}

            {draftFormat === 'link' && (
              <label className="block sm:col-span-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('postFieldExternalLink')}
                </span>
                <AppInput
                  type="url"
                  maxLength={500}
                  value={draftLinkUrl}
                  onChange={(e) => setDraftLinkUrl(e.target.value)}
                  placeholder="https://example.com/resource"
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}
          </div>

          <RichTextEditor
            key={`${editingPost?.id ?? 'new'}-${editingLocale}`}
            value={draftBody[editingLocale] ?? ''}
            onChange={(html) => setDraftBody((prev) => ({ ...prev, [editingLocale]: html }))}
            engine={draftEngine}
            onEngineChange={setDraftEngine}
            allowEngineSwitch={allowEditorSwitch}
            contentLocale={editingLocale}
            onAiNotice={showToast}
          />
        </div>
      </ResponsiveModal>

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
