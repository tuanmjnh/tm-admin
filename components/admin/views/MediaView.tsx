'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ChevronDown,
  Cloud,
  Copy,
  Database,
  Edit3,
  ExternalLink,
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
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { resolveLocalized, type LocalizedText } from '@/lib/i18n/messages';
import { useServerPaginatedResource } from '@/components/admin/useServerPaginatedResource';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ServerPaginationBar } from '@/components/tm-ui/ServerPaginationBar';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import type {
  MediaAssetItem,
  MediaFolderKey,
  MediaProviderKey,
  MediaProviderStatusDTO,
} from '../types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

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

function isNextImageCompatible(url: string): boolean {
  return (
    url.startsWith('https://picsum.photos/') ||
    url.startsWith('https://res.cloudinary.com/')
  );
}

function MediaThumbnail({
  src,
  alt,
  resourceType,
}: {
  src: string;
  alt: string;
  resourceType?: MediaAssetItem['resourceType'];
}) {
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
  if (isNextImageCompatible(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
        referrerPolicy="no-referrer"
        className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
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
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [providers, setProviders] = useState<MediaProviderStatusDTO[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [syncingProvider, setSyncingProvider] = useState<string | null>(null);

  const mediaFilters = useMemo(
    () => ({
      folder: folderFilter !== 'all' ? folderFilter : undefined,
      provider:
        providerFilter !== 'all' && providerFilter !== 'favorite' ? providerFilter : undefined,
      favorite: providerFilter === 'favorite' ? 'true' : undefined,
    }),
    [folderFilter, providerFilter]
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

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetItem | null>(null);
  const [deleteRemoteFile, setDeleteRemoteFile] = useState(false);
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
    setFormError('');
    setFormOpen(true);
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

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    const query = deleteRemoteFile ? '?deleteRemote=true' : '';
    setAssets((prev) => prev.filter((a) => a.id !== id));
    if (dbConnected) {
      try {
        await apiFetch(`/api/media/${encodeURIComponent(id)}${query}`, { method: 'DELETE' });
      } catch {
        // Ignore
      }
    }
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
  }, [dbConnected, paginatedMedia.items, assets, search, providerFilter, folderFilter]);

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
          return (
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative h-10 w-14 shrink-0 overflow-hidden rounded-md bg-slate-100 dark:bg-white/[0.05]">
                <MediaThumbnail
                  src={item.url}
                  alt={item.name}
                  resourceType={item.resourceType}
                />
              </div>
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
    (folderFilter === 'all' ? 0 : 1) + (providerFilter === 'all' ? 0 : 1);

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
      }}
      filters={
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
                    onClick={() => openEdit(item)}
                    className="relative block h-full w-full"
                  >
                    <MediaThumbnail
                      src={item.url}
                      alt={altText}
                      resourceType={item.resourceType}
                    />
                  </button>
                  <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1">
                    <StatusBadge label={providerLabel[p]} tone={PROVIDER_TONE[p]} />
                  </div>
                  <button
                    type="button"
                    aria-label={t('mediaPinFavorite')}
                    onClick={() => void handleToggleFavorite(item)}
                    className={cn(
                      'absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-md border backdrop-blur-xs transition-colors',
                      item.isFavorite
                        ? 'border-amber-400/60 bg-amber-500/90 text-white'
                        : 'border-white/20 bg-slate-900/45 text-white/80 opacity-0 hover:bg-slate-900/70 group-hover:opacity-100'
                    )}
                  >
                    <Star className={cn('h-3.5 w-3.5', item.isFavorite && 'fill-current')} />
                  </button>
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
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.03]">
                <MediaThumbnail
                  src={draftUrl || editing.url}
                  alt={draftName || editing.name}
                  resourceType={editing.resourceType}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/40 px-3 py-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={providerLabel[editing.provider || 'link']}
                    tone={PROVIDER_TONE[editing.provider || 'link']}
                  />
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    {editing.width > 0 ? `${editing.width}×${editing.height}px · ` : ''}
                    {editing.sizeKb > 0 ? `${editing.sizeKb} KB · ` : ''}
                    ×{editing.usageCount ?? 1} {t('mediaUsesUnit')}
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
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf,video/mp4,video/webm,audio/mpeg,audio/wav"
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
    </Page>
  );
}
