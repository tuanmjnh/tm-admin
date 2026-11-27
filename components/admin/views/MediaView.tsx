'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ChevronDown,
  Copy,
  Edit3,
  FileJson,
  Filter,
  FolderOpen,
  MoreHorizontal,
  Plus,
  Trash2,
  Upload,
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
import type { PageAction, ViewMode } from '@/components/tm-ui/types';
import type { MediaAssetItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

interface MediaViewProps {
  assets: MediaAssetItem[];
  setAssets: React.Dispatch<React.SetStateAction<MediaAssetItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

function isNextImageCompatible(url: string): boolean {
  return url.startsWith('https://picsum.photos/') || url.startsWith('/');
}

function MediaThumbnail({ src, alt }: { src: string; alt: string }) {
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
    // Fallback for local data:image/ previews or user-supplied custom URLs
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
}

export function MediaView({ assets, setAssets, dbConnected, showToast }: MediaViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<'all' | MediaAssetItem['folder']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Add / Edit Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MediaAssetItem | null>(null);
  const [altLocale, setAltLocale] = useState<string>(defaultContentLocale);
  const [draftName, setDraftName] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftFolder, setDraftFolder] = useState<MediaAssetItem['folder']>('products');
  const [draftAlt, setDraftAlt] = useState<LocalizedText>({});
  const [draftTags, setDraftTags] = useState('');
  const [draftSizeKb, setDraftSizeKb] = useState(220);
  const [draftWidth, setDraftWidth] = useState(1200);
  const [draftHeight, setDraftHeight] = useState(800);
  const [deleteTarget, setDeleteTarget] = useState<MediaAssetItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const folderLabel: Record<MediaAssetItem['folder'], string> = {
    products: t('mediaFolderProducts'),
    posts: t('mediaFolderPosts'),
    branding: t('mediaFolderBranding'),
    general: t('mediaFolderGeneral'),
  };

  const openCreate = () => {
    setEditing(null);
    setAltLocale(defaultContentLocale);
    setDraftName('');
    setDraftUrl('');
    setDraftFolder('products');
    setDraftAlt({});
    setDraftTags('');
    setDraftSizeKb(220);
    setDraftWidth(1200);
    setDraftHeight(800);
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
    setDraftSizeKb(item.sizeKb);
    setDraftWidth(item.width);
    setDraftHeight(item.height);
    setFormOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDraftName(file.name);
    setDraftSizeKb(Math.max(1, Math.round(file.size / 1024)));
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(t('mediaCopiedUrl'));
    } catch {
      showToast(t('mediaCopiedUrl'));
    }
  };

  const handleSave = async () => {
    const cleanName = draftName.trim();
    const cleanUrl = draftUrl.trim();
    if (!cleanName || !cleanUrl) return;
    const tags = draftTags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      name: cleanName,
      url: cleanUrl,
      folder: draftFolder,
      sizeKb: draftSizeKb,
      width: draftWidth,
      height: draftHeight,
      alt: draftAlt,
      tags,
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/media/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setAssets((prev) => prev.map((a) => (a.id === editing.id ? data.item : a)));
              setFormOpen(false);
              showToast(t('toastSavedMedia'));
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      setAssets((prev) => prev.map((a) => (a.id === editing.id ? { ...a, ...payload } : a)));
      setFormOpen(false);
      showToast(t('toastSavedMedia'));
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/media', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setAssets((prev) => [data.item, ...prev]);
              setFormOpen(false);
              showToast(t('toastSavedMedia'));
              return;
            }
          }
        } catch {
          // Fall through
        }
      }
      const created: MediaAssetItem = {
        id: `med-${Date.now()}`,
        ...payload,
        mimeType: 'image/jpeg',
        uploadedBy: 'Minh Tuấn',
        createdAt: '25/11/2026',
      };
      setAssets((prev) => [created, ...prev]);
      setFormOpen(false);
      showToast(t('toastSavedMedia'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setAssets((prev) => prev.filter((a) => a.id !== id));
    if (dbConnected) {
      try {
        await apiFetch(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
      } catch {
        // Ignore
      }
    }
    setDeleteTarget(null);
    showToast(t('toastDeletedMedia'));
  };

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (folderFilter !== 'all' && a.folder !== folderFilter) return false;
      if (!q) return true;
      const inAlt = Object.values(a.alt).some((v) => v.toLowerCase().includes(q));
      const inTags = a.tags.some((tg) => tg.toLowerCase().includes(q));
      return a.name.toLowerCase().includes(q) || inAlt || inTags;
    });
  }, [assets, search, folderFilter]);

  const totalSizeMb = useMemo(() => {
    const kb = assets.reduce((sum, a) => sum + a.sizeKb, 0);
    return (kb / 1024).toFixed(2);
  }, [assets]);

  const folderFilterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('mediaFolderAll'), onSelect: () => setFolderFilter('all') },
      { id: 'products', label: t('mediaFolderProducts'), onSelect: () => setFolderFilter('products') },
      { id: 'posts', label: t('mediaFolderPosts'), onSelect: () => setFolderFilter('posts') },
      { id: 'branding', label: t('mediaFolderBranding'), onSelect: () => setFolderFilter('branding') },
      { id: 'general', label: t('mediaFolderGeneral'), onSelect: () => setFolderFilter('general') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const activeFolderLabel =
    folderFilter === 'all' ? t('mediaFolderAll') : folderLabel[folderFilter];

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'add-media',
        label: t('actionAddMedia'),
        icon: Plus,
        primary: true,
        onSelect: openCreate,
      },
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
    [locale, defaultContentLocale, filteredAssets]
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
      onSelect: () => void handleCopyUrl(item.url),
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
    <Page
      title={t('mediaTitle')}
      subtitle={t('mediaSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('mediaSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={folderFilterActions}
          align="left"
          sheetTitle={t('mediaFieldFolder')}
          widthClass="w-48"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/85 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>{activeFolderLabel}</span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filteredAssets.length} / {assets.length} {t('recordsCount')}
        </span>
      }
      footerRight={<span className="font-mono tabular-nums">{totalSizeMb} MB</span>}
    >
      <div className="space-y-4">
        <BentoGrid>
          <BentoCard span={4} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('mediaFolderAll')}</p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {assets.length}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={4} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('mediaFolderProducts')}
              </p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {assets.filter((a) => a.folder === 'products').length}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={4} spanSm={6} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('mediaSize')}</p>
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                {totalSizeMb} MB
              </p>
            </div>
          </BentoCard>
        </BentoGrid>

        {viewMode === 'grid' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredAssets.map((item) => {
              const altText =
                resolveLocalized(item.alt, locale, defaultContentLocale) || item.name;
              return (
                <article
                  key={item.id}
                  className="glass-panel group overflow-hidden transition-colors hover:border-indigo-500/40"
                >
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="relative block aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-white/[0.04]"
                  >
                    <MediaThumbnail src={item.url} alt={altText} />
                  </button>
                  <div className="flex items-start justify-between gap-2 p-3.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {folderLabel[item.folder]} · {item.width}×{item.height} · {item.sizeKb} KB
                      </p>
                    </button>
                    <DropdownMenu
                      actions={rowMenuFor(item)}
                      sheetTitle={item.name}
                      widthClass="w-44"
                      trigger={({ toggle }) => (
                        <button
                          type="button"
                          onClick={toggle}
                          aria-label={item.name}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      )}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="glass-panel divide-y divide-slate-200/70 overflow-hidden dark:divide-white/[0.06]">
            {filteredAssets.map((item) => {
              const altText =
                resolveLocalized(item.alt, locale, defaultContentLocale) || item.name;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-white/[0.05]">
                      <MediaThumbnail src={item.url} alt={altText} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {altText}
                      </p>
                    </div>
                  </button>
                  <div className="hidden items-center gap-4 text-xs text-slate-500 dark:text-slate-400 sm:flex">
                    <span className="inline-flex items-center gap-1">
                      <FolderOpen className="h-3.5 w-3.5" />
                      {folderLabel[item.folder]}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums">{item.sizeKb} KB</span>
                  </div>
                  <DropdownMenu
                    actions={rowMenuFor(item)}
                    sheetTitle={item.name}
                    widthClass="w-44"
                    trigger={({ toggle }) => (
                      <button
                        type="button"
                        onClick={toggle}
                        aria-label={item.name}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    )}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD / EDIT ASSET SLIDEOVER */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('mediaEditTitle') : t('mediaAddTitle')}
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
              disabled={!draftName.trim() || !draftUrl.trim()}
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {draftUrl && (
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 dark:border-white/10 dark:bg-white/[0.03]">
              <MediaThumbnail src={draftUrl} alt={draftName || 'Preview'} />
            </div>
          )}

          <div>
            <AppInput
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-500 hover:text-indigo-600 dark:border-white/15 dark:bg-white/[0.02] dark:text-slate-300 dark:hover:border-indigo-400"
            >
              <Upload className="h-4 w-4" />
              <span>{t('mediaUploadLocal')}</span>
            </button>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('mediaOrUrl')}
            </span>
            <AppInput
              type="text"
              value={draftUrl}
              onChange={(e) => setDraftUrl(e.target.value)}
              placeholder="https://picsum.photos/seed/product-1/1200/800"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('mediaFieldName')}
              </span>
              <AppInput
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="banner-product.jpg"
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('mediaFieldFolder')}
              </span>
              <AppSelect
                value={draftFolder}
                onChange={(e) => setDraftFolder(e.target.value as MediaAssetItem['folder'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="products">{t('mediaFolderProducts')}</option>
                <option value="posts">{t('mediaFolderPosts')}</option>
                <option value="branding">{t('mediaFolderBranding')}</option>
                <option value="general">{t('mediaFolderGeneral')}</option>
              </AppSelect>
            </label>
          </div>

          <div className="rounded-xl border border-slate-200/80 p-3 dark:border-white/10">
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
              value={draftAlt[altLocale] ?? ''}
              onChange={(e) =>
                setDraftAlt((prev) => ({ ...prev, [altLocale]: e.target.value }))
              }
              className="mt-2 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('mediaFieldTags')}
            </span>
            <AppInput
              type="text"
              value={draftTags}
              onChange={(e) => setDraftTags(e.target.value)}
              placeholder="pos, banner, 2026"
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={t('mediaDeleteConfirm')}
        message={deleteTarget?.name ?? ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
