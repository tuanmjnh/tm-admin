'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Expand,
  FileText,
  Film,
  HardDrive,
  Link2,
  Loader2,
  Music,
  RefreshCw,
  Search,
  Star,
  Upload,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import type { LightboxImageItem } from '@/lib/imageUrl';
import { purgeLegacyMediaSyncStorageOnce } from '@/lib/mediaCacheCleanup';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ImageLightbox } from '@/components/tm-ui/ImageLightbox';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge, type StatusTone } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import type {
  MediaAssetItem,
  MediaFolderKey,
  MediaProviderKey,
  MediaProviderStatusDTO,
  MediaResourceTypeKey,
} from '@/components/admin/types';

export interface MediaPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (assets: MediaAssetItem[]) => void;
  multiple?: boolean;
  defaultFolder?: MediaFolderKey;
  resourceTypeFilter?: MediaResourceTypeKey | 'all';
  selectedUrls?: string[];
  title?: string;
}

const PROVIDER_TONE: Record<MediaProviderKey, StatusTone> = {
  local: 'success',
  link: 'info',
  cloudinary: 'accent',
  s3: 'warning',
  external: 'neutral',
};

function PickerThumb({ item }: { item: MediaAssetItem }) {
  const type = item.resourceType || 'image';
  if (type === 'model3d') {
    const extLabel = (item.format || item.extension || '3D').toUpperCase();
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-indigo-950/80 text-indigo-200">
        <Box className="h-6 w-6 text-indigo-300" />
        <span className="font-mono text-[10px] uppercase">{extLabel}</span>
      </div>
    );
  }
  if (type === 'document') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-100 text-slate-500 dark:bg-white/[0.04] dark:text-slate-400">
        <FileText className="h-6 w-6" />
        <span className="font-mono text-[10px] uppercase">PDF</span>
      </div>
    );
  }
  if (type === 'video') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-slate-900/80 text-slate-200">
        <Film className="h-6 w-6" />
        <span className="font-mono text-[10px] uppercase">VIDEO</span>
      </div>
    );
  }
  if (type === 'audio') {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-indigo-950/50 text-indigo-200">
        <Music className="h-6 w-6" />
        <span className="font-mono text-[10px] uppercase">AUDIO</span>
      </div>
    );
  }
  return (
    <SmartImage
      src={item.url}
      alt={item.name}
      preset="card"
      fit="cover"
      containerClassName="h-full w-full"
    />
  );
}

