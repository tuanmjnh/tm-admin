'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Archive,
  Box,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Database,
  Edit3,
  Expand,
  ExternalLink,
  Eye,
  FileJson,
  FileText,
  Film,
  Filter,
  HardDrive,
  Link2,
  Loader2,
  Music,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import type { ImagePreset, LightboxImageItem } from '@/lib/imageUrl';
import { useServerPaginatedResource } from '@/components/admin/useServerPaginatedResource';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ImageLightbox } from '@/components/tm-ui/ImageLightbox';
import { Page } from '@/components/tm-ui/Page';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import type {
  MediaAssetItem,
  MediaAssetUsageItem,
  MediaFolderKey,
  MediaProviderKey,
  MediaProviderStatusDTO,
  MediaResourceTypeKey,
} from '../types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

const LazyModel3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex aspect-[16/10] w-full items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-[#0e1118]">
      <Loader2 className="h-5 w-5 animate-spin text-indigo-500" />
    </div>
  ),
});

interface AiMetadataSuggestion {
  title: string;
  alt: { vi: string; en: string };
  caption: { vi: string; en: string };
  tags: string[];
  folder: MediaFolderKey;
  seoDescription: { vi: string; en: string };
  providerKey: string;
  model: string;
}

interface MediaViewProps {
  assets: MediaAssetItem[];
  setAssets: React.Dispatch<React.SetStateAction<MediaAssetItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
  onOpenProviders?: () => void;
}

const PROVIDER_TONE: Record<MediaProviderKey, StatusTone> = {
  local: 'success',
  link: 'info',
  cloudinary: 'accent',
  s3: 'warning',
  external: 'neutral',
};

function MediaThumbnail({
  src,
  alt,
  resourceType,
  format,
  preset = 'card',
  className,
}: {
  src: string;
  alt: string;
  resourceType?: MediaAssetItem['resourceType'];
  format?: string;
  preset?: ImagePreset;
  className?: string;
}) {
  if (resourceType === 'model3d') {
    const label = (format || '3D').toUpperCase();
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-indigo-950/80 text-indigo-200">
        <Box className="h-7 w-7 text-indigo-300" />
        <span className="font-mono text-[10px] uppercase">{label}</span>
      </div>
    );
  }
  if (resourceType === 'document') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-500 dark:bg-white/[0.04] dark:text-slate-400">
        <FileText className="h-7 w-7" />
        <span className="font-mono text-[10px] uppercase">PDF</span>
      </div>
    );
  }
  if (resourceType === 'video') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-900/85 text-slate-200">
        <Film className="h-7 w-7" />
        <span className="font-mono text-[10px] uppercase">VIDEO</span>
      </div>
    );
  }
  if (resourceType === 'audio') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-indigo-950/60 text-indigo-200">
        <Music className="h-7 w-7" />
        <span className="font-mono text-[10px] uppercase">AUDIO</span>
      </div>
    );
  }
  return (
    <SmartImage
      src={src}
      alt={alt}
      preset={preset}
      fit="cover"
      containerClassName="h-full w-full"
      className={cn(
        'transition-transform duration-300 group-hover:scale-[1.03]',
        className
      )}
    />
  );
}