export function MediaPickerModal({
  open,
  onClose,
  onSelect,
  multiple = false,
  defaultFolder = 'products',
  resourceTypeFilter = 'all',
  selectedUrls = [],
  title,
}: MediaPickerModalProps) {
  const { locale, t } = useI18n();

  const [activeTab, setActiveTab] = useState<'library' | 'upload' | 'link'>('library');
  const [loading, setLoading] = useState(false);
  const [assets, setAssets] = useState<MediaAssetItem[]>([]);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [providers, setProviders] = useState<MediaProviderStatusDTO[]>([]);
  const [sourceFilter, setSourceFilter] = useState<'local' | 'cloudinary' | 's3' | 'link' | 'favorite'>('local');
  const [folderFilter, setFolderFilter] = useState<'all' | MediaFolderKey>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [linkCount, setLinkCount] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadNonce, setLoadNonce] = useState(0);
  const cursorRef = useRef<string | undefined>(undefined);
  const pageRef = useRef(1);
  const seqRef = useRef(0);
  const pickerScrollRef = useRef<HTMLDivElement | null>(null);
  const pickerSentinelRef = useRef<HTMLDivElement | null>(null);
  const pickerLoadGuardRef = useRef(false);

  // Upload state
  const [uploadProvider, setUploadProvider] = useState<'local' | 'cloudinary' | 's3'>('local');
  const [uploadFolder, setUploadFolder] = useState<MediaFolderKey>(defaultFolder);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Link history quick add
  const [linkUrl, setLinkUrl] = useState('');
  const [linkName, setLinkName] = useState('');
  const [linkNote, setLinkNote] = useState('');
  const [savingLink, setSavingLink] = useState(false);
  const [linkError, setLinkError] = useState('');

  const folderOptions = useMemo<Array<{ value: MediaFolderKey; label: string }>>(
    () => [
      { value: 'products', label: t('mediaFolderProducts') },
      { value: 'posts', label: t('mediaFolderPosts') },
      { value: 'branding', label: t('mediaFolderBranding') },
      { value: 'banners', label: t('mediaFolderBanners') },
      { value: 'documents', label: t('mediaFolderDocuments') },
      { value: 'general', label: t('mediaFolderGeneral') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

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

  const selectedUrlsKey = selectedUrls.join('\n');

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 280);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchSourcePage = useCallback(
    async (mode: 'reset' | 'more') => {
      if (mode === 'more' && (loadingMore || !hasMore)) return;
      const seq = mode === 'reset' ? ++seqRef.current : seqRef.current;
      if (mode === 'reset') {
        setLoading(true);
        cursorRef.current = undefined;
        pageRef.current = 1;
        setHasMore(false);
      } else {
        setLoadingMore(true);
      }
      try {
        const isBrowse =
          sourceFilter === 'local' ||
          sourceFilter === 'cloudinary' ||
          sourceFilter === 's3';
        let res: Response;
        if (isBrowse) {
          const params = new URLSearchParams({ provider: sourceFilter, limit: '20' });
          if (mode === 'more' && cursorRef.current) params.set('cursor', cursorRef.current);
          if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
          res = await apiFetch(`/api/media/browse?${params.toString()}`, { cache: 'no-store' });
        } else {
          const nextPage = mode === 'more' ? pageRef.current + 1 : 1;
          const params = new URLSearchParams({ page: String(nextPage), limit: '20' });
          if (sourceFilter === 'link') params.set('provider', 'link');
          if (sourceFilter === 'favorite') params.set('favorite', 'true');
          if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
          if (folderFilter !== 'all') params.set('folder', folderFilter);
          if (resourceTypeFilter !== 'all') params.set('resourceType', resourceTypeFilter);
          res = await apiFetch(`/api/media?${params.toString()}`, { cache: 'no-store' });
        }
        if (seq !== seqRef.current) return;
        const data = await res.json().catch(() => null);
        if (!res.ok || !data) return;

        const incoming: MediaAssetItem[] = Array.isArray(data.items) ? data.items : [];
        setAssets((prev) => {
          if (mode === 'reset') return incoming;
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...incoming.filter((item) => !seen.has(item.id))];
        });

        if (isBrowse) {
          const nextCursor =
            typeof data.nextCursor === 'string' && data.nextCursor ? data.nextCursor : undefined;
          cursorRef.current = nextCursor;
          setHasMore(Boolean(data.hasMore && nextCursor));
        } else {
          pageRef.current = Number(data.page) || (mode === 'more' ? pageRef.current + 1 : 1);
          setHasMore(Boolean(data.hasMore));
        }

        if (mode === 'reset') {
          const urls = selectedUrlsKey ? selectedUrlsKey.split('\n').filter(Boolean) : [];
          if (urls.length === 0) {
            setPickedIds([]);
          } else {
            const urlSet = new Set(urls);
            setPickedIds(incoming.filter((a) => urlSet.has(a.url)).map((a) => a.id));
          }
        }
      } catch {
        // Soft fail
      } finally {
        if (seq === seqRef.current) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [sourceFilter, debouncedSearch, folderFilter, resourceTypeFilter, selectedUrlsKey, loadingMore, hasMore]
  );

  const loadLibrary = useCallback(async () => {
    setLoadNonce((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!open || activeTab !== 'library' || !hasMore || loading) return;
    const sentinel = pickerSentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (pickerLoadGuardRef.current || loadingMore) return;
        pickerLoadGuardRef.current = true;
        void fetchSourcePage('more');
      },
      { root: pickerScrollRef.current, rootMargin: '200px 0px', threshold: 0 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [open, activeTab, hasMore, loading, loadingMore, assets.length, fetchSourcePage]);

  useEffect(() => {
    if (!loadingMore) pickerLoadGuardRef.current = false;
  }, [loadingMore]);

  useEffect(() => {
    if (!open) return;
    void purgeLegacyMediaSyncStorageOnce();
    setUploadFolder(defaultFolder);
    setUploadError('');
    setLinkError('');
    let cancelled = false;
    apiFetch('/api/media?limit=1', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.providers)) setProviders(data.providers);
        const byProvider = data.stats?.byProvider as Record<string, number> | undefined;
        if (byProvider) setLinkCount(Number(byProvider.link || 0));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, defaultFolder]);

  useEffect(() => {
    if (!open) return;
    void fetchSourcePage('reset');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, sourceFilter, debouncedSearch, folderFilter, resourceTypeFilter, loadNonce]);

  const cloudinaryReady = Boolean(providers.find((p) => p.key === 'cloudinary')?.configured);
  const s3Ready = Boolean(providers.find((p) => p.key === 's3')?.configured);

  useEffect(() => {
    if (providers.length === 0) return;
    if (sourceFilter === 'local' || sourceFilter === 'link' || sourceFilter === 'favorite') return;
    if (!providers.some((p) => p.key === sourceFilter && p.configured)) {
      setSourceFilter('local');
    }
  }, [providers, sourceFilter]);

  const sourceTabs = useMemo(() => {
    const list: Array<{ id: 'local' | 'cloudinary' | 's3' | 'link' | 'favorite'; label: string }> = [
      { id: 'local', label: t('mediaProviderLocal') },
    ];
    if (cloudinaryReady) {
      list.push({ id: 'cloudinary', label: t('mediaProviderCloudinary') });
    }
    if (s3Ready) {
      list.push({ id: 's3', label: t('mediaProviderS3') });
    }
    if (linkCount > 0 || sourceFilter === 'link') {
      list.push({ id: 'link', label: t('mediaProviderLink') });
    }
    list.push({ id: 'favorite', label: t('mediaFilterPinned') });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudinaryReady, s3Ready, linkCount, sourceFilter, locale]);

  const readyUploadProviders = useMemo(() => {
    const list: Array<{ key: 'local' | 'cloudinary' | 's3'; label: string }> = [
      { key: 'local', label: t('mediaProviderLocal') },
    ];
    if (cloudinaryReady) list.push({ key: 'cloudinary', label: t('mediaProviderCloudinary') });
    if (s3Ready) list.push({ key: 's3', label: t('mediaProviderS3') });
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloudinaryReady, s3Ready, locale]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (resourceTypeFilter !== 'all') {
        const type = a.resourceType || 'image';
        if (type !== resourceTypeFilter) return false;
      }
      if (sourceFilter === 'favorite' && !a.isFavorite) return false;
      if (sourceFilter !== 'favorite') {
        const p = a.provider || 'link';
        if (p !== sourceFilter) return false;
      }
      if (folderFilter !== 'all' && a.folder !== folderFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.url.toLowerCase().includes(q) ||
        (a.originHost || '').toLowerCase().includes(q) ||
        a.tags.some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [assets, resourceTypeFilter, sourceFilter, folderFilter, search]);

  const pickerLightboxItems = useMemo<LightboxImageItem[]>(() => {
    return filteredAssets
      .filter((a) => !a.resourceType || a.resourceType === 'image')
      .map((a) => ({
        id: a.id,
        src: a.url,
        fullSrc: a.url,
        title: a.name,
        alt: a.name,
        width: a.width > 0 ? a.width : undefined,
        height: a.height > 0 ? a.height : undefined,
        sizeBytes: a.sizeKb > 0 ? a.sizeKb * 1024 : undefined,
        provider: a.provider || 'link',
      }));
  }, [filteredAssets]);

  const openPickerLightbox = (item: MediaAssetItem) => {
    const idx = pickerLightboxItems.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      setLightboxIndex(idx);
      setLightboxOpen(true);
    }
  };

  const togglePick = (asset: MediaAssetItem) => {
    if (!multiple) {
      setPickedIds([asset.id]);
      return;
    }
    setPickedIds((prev) =>
      prev.includes(asset.id) ? prev.filter((id) => id !== asset.id) : [...prev, asset.id]
    );
  };

  const trackAndEmit = (chosen: MediaAssetItem[]) => {
    for (const item of chosen) {
      if (!item.libraryId) continue;
      void apiFetch(`/api/media/${encodeURIComponent(item.libraryId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackUsage: true }),
      }).catch(() => {});
    }
    onSelect(chosen);
    onClose();
  };

  const handleConfirmSelection = () => {
    const chosen = assets.filter((a) => pickedIds.includes(a.id));
    if (chosen.length === 0) return;
    trackAndEmit(chosen);
  };

  const handleFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    setUploadError('');
    try {
      const form = new FormData();
      form.append('provider', uploadProvider);
      form.append('folder', uploadFolder);
      Array.from(fileList)
        .slice(0, multiple ? 10 : 1)
        .forEach((f) => form.append('files', f));

      const res = await apiFetch('/api/media', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setUploadError(data.error || t('mediaErrUploadFailed'));
        return;
      }
      const createdList: MediaAssetItem[] = Array.isArray(data.items)
        ? data.items
        : data.item
          ? [data.item]
          : [];
      if (createdList.length > 0) {
        setAssets((prev) => [...createdList, ...prev]);
        trackAndEmit(multiple ? createdList : [createdList[0]]);
      }
    } catch {
      setUploadError(t('mediaErrServerConnect'));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveLink = async () => {
    const cleanUrl = linkUrl.trim();
    if (!cleanUrl) return;
    setSavingLink(true);
    setLinkError('');
    try {
      const res = await apiFetch('/api/media', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: cleanUrl,
          name: linkName.trim() || undefined,
          folder: uploadFolder,
          sourceNote: linkNote.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.item) {
        setLinkError(data.error || t('mediaErrInvalidUrl'));
        return;
      }
      const saved: MediaAssetItem = data.item;
      setAssets((prev) => [saved, ...prev.filter((a) => a.id !== saved.id)]);
      setLinkUrl('');
      setLinkName('');
      setLinkNote('');
      onSelect([saved]);
      onClose();
    } catch {
      setLinkError(t('mediaErrSaveLinkFailed'));
    } finally {
      setSavingLink(false);
    }
  };

  return (
    <ResponsiveModal
      open={open}
      onClose={onClose}
      title={title || t('mediaPickerTitle')}
      description={multiple ? t('mediaPickerDescMulti') : t('mediaPickerDescSingle')}
      size="xl"
      headerRight={
        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => void loadLibrary()}
          disabled={loading}
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
        </Button>
      }
      footer={
        activeTab === 'library' ? (
          <div className="flex w-full items-center justify-between gap-3">
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {t('mediaPickerSelectedCount')}: {pickedIds.length}
            </span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="md" onClick={onClose}>
                {t('cancel')}
              </Button>
              <Button
                type="button"
                size="md"
                disabled={pickedIds.length === 0}
                onClick={handleConfirmSelection}
              >
                {t('mediaPickerUseSelected')}
              </Button>
            </div>
          </div>
        ) : (
          <Button type="button" variant="outline" size="md" onClick={onClose}>
            {t('close')}
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--tm-hairline)] pb-3">
          <Button
            type="button"
            size="md"
            variant={activeTab === 'library' ? 'default' : 'outline'}
            onClick={() => setActiveTab('library')}
          >
            <HardDrive className="h-3.5 w-3.5" />
            <span>
              {t('mediaPickerTabLibrary')} ({assets.length})
            </span>
          </Button>
          <Button
            type="button"
            size="md"
            variant={activeTab === 'upload' ? 'default' : 'outline'}
            onClick={() => setActiveTab('upload')}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{t('mediaActionUpload')}</span>
          </Button>
          <Button
            type="button"
            size="md"
            variant={activeTab === 'link' ? 'default' : 'outline'}
            onClick={() => setActiveTab('link')}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>{t('mediaActionSaveLink')}</span>
          </Button>
        </div>

        {/* TAB 1: LIBRARY */}
        {activeTab === 'library' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <AppInput
                  type="text"
                  showCount={false}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('mediaSearchPlaceholder')}
                  className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                />
              </div>

              <div className="w-40">
                <AppSelect
                  value={folderFilter}
                  onChange={(e) => setFolderFilter(e.target.value as 'all' | MediaFolderKey)}
                  className="h-8 rounded-md text-xs"
                >
                  <option value="all">{t('mediaFolderAll')}</option>
                  {folderOptions.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </AppSelect>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {sourceTabs.map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={sourceFilter === tab.id ? 'default' : 'outline'}
                  onClick={() => setSourceFilter(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            {loading ? (
              <div className="flex h-48 items-center justify-center text-slate-500">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : filteredAssets.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--tm-hairline-strong)] text-center">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('mediaPickerEmpty')}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="md"
                    variant="outline"
                    onClick={() => setActiveTab('upload')}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{t('mediaActionUpload')}</span>
                  </Button>
                  <Button
                    type="button"
                    size="md"
                    variant="outline"
                    onClick={() => setActiveTab('link')}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{t('mediaActionSaveLink')}</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div ref={pickerScrollRef} className="max-h-[52vh] space-y-2.5 overflow-y-auto pr-1">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                {filteredAssets.map((item) => {
                  const selected = pickedIds.includes(item.id);
                  const providerKey = item.provider || 'link';
                  const isImage = !item.resourceType || item.resourceType === 'image';
                  return (
                    <div
                      key={item.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => togglePick(item)}
                      onDoubleClick={() => trackAndEmit([item])}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          togglePick(item);
                        }
                      }}
                      className={cn(
                        'group relative cursor-pointer overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500',
                        selected
                          ? 'border-indigo-500 ring-2 ring-indigo-500/35'
                          : 'border-[var(--tm-hairline)] hover:border-indigo-500/50'
                      )}
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-white/[0.04]">
                        <PickerThumb item={item} />
                        {selected && (
                          <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white shadow">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                        {isImage && (
                          <button
                            type="button"
                            aria-label={t('lightboxViewFullscreen')}
                            onClick={(e) => {
                              e.stopPropagation();
                              openPickerLightbox(item);
                            }}
                            className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-slate-950/65 text-white opacity-0 backdrop-blur-xs transition-opacity hover:bg-slate-950/90 group-hover:opacity-100"
                          >
                            <Expand className="h-3 w-3" />
                          </button>
                        )}
                        {item.isFavorite && (
                          <span className="absolute top-1.5 left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500/90 text-white">
                            <Star className="h-3 w-3 fill-current" />
                          </span>
                        )}
                      </div>
                      <div className="space-y-1 p-2">
                        <p className="truncate text-[11px] font-medium text-slate-900 dark:text-slate-100">
                          {item.name}
                        </p>
                        <div className="flex items-center justify-between gap-1">
                          <StatusBadge
                            label={providerLabel[providerKey]}
                            tone={PROVIDER_TONE[providerKey]}
                          />
                          <span className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                            {item.usageCount ? `×${item.usageCount}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
                {(hasMore || loadingMore) && (
                  <div
                    ref={pickerSentinelRef}
                    className="flex min-h-11 items-center justify-center gap-2 py-2 text-[11px] text-slate-500 dark:text-slate-400"
                  >
                    {loadingMore ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-500" />
                        <span>{t('loading')}</span>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void fetchSourcePage('more')}
                        className="h-7 rounded-md font-normal"
                      >
                        {t('loadMore')}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DIRECT UPLOAD */}
        {activeTab === 'upload' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {readyUploadProviders.length > 1 && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t('mediaStorageTarget')}
                  </p>
                  <div
                    className={cn(
                      'grid gap-1.5',
                      readyUploadProviders.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                    )}
                  >
                    {readyUploadProviders.map((p) => (
                      <Button
                        key={p.key}
                        type="button"
                        size="md"
                        variant={uploadProvider === p.key ? 'default' : 'outline'}
                        onClick={() => setUploadProvider(p.key)}
                      >
                        {p.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('mediaFieldFolder')}
                </p>
                <AppSelect
                  value={uploadFolder}
                  onChange={(e) => setUploadFolder(e.target.value as MediaFolderKey)}
                  className="h-9 rounded-md text-xs"
                >
                  {folderOptions.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </AppSelect>
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              multiple={multiple}
              accept={
                resourceTypeFilter === 'model3d'
                  ? '.glb,.gltf,.usdz,model/gltf-binary,model/gltf+json,model/vnd.usdz+zip'
                  : resourceTypeFilter === 'image'
                    ? 'image/jpeg,image/png,image/webp,image/gif,image/avif'
                    : 'image/jpeg,image/png,image/webp,image/gif,image/avif,application/pdf,video/mp4,video/webm,audio/mpeg,audio/wav,.glb,.gltf,.usdz'
              }
              onChange={(e) => void handleFileUpload(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="flex min-h-[140px] w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-subtle)]/40 px-4 text-center transition-colors hover:border-indigo-500"
            >
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
              ) : (
                <Upload className="h-6 w-6 text-slate-400" />
              )}
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {uploading ? t('mediaPickerUploading') : t('mediaPickerUploadPrompt')}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {t('mediaDropzoneHint')}
              </span>
            </button>

            {uploadError && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{uploadError}</p>
            )}
          </div>
        )}

        {/* TAB 3: QUICK SAVE EXTERNAL LINK */}
        {activeTab === 'link' && (
          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('mediaSingleUrlLabel')}
              </span>
              <AppInput
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder={t('mediaUrlPlaceholder')}
                className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('mediaPickerLinkNameOptional')}
                </span>
                <AppInput
                  type="text"
                  value={linkName}
                  onChange={(e) => setLinkName(e.target.value)}
                  placeholder={t('mediaPickerLinkNamePlaceholder')}
                  className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('mediaFieldFolder')}
                </span>
                <AppSelect
                  value={uploadFolder}
                  onChange={(e) => setUploadFolder(e.target.value as MediaFolderKey)}
                  className="mt-1.5 h-9 rounded-md text-xs"
                >
                  {folderOptions.map((f) => (
                    <option key={f.value} value={f.value}>
                      {f.label}
                    </option>
                  ))}
                </AppSelect>
              </label>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('mediaFieldSourceNote')}
              </span>
              <AppInput
                type="text"
                value={linkNote}
                onChange={(e) => setLinkNote(e.target.value)}
                placeholder={t('mediaFieldSourceNotePlaceholder')}
                className="mt-1.5 h-9 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>

            {linkError && <p className="text-xs text-rose-600 dark:text-rose-400">{linkError}</p>}

            <div className="flex justify-end pt-1">
              <Button
                type="button"
                size="md"
                disabled={!linkUrl.trim() || savingLink}
                onClick={() => void handleSaveLink()}
              >
                {savingLink ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                <span>{t('mediaPickerSaveAndSelect')}</span>
              </Button>
            </div>
          </div>
        )}
      </div>

      <ImageLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        items={pickerLightboxItems}
        initialIndex={lightboxIndex}
      />
    </ResponsiveModal>
  );
}