export function MediaView({
  assets,
  setAssets: setParentAssets,
  dbConnected,
  showToast,
  onOpenProviders,
}: MediaViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();

  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<'all' | MediaProviderKey | 'favorite'>('all');
  const [folderFilter, setFolderFilter] = useState<'all' | MediaFolderKey>('all');
  const [resourceTypeFilter, setResourceTypeFilter] = useState<'all' | MediaResourceTypeKey>('all');
  const [usageFilter, setUsageFilter] = useState<'all' | 'used' | 'orphan'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [providers, setProviders] = useState<MediaProviderStatusDTO[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  // Verified AI capabilities for Media Center (never guessed on client)
  const [aiCanAssistMetadata, setAiCanAssistMetadata] = useState(false);

  const mediaFilters = useMemo(
    () => ({
      folder: folderFilter !== 'all' ? folderFilter : undefined,
      provider:
        providerFilter !== 'all' && providerFilter !== 'favorite' ? providerFilter : undefined,
      favorite: providerFilter === 'favorite' ? 'true' : undefined,
      resourceType: resourceTypeFilter !== 'all' ? resourceTypeFilter : undefined,
      usage: usageFilter !== 'all' ? usageFilter : undefined,
    }),
    [folderFilter, providerFilter, resourceTypeFilter, usageFilter]
  );

  const paginatedMedia = useServerPaginatedResource<MediaAssetItem>({
    endpoint: '/api/media',
    enabled: dbConnected,
    fallbackItems: assets,
    query: search,
    filters: mediaFilters,
    defaultLimit: 50,
  });

  const setPaginatedMediaItems = paginatedMedia.setItems;
  const setAssets = useCallback<React.Dispatch<React.SetStateAction<MediaAssetItem[]>>>(
    (updater) => {
      setParentAssets(updater);
      setPaginatedMediaItems(updater);
    },
    [setParentAssets, setPaginatedMediaItems]
  );

  // Create / Edit Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [createTab, setCreateTab] = useState<'upload' | 'link'>('upload');
  const [linkBatchMode, setLinkBatchMode] = useState(false);
  const [editing, setEditing] = useState<MediaAssetItem | null>(null);
  const [altLocale, setAltLocale] = useState<string>(defaultContentLocale);
  const [showEdit3dPreview, setShowEdit3dPreview] = useState(false);

  // Usage tracking & AI Metadata Assistant inside Edit Slideover
  const [editingUsages, setEditingUsages] = useState<MediaAssetUsageItem[]>([]);
  const [loadingUsages, setLoadingUsages] = useState(false);
  const [aiSuggesting, setAiSuggesting] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiMetadataSuggestion | null>(null);
  const [aiError, setAiError] = useState('');

  // Upload form fields
  const [uploadTargetProvider, setUploadTargetProvider] = useState<'local' | 'cloudinary' | 's3'>('local');
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  // Metadata & Link fields
  const [draftName, setDraftName] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftBulkUrls, setDraftBulkUrls] = useState('');
  const [draftFolder, setDraftFolder] = useState<MediaFolderKey>('products');
  const [draftAlt, setDraftAlt] = useState<LocalizedText>({});
  const [draftTags, setDraftTags] = useState('');
  const [draftSourceNote, setDraftSourceNote] = useState('');
  const [draftFavorite, setDraftFavorite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Delete confirm & 409 In-Use conflict protection
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetItem | null>(null);
  const [deleteRemoteFile, setDeleteRemoteFile] = useState(false);
  const [deleteConflict, setDeleteConflict] = useState<{
    item: MediaAssetItem;
    usageCount: number;
    usages: MediaAssetUsageItem[];
    error: string;
  } | null>(null);
  const [archiving, setArchiving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const providerLabel = useMemo<Record<MediaProviderKey, string>>(
    () => ({
      local: t('mediaProviderLocal'),
      link: t('mediaProviderLink'),
      cloudinary: t('mediaProviderCloudinary'),
      s3: t('mediaProviderS3'),
      external: t('mediaProviderExternal'),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const folderLabel = useMemo<Record<MediaFolderKey, string>>(
    () => ({
      products: t('mediaFolderProducts'),
      posts: t('mediaFolderPosts'),
      branding: t('mediaFolderBranding'),
      banners: t('mediaFolderBanners'),
      documents: t('mediaFolderDocuments'),
      general: t('mediaFolderGeneral'),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const folderTone: Record<MediaFolderKey, StatusTone> = {
    products: 'accent',
    posts: 'info',
    branding: 'warning',
    banners: 'success',
    documents: 'neutral',
    general: 'neutral',
  };

  const refreshPaginatedMedia = paginatedMedia.refresh;

  const refreshMedia = useCallback(async () => {
    if (dbConnected) {
      refreshPaginatedMedia();
    }
    setLoadingList(true);
    try {
      const res = await apiFetch(dbConnected ? '/api/media?limit=1' : '/api/media?limit=300', {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (!dbConnected && Array.isArray(data.items)) setAssets(data.items);
        if (Array.isArray(data.providers)) setProviders(data.providers);
      }
    } catch {
      // Soft fail
    } finally {
      setLoadingList(false);
    }
  }, [dbConnected, refreshPaginatedMedia, setAssets]);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/media?limit=1', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.providers)) setProviders(data.providers);
      })
      .catch(() => {});
    apiFetch('/api/media/ai/metadata', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setAiCanAssistMetadata(Boolean(data.capabilities?.text_generation));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const cloudinaryProvider = useMemo(
    () => providers.find((p) => p.key === 'cloudinary'),
    [providers]
  );
  const s3Provider = useMemo(
    () => providers.find((p) => p.key === 's3'),
    [providers]
  );

  const stats = useMemo(() => {
    let localCount = 0;
    let linkCount = 0;
    let cloudinaryCount = 0;
    let s3Count = 0;
    let pinnedCount = 0;
    let totalKb = 0;
    let totalReuses = 0;
    for (const a of assets) {
      const p = a.provider || 'link';
      if (p === 'local') localCount++;
      else if (p === 'cloudinary') cloudinaryCount++;
      else if (p === 's3') s3Count++;
      else linkCount++;
      if (a.isFavorite) pinnedCount++;
      totalKb += a.sizeKb || 0;
      totalReuses += a.usageCount || 1;
    }
    return {
      localCount,
      linkCount,
      cloudinaryCount,
      s3Count,
      pinnedCount,
      totalSizeMb: (totalKb / 1024).toFixed(2),
      totalReuses,
    };
  }, [assets]);

  // Show external providers ONLY if connected or already holding assets
  const showCloudinary = Boolean(cloudinaryProvider?.configured) || stats.cloudinaryCount > 0;
  const showS3 = Boolean(s3Provider?.configured) || stats.s3Count > 0;

  const readyUploadTargets = useMemo(() => {
    const targets: Array<{ key: 'local' | 'cloudinary' | 's3'; label: string }> = [
      { key: 'local', label: t('mediaProviderLocal') },
    ];
    if (cloudinaryProvider?.configured) {
      targets.push({ key: 'cloudinary', label: t('mediaProviderCloudinary') });
    }
    if (s3Provider?.configured) {
      targets.push({ key: 's3', label: t('mediaProviderS3') });
    }
    return targets;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudinaryProvider, s3Provider, locale]);

  const openCreate = (initialTab: 'upload' | 'link' = 'upload') => {
    setEditing(null);
    setCreateTab(initialTab);
    setLinkBatchMode(false);
    setUploadTargetProvider('local');
    setQueuedFiles([]);
    setAltLocale(defaultContentLocale);
    setDraftName('');
    setDraftUrl('');
    setDraftBulkUrls('');
    setDraftFolder('products');
    setDraftAlt({});
    setDraftTags('');
    setDraftSourceNote('');
    setDraftFavorite(false);
    setFormError('');
    setFormOpen(true);
  };

  const openEdit = (item: MediaAssetItem) => {
    setEditing(item);
    setAltLocale(defaultContentLocale);
    setDraftName(item.name);
    setDraftUrl(item.url);
    setDraftFolder(item.folder);
    setDraftAlt({ ...item.alt });
    setDraftTags(item.tags.join(', '));
    setDraftSourceNote(item.sourceNote || '');
    setDraftFavorite(Boolean(item.isFavorite));
    setShowEdit3dPreview(false);
    setAiSuggestion(null);
    setAiError('');
    setEditingUsages([]);
    setFormError('');
    setFormOpen(true);

    if (dbConnected) {
      setLoadingUsages(true);
      apiFetch(`/api/media/${encodeURIComponent(item.id)}`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.usages)) {
            setEditingUsages(data.usages);
          }
        })
        .catch(() => {})
        .finally(() => setLoadingUsages(false));
    }
  };

  const handleRequestAiMetadata = async () => {
    if (!editing) return;
    setAiSuggesting(true);
    setAiError('');
    setAiSuggestion(null);
    try {
      const res = await apiFetch('/api/media/ai/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assetId: editing.id,
          name: draftName.trim() || editing.name,
          url: editing.url,
          resourceType: editing.resourceType || 'image',
          mimeType: editing.mimeType,
          folder: draftFolder,
          currentAlt: draftAlt,
          currentTags: draftTags
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          sourceNote: draftSourceNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.suggestion) {
        setAiError(data.error || t('mediaAiSuggestError'));
        return;
      }
      setAiSuggestion(data.suggestion as AiMetadataSuggestion);
    } catch {
      setAiError(t('mediaAiSuggestError'));
    } finally {
      setAiSuggesting(false);
    }
  };

  const handleApplyAiSuggestion = () => {
    if (!aiSuggestion) return;
    if (aiSuggestion.title) setDraftName(aiSuggestion.title);
    setDraftAlt((prev) => ({
      ...prev,
      ...(aiSuggestion.alt.vi ? { vi: aiSuggestion.alt.vi } : {}),
      ...(aiSuggestion.alt.en ? { en: aiSuggestion.alt.en } : {}),
    }));
    if (aiSuggestion.tags.length > 0) {
      setDraftTags(aiSuggestion.tags.join(', '));
    }
    if (aiSuggestion.folder) {
      setDraftFolder(aiSuggestion.folder);
    }
    const captionNote = aiSuggestion.caption[locale === 'en' ? 'en' : 'vi'] || aiSuggestion.caption.vi;
    if (captionNote && !draftSourceNote.trim()) {
      setDraftSourceNote(captionNote);
    }
    showToast(t('mediaAiAppliedReviewToast'));
  };

  const handleCopyUrl = async (item: MediaAssetItem) => {
    try {
      const fullUrl =
        item.url.startsWith('/') && typeof window !== 'undefined'
          ? `${window.location.origin}${item.url}`
          : item.url;
      await navigator.clipboard.writeText(fullUrl);
      showToast(t('mediaCopiedUrl'));
      if (dbConnected) {
        const res = await apiFetch(`/api/media/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trackUsage: true }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            setAssets((prev) => prev.map((a) => (a.id === item.id ? data.item : a)));
          }
        }
      }
    } catch {
      showToast(t('mediaCopiedUrl'));
    }
  };

  const handleToggleFavorite = async (item: MediaAssetItem) => {
    const next = !item.isFavorite;
    setAssets((prev) => prev.map((a) => (a.id === item.id ? { ...a, isFavorite: next } : a)));
    if (!dbConnected) return;
    try {
      const res = await apiFetch(`/api/media/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isFavorite: next }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.item) {
          setAssets((prev) => prev.map((a) => (a.id === item.id ? data.item : a)));
        }
      }
    } catch {
      // Revert silently on next refresh
    }
  };

  const handleSyncCloudinary = async () => {
    if (!cloudinaryProvider?.configured) {
      showToast(t('mediaErrSyncNotReady'));
      return;
    }
    setSyncingProvider('cloudinary');
    try {
      const res = await apiFetch('/api/media/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'cloudinary', maxResults: 100 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('mediaErrSyncFailed'));
        return;
      }
      await refreshMedia();
      showToast(`${t('mediaToastSynced')} (+${data.created ?? 0})`);
    } catch {
      showToast(t('mediaErrSyncFailed'));
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleSyncCatalog = async () => {
    setSyncingProvider('catalog');
    try {
      const res = await apiFetch('/api/media/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'catalog', maxResults: 500 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('mediaErrCatalogSyncFailed'));
        return;
      }
      await refreshMedia();
      const created = typeof data.created === 'number' ? data.created : 0;
      const discovered = typeof data.discovered === 'number' ? data.discovered : 0;
      showToast(`${t('mediaToastCatalogSynced')} (+${created}/${discovered})`);
    } catch {
      showToast(t('mediaErrCatalogSyncFailed'));
    } finally {
      setSyncingProvider(null);
    }
  };

  const handleQueueFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    setQueuedFiles((prev) => [...prev, ...incoming].slice(0, 10));
    if (incoming.length === 1 && !draftName) {
      setDraftName(incoming[0].name);
    }
    setFormError('');
  };

  const handleSave = async () => {
    setFormError('');
    const tags = draftTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editing) {
      const cleanName = draftName.trim();
      const cleanUrl = draftUrl.trim();
      if (!cleanName || !cleanUrl) {
        setFormError(t('mediaErrNameUrlRequired'));
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiFetch(`/api/media/${encodeURIComponent(editing.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: cleanName,
            url: cleanUrl,
            folder: draftFolder,
            alt: draftAlt,
            tags,
            sourceNote: draftSourceNote.trim(),
            isFavorite: draftFavorite,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.item) {
          setFormError(data.error || t('mediaErrUpdateFailed'));
          return;
        }
        setAssets((prev) => prev.map((a) => (a.id === editing.id ? data.item : a)));
        setFormOpen(false);
        showToast(t('toastSavedMedia'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (createTab === 'upload') {
      if (queuedFiles.length === 0) {
        setFormError(t('mediaErrSelectFile'));
        return;
      }
      setSubmitting(true);
      try {
        const form = new FormData();
        form.append('provider', uploadTargetProvider);
        form.append('folder', draftFolder);
        form.append('tags', draftTags);
        form.append('sourceNote', draftSourceNote.trim());
        if (draftAlt.vi) form.append('altVi', draftAlt.vi);
        if (draftAlt.en) form.append('altEn', draftAlt.en);
        if (queuedFiles.length === 1 && draftName.trim()) {
          form.append('name', draftName.trim());
        }
        queuedFiles.forEach((f) => form.append('files', f));

        const res = await apiFetch('/api/media', { method: 'POST', body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.error || t('mediaErrUploadFailed'));
          return;
        }
        const createdList: MediaAssetItem[] = Array.isArray(data.items)
          ? data.items
          : data.item
            ? [data.item]
            : [];
        if (createdList.length > 0) {
          setAssets((prev) => [...createdList, ...prev]);
        }
        setFormOpen(false);
        showToast(`${t('mediaToastUploaded')} (${createdList.length})`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (linkBatchMode) {
      const urls = draftBulkUrls
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      if (urls.length === 0) {
        setFormError(t('mediaErrPasteUrl'));
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiFetch('/api/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            urls,
            folder: draftFolder,
            tags,
            sourceNote: draftSourceNote.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFormError(data.error || t('mediaErrSaveBulkFailed'));
          return;
        }
        await refreshMedia();
        setFormOpen(false);
        showToast(`${t('mediaToastBulkSaved')} (+${data.createdCount ?? 0})`);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const cleanUrl = draftUrl.trim();
    if (!cleanUrl) {
      setFormError(t('mediaErrUrlRequired'));
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: draftName.trim() || undefined,
          url: cleanUrl,
          folder: draftFolder,
          alt: draftAlt,
          tags,
          sourceNote: draftSourceNote.trim(),
          isFavorite: draftFavorite,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.item) {
        setFormError(data.error || t('mediaErrSaveLinkFailed'));
        return;
      }
      const saved: MediaAssetItem = data.item;
      setAssets((prev) => [saved, ...prev.filter((a) => a.id !== saved.id)]);
      setFormOpen(false);
      showToast(data.deduplicated ? t('mediaToastLinkDeduped') : t('toastSavedMedia'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleArchiveAsset = async (item: MediaAssetItem) => {
    setArchiving(true);
    try {
      const res = await apiFetch(`/api/media/${encodeURIComponent(item.id)}?archive=true`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || t('errorGeneric'));
        return;
      }
      setAssets((prev) => prev.filter((a) => a.id !== item.id));
      setDeleteConflict(null);
      setDeleteTarget(null);
      setFormOpen(false);
      showToast(t('mediaToastArchived'));
    } catch {
      showToast(t('errorGeneric'));
    } finally {
      setArchiving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const id = target.id;
    const query = deleteRemoteFile ? '?deleteRemote=true' : '';
    if (dbConnected) {
      try {
        const res = await apiFetch(`/api/media/${encodeURIComponent(id)}${query}`, {
          method: 'DELETE',
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 409 && data?.inUse) {
          setDeleteTarget(null);
          setDeleteRemoteFile(false);
          setDeleteConflict({
            item: target,
            usageCount: Number(data.usageCount) || 1,
            usages: Array.isArray(data.usages) ? data.usages : [],
            error: data.error || t('mediaInUseDeleteBlocked'),
          });
          return;
        }
        if (!res.ok) {
          showToast(data.error || t('errorGeneric'));
          setDeleteTarget(null);
          setDeleteRemoteFile(false);
          return;
        }
      } catch {
        showToast(t('errorGeneric'));
        setDeleteTarget(null);
        setDeleteRemoteFile(false);
        return;
      }
    }
    setAssets((prev) => prev.filter((a) => a.id !== id));
    setDeleteTarget(null);
    setDeleteRemoteFile(false);
    showToast(t('toastDeletedMedia'));
  };

  const filteredAssets = useMemo(() => {
    if (dbConnected) return paginatedMedia.items;
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (providerFilter === 'favorite' && !a.isFavorite) return false;
      if (providerFilter !== 'all' && providerFilter !== 'favorite') {
        if ((a.provider || 'link') !== providerFilter) return false;
      }
      if (folderFilter !== 'all' && a.folder !== folderFilter) return false;
      if (resourceTypeFilter !== 'all' && (a.resourceType || 'image') !== resourceTypeFilter) {
        return false;
      }
      if (usageFilter === 'used' && (a.usageRefCount ?? a.usageCount ?? 0) === 0) return false;
      if (usageFilter === 'orphan' && (a.usageRefCount ?? a.usageCount ?? 0) > 0) return false;
      if (!q) return true;
      const inAlt = Object.values(a.alt || {}).some((v) => v.toLowerCase().includes(q));
      const inTags = (a.tags || []).some((tg) => tg.toLowerCase().includes(q));
      return (
        a.name.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        (a.originHost || '').toLowerCase().includes(q) ||
        (a.sourceNote || '').toLowerCase().includes(q) ||
        inAlt ||
        inTags
      );
    });
  }, [
    dbConnected,
    paginatedMedia.items,
    assets,
    search,
    providerFilter,
    folderFilter,
    resourceTypeFilter,
    usageFilter,
  ]);

  const lightboxImageItems = useMemo<LightboxImageItem[]>(() => {
    return filteredAssets
      .filter((a) => !a.resourceType || a.resourceType === 'image')
      .map((a) => ({
        id: a.id,
        src: a.url,
        fullSrc: a.url,
        title: a.name,
        alt: resolveLocalized(a.alt, locale, defaultContentLocale) || a.name,
        caption: a.sourceNote || a.originHost || undefined,
        width: a.width > 0 ? a.width : undefined,
        height: a.height > 0 ? a.height : undefined,
        sizeBytes: a.sizeKb > 0 ? a.sizeKb * 1024 : undefined,
        provider: a.provider || 'link',
      }));
  }, [filteredAssets, locale, defaultContentLocale]);

  const openSlideshowFor = useCallback(
    (item: MediaAssetItem) => {
      if (item.resourceType && item.resourceType !== 'image') return;
      const idx = lightboxImageItems.findIndex((x) => x.id === item.id);
      if (idx >= 0) {
        setLightboxIndex(idx);
        setLightboxOpen(true);
      }
    },
    [lightboxImageItems]
  );

  const folderFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('mediaFolderAll'), onSelect: () => setFolderFilter('all') },
      { id: 'products', label: folderLabel.products, onSelect: () => setFolderFilter('products') },
      { id: 'posts', label: folderLabel.posts, onSelect: () => setFolderFilter('posts') },
      { id: 'branding', label: folderLabel.branding, onSelect: () => setFolderFilter('branding') },
      { id: 'banners', label: folderLabel.banners, onSelect: () => setFolderFilter('banners') },
      { id: 'documents', label: folderLabel.documents, onSelect: () => setFolderFilter('documents') },
      { id: 'general', label: folderLabel.general, onSelect: () => setFolderFilter('general') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, folderLabel]
  );

  const activeFolderLabel =
    folderFilter === 'all' ? t('mediaFolderAll') : folderLabel[folderFilter];

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'upload-media',
        label: t('mediaActionUpload'),
        icon: Upload,
        primary: true,
        onSelect: () => openCreate('upload'),
      },
      {
        id: 'add-link',
        label: t('mediaActionSaveLink'),
        icon: Link2,
        onSelect: () => openCreate('link'),
      },
      {
        id: 'sync-catalog',
        label:
          syncingProvider === 'catalog'
            ? t('mediaActionSyncing')
            : t('mediaActionSyncCatalog'),
        icon: Database,
        disabled: syncingProvider === 'catalog',
        onSelect: () => void handleSyncCatalog(),
      },
      ...(cloudinaryProvider?.configured
        ? [
            {
              id: 'sync-cloudinary',
              label:
                syncingProvider === 'cloudinary'
                  ? t('mediaActionSyncing')
                  : t('mediaActionSyncCloudinary'),
              icon: RefreshCw,
              disabled: syncingProvider === 'cloudinary',
              onSelect: () => void handleSyncCloudinary(),
            },
          ]
        : []),
      ...(onOpenProviders
        ? [
            {
              id: 'media-providers',
              label: t('mediaActionProviders'),
              icon: Settings,
              onSelect: onOpenProviders,
            },
          ]
        : []),
      {
        id: 'export-media-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-media-library.json', {
            exportedAt: new Date().toISOString(),
            total: filteredAssets.length,
            items: filteredAssets,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, defaultContentLocale, filteredAssets, cloudinaryProvider, syncingProvider, onOpenProviders]
  );

  const rowMenuFor = (item: MediaAssetItem): PageAction[] => [
    ...(!item.resourceType || item.resourceType === 'image'
      ? [
          {
            id: 'view-fullscreen',
            label: t('lightboxOpenSlideshow'),
            icon: Expand,
            onSelect: () => openSlideshowFor(item),
          },
        ]
      : []),
    {
      id: 'edit',
      label: t('actionEdit'),
      icon: Edit3,
      onSelect: () => openEdit(item),
    },
    {
      id: 'copy',
      label: t('mediaCopyUrl'),
      icon: Copy,
      onSelect: () => void handleCopyUrl(item),
    },
    {
      id: 'favorite',
      label: item.isFavorite ? t('mediaUnpinFavorite') : t('mediaPinFavorite'),
      icon: Star,
      onSelect: () => void handleToggleFavorite(item),
    },
    ...(dbConnected
      ? [
          {
            id: 'archive',
            label: t('mediaArchiveAction'),
            icon: Archive,
            onSelect: () => void handleArchiveAsset(item),
          },
        ]
      : []),
    {
      id: 'delete',
      label: t('actionDelete'),
      icon: Trash2,
      tone: 'danger',
      onSelect: () => {
        setDeleteRemoteFile(false);
        setDeleteTarget(item);
      },
    },
    ...(item.provider === 'cloudinary' || item.provider === 's3'
      ? [
          {
            id: 'delete-remote',
            label: `${t('mediaDeleteRemote')} ${providerLabel[item.provider]}`,
            icon: Trash2,
            tone: 'danger' as const,
            onSelect: () => {
              setDeleteRemoteFile(true);
              setDeleteTarget(item);
            },
          },
        ]
      : []),
  ];

  const mediaColumns = useMemo<GridColumn<MediaAssetItem>[]>(
    () => [
      {
        key: 'name',
        label: t('mediaFieldName'),
        render: (item) => {
          const altText =
            resolveLocalized(item.alt, locale, defaultContentLocale) || item.sourceNote || item.url;
          const isImage = !item.resourceType || item.resourceType === 'image';
          return (
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isImage) {
                    openSlideshowFor(item);
                  } else {
                    openEdit(item);
                  }
                }}
                aria-label={isImage ? t('lightboxViewFullscreen') : item.name}
                className={cn(
                  'relative h-10 w-14 shrink-0 overflow-hidden rounded-md bg-slate-100 dark:bg-white/[0.05]',
                  isImage && 'cursor-zoom-in'
                )}
              >
                <MediaThumbnail
                  src={item.url}
                  alt={item.name}
                  resourceType={item.resourceType}
                  format={item.format || item.extension}
                  preset="thumb"
                />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {item.isFavorite && (
                    <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-500" />
                  )}
                  <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                    {item.name}
                  </p>
                </div>
                <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {item.originHost || altText}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        key: 'provider',
        label: t('mediaProviderStorageCol'),
        render: (item) => {
          const p = item.provider || 'link';
          return <StatusBadge label={providerLabel[p]} tone={PROVIDER_TONE[p]} />;
        },
      },
      {
        key: 'folder',
        label: t('mediaFieldFolder'),
        render: (item) => (
          <StatusBadge label={folderLabel[item.folder]} tone={folderTone[item.folder]} />
        ),
      },
      {
        key: 'usageCount',
        label: t('mediaUsesCol'),
        align: 'right',
        render: (item) => (
          <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
            ×{item.usageCount ?? 1}
          </span>
        ),
      },
      {
        key: 'sizeKb',
        label: t('mediaSize'),
        align: 'right',
        render: (item) => (
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {item.sizeKb > 0 ? `${item.sizeKb} KB` : 'URL'}
          </span>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, defaultContentLocale, folderLabel, providerLabel]
  );

  // Dynamic balanced spans based on actual visible storage cards (2, 3, or 4)
  const visibleCardCount = 2 + (showCloudinary ? 1 : 0) + (showS3 ? 1 : 0);
  const cardSpanXl = visibleCardCount === 2 ? 6 : visibleCardCount === 3 ? 4 : 3;
  const cardSpanSm = visibleCardCount === 3 ? 2 : 3;

  const sourceTabs = useMemo(() => {
    const list: Array<{ id: 'all' | MediaProviderKey | 'favorite'; label: string; count: number }> = [
      { id: 'all', label: t('mediaFilterAll'), count: assets.length },
      { id: 'local', label: t('mediaProviderLocal'), count: stats.localCount },
      { id: 'link', label: t('mediaProviderLink'), count: stats.linkCount },
    ];
    if (showCloudinary) {
      list.push({ id: 'cloudinary', label: t('mediaProviderCloudinary'), count: stats.cloudinaryCount });
    }
    if (showS3) {
      list.push({ id: 's3', label: t('mediaProviderS3'), count: stats.s3Count });
    }
    if (stats.pinnedCount > 0 || providerFilter === 'favorite') {
      list.push({ id: 'favorite', label: t('mediaFilterPinned'), count: stats.pinnedCount });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets.length, stats, showCloudinary, showS3, providerFilter, locale]);

  const activeFilterCount =
    (folderFilter === 'all' ? 0 : 1) +
    (providerFilter === 'all' ? 0 : 1) +
    (resourceTypeFilter === 'all' ? 0 : 1) +
    (usageFilter === 'all' ? 0 : 1);

  const resourceTypeActions: PageAction[] = [
    { id: 'all', label: t('mediaTypeAll'), onSelect: () => setResourceTypeFilter('all') },
    { id: 'image', label: t('mediaTypeImage'), onSelect: () => setResourceTypeFilter('image') },
    { id: 'model3d', label: t('mediaTypeModel3d'), onSelect: () => setResourceTypeFilter('model3d') },
    { id: 'video', label: t('mediaTypeVideo'), onSelect: () => setResourceTypeFilter('video') },
    { id: 'audio', label: t('mediaTypeAudio'), onSelect: () => setResourceTypeFilter('audio') },
    { id: 'document', label: t('mediaTypeDocument'), onSelect: () => setResourceTypeFilter('document') },
  ];

  const activeResourceTypeLabel =
    resourceTypeActions.find((a) => a.id === resourceTypeFilter)?.label || t('mediaTypeAll');

  const usageFilterActions: PageAction[] = [
    { id: 'all', label: t('mediaUsageAll'), onSelect: () => setUsageFilter('all') },
    { id: 'used', label: t('mediaUsageUsed'), onSelect: () => setUsageFilter('used') },
    { id: 'orphan', label: t('mediaUsageOrphan'), onSelect: () => setUsageFilter('orphan') },
  ];

  const activeUsageLabel =
    usageFilterActions.find((a) => a.id === usageFilter)?.label || t('mediaUsageAll');

  return (
    <Page
      title={t('mediaTitle')}
      subtitle={t('mediaSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('mediaSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      activeFilterCount={activeFilterCount}
      onResetFilters={() => {
        setFolderFilter('all');
        setProviderFilter('all');
        setResourceTypeFilter('all');
        setUsageFilter('all');
      }}
      filters={
        <div className="flex flex-wrap items-center gap-1.5">
          <DropdownMenu
            actions={folderFilterActions}
            align="left"
            sheetTitle={t('mediaFieldFolder')}
            widthClass="w-48"
            trigger={({ toggle }) => (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={toggle}
                className="shrink-0"
              >
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <span>{activeFolderLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            )}
          />
          <DropdownMenu
            actions={resourceTypeActions}
            align="left"
            sheetTitle={t('mediaTypeFilterLabel')}
            widthClass="w-44"
            trigger={({ toggle }) => (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={toggle}
                className="shrink-0"
              >
                <Box className="h-3.5 w-3.5 text-slate-400" />
                <span>{activeResourceTypeLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            )}
          />
          <DropdownMenu
            actions={usageFilterActions}
            align="left"
            sheetTitle={t('mediaUsageFilterLabel')}
            widthClass="w-44"
            trigger={({ toggle }) => (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={toggle}
                className="shrink-0"
              >
                <span>{activeUsageLabel}</span>
                <ChevronDown className="h-3 w-3 opacity-60" />
              </Button>
            )}
          />
        </div>
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filteredAssets.length} / {dbConnected ? paginatedMedia.total : assets.length}{' '}
          {t('recordsCount')}
        </span>
      }
      footerRight={
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono tabular-nums">{stats.totalSizeMb} MB</span>
          {dbConnected && (
            <ServerPaginationBar
              page={paginatedMedia.page}
              limit={paginatedMedia.limit}
              total={paginatedMedia.total}
              totalPages={paginatedMedia.totalPages}
              loading={paginatedMedia.loading}
              onPageChange={paginatedMedia.setPage}
              onLimitChange={paginatedMedia.setLimit}
            />
          )}
        </div>
      }
    >
      <div className="space-y-4">
        {/* CONNECTED / ACTIVE STORAGE OVERVIEW */}
        <BentoGrid>
          <BentoCard
            span={cardSpanXl}
            spanSm={cardSpanSm}
            blur
            bodyClassName="flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setProviderFilter((cur) => (cur === 'local' ? 'all' : 'local'))
                }
                className="min-w-0 text-left"
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <span className="truncate">{t('mediaCardLocalTitle')}</span>
                </div>
                <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
                  {stats.localCount}
                </p>
              </button>
              <StatusBadge label={t('mediaStatusReady')} tone="success" />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono tabular-nums">{stats.totalSizeMb} MB</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openCreate('upload')}
              >
                <Upload className="h-3 w-3" />
                <span>{t('mediaActionUpload')}</span>
              </Button>
            </div>
          </BentoCard>

          <BentoCard
            span={cardSpanXl}
            spanSm={cardSpanSm}
            blur
            bodyClassName="flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() =>
                  setProviderFilter((cur) => (cur === 'link' ? 'all' : 'link'))
                }
                className="min-w-0 text-left"
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Link2 className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                  <span className="truncate">{t('mediaCardLinkTitle')}</span>
                </div>
                <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
                  {stats.linkCount}
                </p>
              </button>
              <StatusBadge label={`×${stats.totalReuses}`} tone="info" />
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="truncate">{t('mediaCardLinkDesc')}</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => openCreate('link')}
              >
                <Plus className="h-3 w-3" />
                <span>{t('mediaActionSaveLink')}</span>
              </Button>
            </div>
          </BentoCard>

          {showCloudinary && (
            <BentoCard
              span={cardSpanXl}
              spanSm={cardSpanSm}
              blur
              bodyClassName="flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setProviderFilter((cur) => (cur === 'cloudinary' ? 'all' : 'cloudinary'))
                  }
                  className="min-w-0 text-left"
                >
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Cloud className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span className="truncate">{t('mediaCardCloudinaryTitle')}</span>
                  </div>
                  <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
                    {stats.cloudinaryCount}
                  </p>
                </button>
                {cloudinaryProvider?.configured && (
                  <StatusBadge label={t('mediaStatusConnected')} tone="accent" />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate">{cloudinaryProvider?.detail || t('mediaProviderCloudinary')}</span>
                {cloudinaryProvider?.configured && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={syncingProvider === 'cloudinary'}
                    onClick={() => void handleSyncCloudinary()}
                  >
                    <RefreshCw
                      className={cn(
                        'h-3 w-3',
                        syncingProvider === 'cloudinary' && 'animate-spin'
                      )}
                    />
                    <span>{t('mediaActionSyncShort')}</span>
                  </Button>
                )}
              </div>
            </BentoCard>
          )}

          {showS3 && (
            <BentoCard
              span={cardSpanXl}
              spanSm={cardSpanSm}
              blur
              bodyClassName="flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setProviderFilter((cur) => (cur === 's3' ? 'all' : 's3'))}
                  className="min-w-0 text-left"
                >
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Database className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span className="truncate">{t('mediaCardS3Title')}</span>
                  </div>
                  <p className="mt-1.5 font-mono text-2xl font-medium tabular-nums text-slate-900 dark:text-white">
                    {stats.s3Count}
                  </p>
                </button>
                {s3Provider?.configured && (
                  <StatusBadge label={t('mediaStatusConnected')} tone="warning" />
                )}
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate">{s3Provider?.detail || t('mediaProviderS3')}</span>
              </div>
            </BentoCard>
          )}
        </BentoGrid>

        {/* SOURCE FILTER BAR */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {sourceTabs.map((tab) => (
              <Button
                key={tab.id}
                type="button"
                size="md"
                variant={providerFilter === tab.id ? 'default' : 'outline'}
                onClick={() => setProviderFilter(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[10px] tabular-nums opacity-75">
                  {tab.count}
                </span>
              </Button>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => void refreshMedia()}
            disabled={loadingList}
          >
            <RefreshCw className={cn('h-3.5 w-3.5', loadingList && 'animate-spin')} />
            <span>{t('mediaActionRefresh')}</span>
          </Button>
        </div>

        {/* MEDIA GRID / LIST */}
        <GridList
          items={filteredAssets}
          columns={mediaColumns}
          viewMode={viewMode}
          loading={loadingList || (dbConnected && paginatedMedia.loading)}
          onRowClick={openEdit}
          rowActions={rowMenuFor}
          emptyAction={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button size="md" onClick={() => openCreate('upload')}>
                <Upload className="h-3.5 w-3.5" />
                <span>{t('mediaActionUpload')}</span>
              </Button>
              <Button
                size="md"
                variant="outline"
                onClick={() => openCreate('link')}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>{t('mediaActionSaveLink')}</span>
              </Button>
            </div>
          }
          renderCard={(item, actionsMenu) => {
            const altText =
              resolveLocalized(item.alt, locale, defaultContentLocale) || item.name;
            const p = item.provider || 'link';
            return (
              <Card className="group hover:border-indigo-500/40">
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-white/[0.04]">
                  <button
                    type="button"
                    onClick={() =>
                      !item.resourceType || item.resourceType === 'image'
                        ? openSlideshowFor(item)
                        : openEdit(item)
                    }
                    aria-label={
                      !item.resourceType || item.resourceType === 'image'
                        ? t('lightboxViewFullscreen')
                        : item.name
                    }
                    className={cn(
                      'relative block h-full w-full',
                      (!item.resourceType || item.resourceType === 'image') && 'cursor-zoom-in'
                    )}
                  >
                    <MediaThumbnail
                      src={item.url}
                      alt={altText}
                      resourceType={item.resourceType}
                      format={item.format || item.extension}
                      preset="card"
                    />
                  </button>
                  <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1">
                    <StatusBadge label={providerLabel[p]} tone={PROVIDER_TONE[p]} />
                  </div>
                  <div className="absolute top-2 right-2 flex items-center gap-1">
                    {(!item.resourceType || item.resourceType === 'image') && (
                      <button
                        type="button"
                        aria-label={t('lightboxViewFullscreen')}
                        onClick={() => openSlideshowFor(item)}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-white/20 bg-slate-900/55 text-white/85 opacity-0 backdrop-blur-xs transition-all hover:bg-slate-900/80 hover:text-white group-hover:opacity-100"
                      >
                        <Expand className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={t('mediaPinFavorite')}
                      onClick={() => void handleToggleFavorite(item)}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur-xs transition-colors',
                        item.isFavorite
                          ? 'border-amber-400/60 bg-amber-500/90 text-white'
                          : 'border-white/20 bg-slate-900/45 text-white/80 opacity-0 hover:bg-slate-900/70 group-hover:opacity-100'
                      )}
                    >
                      <Star className={cn('h-3.5 w-3.5', item.isFavorite && 'fill-current')} />
                    </button>
                  </div>
                </div>
                <div className="flex items-start justify-between gap-2 p-3.5">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {item.name}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <StatusBadge label={folderLabel[item.folder]} tone={folderTone[item.folder]} />
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {item.width > 0 && item.height > 0 ? `${item.width}×${item.height} · ` : ''}
                        {item.sizeKb > 0 ? `${item.sizeKb} KB` : item.originHost || 'URL'}
                        {item.usageCount ? ` · ×${item.usageCount}` : ''}
                      </span>
                    </div>
                  </button>
                  <div className="shrink-0">{actionsMenu}</div>
                </div>
              </Card>
            );
          }}
        />
      </div>

      {/* ADD / EDIT SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={
          editing
            ? t('mediaEditTitle')
            : createTab === 'upload'
              ? t('mediaSlideUploadTitle')
              : t('mediaSlideLinkTitle')
        }
        size="md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => setFormOpen(false)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="lg"
              disabled={submitting}
              onClick={() => void handleSave()}
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t('save')}</span>
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {!editing && (
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-[var(--tm-hairline)] p-1">
              <Button
                type="button"
                size="md"
                variant={createTab === 'upload' ? 'default' : 'ghost'}
                onClick={() => {
                  setCreateTab('upload');
                  setFormError('');
                }}
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('mediaActionUpload')}</span>
              </Button>
              <Button
                type="button"
                size="md"
                variant={createTab === 'link' ? 'default' : 'ghost'}
                onClick={() => {
                  setCreateTab('link');
                  setFormError('');
                }}
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>{t('mediaCardLinkTitle')}</span>
              </Button>
            </div>
          )}

          {editing && (
            <div className="space-y-2.5">
              {editing.resourceType === 'model3d' && showEdit3dPreview ? (
                <LazyModel3DPreview url={draftUrl || editing.url} />
              ) : (
                <div
                  onClick={() => {
                    if (!editing.resourceType || editing.resourceType === 'image') {
                      openSlideshowFor(editing);
                    }
                  }}
                  className={cn(
                    'group relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.03]',
                    (!editing.resourceType || editing.resourceType === 'image') && 'cursor-zoom-in'
                  )}
                >
                  <MediaThumbnail
                    src={draftUrl || editing.url}
                    alt={draftName || editing.name}
                    resourceType={editing.resourceType}
                    format={editing.format || editing.extension}
                    preset="preview"
                  />
                  {(!editing.resourceType || editing.resourceType === 'image') && (
                    <span className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-slate-950/65 text-white opacity-0 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                      <Expand className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              )}

              {editing.resourceType === 'model3d' && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 px-3 py-2 text-xs">
                  <span className="font-mono text-[11px] uppercase text-indigo-600 dark:text-indigo-400">
                    3D · {(editing.format || editing.extension || 'GLB').toUpperCase()}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant={showEdit3dPreview ? 'default' : 'outline'}
                    onClick={() => setShowEdit3dPreview((v) => !v)}
                    className="h-7 rounded-md font-normal"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {showEdit3dPreview ? t('prod3dHidePreview') : t('prod3dOpenPreview')}
                    </span>
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={providerLabel[editing.provider || 'link']}
                    tone={PROVIDER_TONE[editing.provider || 'link']}
                  />
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {editing.width > 0 ? `${editing.width}×${editing.height}px · ` : ''}
                    {editing.sizeKb > 0 ? `${editing.sizeKb} KB · ` : ''}
                    ×{editingUsages.length > 0 ? editingUsages.length : (editing.usageCount ?? 0)}{' '}
                    {t('mediaUsesUnit')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void handleCopyUrl(editing)}
                  >
                    <Copy className="h-3 w-3" />
                    <span>{t('mediaActionCopyShort')}</span>
                  </Button>
                  <a
                    href={editing.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--tm-hairline-strong)] px-2 text-xs text-slate-700 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>{t('mediaActionOpen')}</span>
                  </a>
                </div>
              </div>

              {/* USAGE REFERENCES PANEL */}
              {dbConnected && (
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/25 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {t('mediaUsagesTitle')} ({editingUsages.length})
                    </span>
                    {loadingUsages && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                  </div>
                  {!loadingUsages && editingUsages.length === 0 ? (
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {t('mediaUsagesEmpty')}
                    </p>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      {editingUsages.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-white px-2.5 py-1.5 text-[11px] dark:bg-white/[0.03]"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-800 dark:text-slate-100">
                              {u.ownerLabel}
                            </p>
                            <p className="truncate font-mono text-[10px] text-slate-500">
                              {u.ownerCollection} · {u.fieldPath}
                            </p>
                          </div>
                          <StatusBadge label={u.role} tone="info" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* REVIEW-FIRST AI METADATA ASSISTANT (only shown when text_generation is configured) */}
              {aiCanAssistMetadata && (
                <div className="space-y-2 rounded-lg border border-indigo-500/25 bg-indigo-500/[0.04] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-900 dark:text-slate-100">
                        <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                        <span>{t('mediaAiAssistantTitle')}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('mediaAiAssistantDesc')}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={aiSuggesting}
                      onClick={() => void handleRequestAiMetadata()}
                      className="h-7 rounded-md font-normal"
                    >
                      {aiSuggesting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                      )}
                      <span>
                        {aiSuggesting ? t('mediaAiSuggesting') : t('mediaAiSuggestBtn')}
                      </span>
                    </Button>
                  </div>

                  {aiError && (
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">{aiError}</p>
                  )}

                  {aiSuggestion && (
                    <div className="space-y-2 rounded-md border border-[var(--tm-hairline)] bg-white p-2.5 text-[11px] dark:bg-[#0d1017]">
                      <div className="grid grid-cols-1 gap-1.5">
                        <p>
                          <span className="text-slate-500">ALT (VI):</span>{' '}
                          <span className="text-slate-900 dark:text-slate-100">
                            {aiSuggestion.alt.vi || '—'}
                          </span>
                        </p>
                        <p>
                          <span className="text-slate-500">ALT (EN):</span>{' '}
                          <span className="text-slate-900 dark:text-slate-100">
                            {aiSuggestion.alt.en || '—'}
                          </span>
                        </p>
                        <p>
                          <span className="text-slate-500">Tags:</span>{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-200">
                            {aiSuggestion.tags.join(', ') || '—'}
                          </span>
                        </p>
                        <p>
                          <span className="text-slate-500">{t('mediaFieldFolder')}:</span>{' '}
                          <span className="font-mono text-slate-700 dark:text-slate-200">
                            {folderLabel[aiSuggestion.folder]}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setAiSuggestion(null)}
                          className="h-7 rounded-md font-normal"
                        >
                          {t('cancel')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          onClick={handleApplyAiSuggestion}
                          className="h-7 rounded-md font-normal"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{t('mediaAiApplyBtn')}</span>
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!editing && createTab === 'upload' && (
            <div className="space-y-3">
              {readyUploadTargets.length > 1 && (
                <div>
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('mediaStorageTarget')}
                  </span>
                  <div
                    className={cn(
                      'mt-1.5 grid gap-2',
                      readyUploadTargets.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                    )}
                  >
                    {readyUploadTargets.map((opt) => (
                      <Button
                        key={opt.key}
                        type="button"
                        size="md"
                        variant={uploadTargetProvider === opt.key ? 'default' : 'outline'}
                        onClick={() => setUploadTargetProvider(opt.key)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf,video/mp4,video/webm,audio/mpeg,audio/wav,.glb,.gltf,.usdz,model/gltf-binary,model/gltf+json,model/vnd.usdz+zip"
                onChange={(e) => handleQueueFiles(e.target.files)}
                className="hidden"
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleQueueFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                className={cn(
                  'flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 text-center transition-colors',
                  isDragging
                    ? 'border-indigo-500 bg-indigo-500/10'
                    : 'border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/40 hover:border-indigo-500'
                )}
              >
                <Upload className="h-5 w-5 text-slate-400" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {t('mediaDropzoneTitle')}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('mediaDropzoneHint')}
                </p>
              </div>

              {queuedFiles.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-[var(--tm-hairline)] p-2.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      {t('mediaQueuedFiles')} ({queuedFiles.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setQueuedFiles([])}
                      className="text-rose-500 hover:underline"
                    >
                      {t('mediaClearAll')}
                    </button>
                  </div>
                  {queuedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-md bg-[var(--tm-surface-subtle)]/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {file.name}
                      </span>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {Math.max(1, Math.round(file.size / 1024))} KB
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-500"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!editing && createTab === 'link' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {linkBatchMode ? t('mediaBulkUrlLabel') : t('mediaSingleUrlLabel')}
                </span>
                <button
                  type="button"
                  onClick={() => setLinkBatchMode((v) => !v)}
                  className="text-xs text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  {linkBatchMode ? t('mediaSwitchSingleUrl') : t('mediaSwitchBulkUrl')}
                </button>
              </div>

              {linkBatchMode ? (
                <AppTextarea
                  rows={5}
                  maxLength={6000}
                  value={draftBulkUrls}
                  onChange={(e) => setDraftBulkUrls(e.target.value)}
                  placeholder={'https://cdn.example.com/product-1.jpg\nhttps://cdn.example.com/banner.webp'}
                  className="w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white p-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                />
              ) : (
                <>
                  {draftUrl && (
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.03]">
                      <MediaThumbnail src={draftUrl} alt={draftName || 'Preview'} />
                    </div>
                  )}
                  <AppInput
                    type="url"
                    maxLength={2048}
                    value={draftUrl}
                    onChange={(e) => setDraftUrl(e.target.value)}
                    placeholder={t('mediaUrlPlaceholder')}
                    className="h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                  />
                </>
              )}
            </div>
          )}

          {editing && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('mediaOrUrl')}
              </span>
              <AppInput
                type="text"
                maxLength={2048}
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                disabled={editing.provider === 'local'}
                className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-60 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(!linkBatchMode || editing) && (
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('mediaFieldName')}
                </span>
                <AppInput
                  type="text"
                  maxLength={200}
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={t('mediaFieldNamePlaceholder')}
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>
            )}
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('mediaFieldFolder')}
              </span>
              <AppSelect
                value={draftFolder}
                onChange={(e) => setDraftFolder(e.target.value as MediaFolderKey)}
                className="mt-1.5 h-9 w-full rounded-md text-xs"
              >
                <option value="products">{folderLabel.products}</option>
                <option value="posts">{folderLabel.posts}</option>
                <option value="branding">{folderLabel.branding}</option>
                <option value="banners">{folderLabel.banners}</option>
                <option value="documents">{folderLabel.documents}</option>
                <option value="general">{folderLabel.general}</option>
              </AppSelect>
            </label>
          </div>

          {(!linkBatchMode || editing) && (
            <div className="rounded-lg border border-[var(--tm-hairline)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('mediaFieldAlt')} ({altLocale.toUpperCase()})
                </span>
                <div className="inline-flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 dark:bg-white/[0.05]">
                  {enabledLanguages.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => setAltLocale(lang.code)}
                      className={cn(
                        'h-6 rounded px-2 font-mono text-[11px] uppercase',
                        altLocale === lang.code
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                          : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {lang.code}
                    </button>
                  ))}
                </div>
              </div>
              <AppInput
                type="text"
                maxLength={240}
                value={draftAlt[altLocale] ?? ''}
                onChange={(e) =>
                  setDraftAlt((prev) => ({ ...prev, [altLocale]: e.target.value }))
                }
                className="mt-2 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
              />
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('mediaFieldTags')}
            </span>
            <AppInput
              type="text"
              maxLength={200}
              value={draftTags}
              onChange={(e) => setDraftTags(e.target.value)}
              placeholder="banner, product, 2026"
              className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('mediaFieldSourceNote')}
            </span>
            <AppInput
              type="text"
              maxLength={300}
              value={draftSourceNote}
              onChange={(e) => setDraftSourceNote(e.target.value)}
              placeholder={t('mediaFieldSourceNotePlaceholder')}
              className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          {formError && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {formError}
            </p>
          )}
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => {
          setDeleteTarget(null);
          setDeleteRemoteFile(false);
        }}
        onConfirm={() => void handleDelete()}
        title={t('mediaDeleteConfirm')}
        message={
          deleteTarget
            ? deleteTarget.provider === 'local'
              ? `${deleteTarget.name} — ${t('mediaConfirmDeleteLocal')}`
              : deleteTarget.provider === 'cloudinary' || deleteTarget.provider === 's3'
                ? `${deleteTarget.name} — ${deleteRemoteFile ? t('mediaConfirmDeleteRemote') : t('mediaConfirmDeleteKeepRemote')}`
                : deleteTarget.name
            : ''
        }
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />

      {/* 409 IN-USE DELETE PROTECTION MODAL */}
      <ResponsiveModal
        open={Boolean(deleteConflict)}
        onClose={() => setDeleteConflict(null)}
        title={t('mediaInUseModalTitle')}
        description={deleteConflict?.error}
        size="md"
        footer={
          deleteConflict && (
            <>
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setDeleteConflict(null)}
              >
                {t('close')}
              </Button>
              <Button
                type="button"
                size="md"
                disabled={archiving}
                onClick={() => void handleArchiveAsset(deleteConflict.item)}
              >
                {archiving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Archive className="h-3.5 w-3.5" />
                )}
                <span>{t('mediaArchiveInsteadBtn')}</span>
              </Button>
            </>
          )
        }
      >
        {deleteConflict && (
          <div className="space-y-2">
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('mediaInUseListHint')} ({deleteConflict.usageCount})
            </p>
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              {deleteConflict.usages.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {u.ownerLabel}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-500">
                      {u.ownerCollection} · {u.fieldPath}
                    </p>
                  </div>
                  <StatusBadge label={u.role} tone="info" />
                </div>
              ))}
            </div>
          </div>
        )}
      </ResponsiveModal>

      <ImageLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        items={lightboxImageItems}
        initialIndex={lightboxIndex}
      />
    </Page>
  );
}
