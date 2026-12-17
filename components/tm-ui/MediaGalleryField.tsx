'use client';

import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Link2,
  Plus,
  Star,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useI18n } from './I18nProvider';
import { MediaPickerModal } from './MediaPickerModal';
import { SmartImage } from './SmartImage';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import type { MediaFolderKey } from '@/components/admin/types';

export interface MediaGalleryFieldProps {
  thumbnail: string;
  onThumbnailChange: (url: string) => void;
  thumbnailLabel?: string;
  gallery?: string[];
  onGalleryChange?: (urls: string[]) => void;
  /** Hide gallery section if only single thumbnail is needed */
  showGallery?: boolean;
  maxGalleryItems?: number;
  defaultFolder?: MediaFolderKey;
  className?: string;
}

export function MediaGalleryField({
  thumbnail,
  onThumbnailChange,
  thumbnailLabel,
  gallery = [],
  onGalleryChange,
  showGallery = true,
  maxGalleryItems = 20,
  defaultFolder = 'products',
  className,
}: MediaGalleryFieldProps) {
  const { t } = useI18n();
  const [pickerMode, setPickerMode] = useState<'thumbnail' | 'gallery' | null>(null);
  const [showThumbUrlInput, setShowThumbUrlInput] = useState(false);
  const [galleryUrlInput, setGalleryUrlInput] = useState('');
  const [showGalleryUrlInput, setShowGalleryUrlInput] = useState(false);

  const combinedLightbox = [
    ...(thumbnail ? [thumbnail] : []),
    ...gallery.filter((url) => url && url !== thumbnail),
  ];

  const handleMoveGalleryItem = (index: number, direction: -1 | 1) => {
    if (!onGalleryChange) return;
    const nextIdx = index + direction;
    if (nextIdx < 0 || nextIdx >= gallery.length) return;
    const next = [...gallery];
    const [moved] = next.splice(index, 1);
    next.splice(nextIdx, 0, moved);
    onGalleryChange(next);
  };

  const handleAddGalleryUrl = () => {
    if (!onGalleryChange) return;
    const clean = galleryUrlInput.trim();
    if (!clean) return;
    const merged = Array.from(new Set([...gallery, clean])).slice(0, maxGalleryItems);
    onGalleryChange(merged);
    if (!thumbnail) onThumbnailChange(clean);
    setGalleryUrlInput('');
    setShowGalleryUrlInput(false);
  };

  return (
    <div className={cn('space-y-4', className)}>
      {/* Primary Thumbnail */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {thumbnailLabel || t('prodThumbTitle')}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setPickerMode('thumbnail')}
              className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{t('prodPickMediaBtn')}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant={showThumbUrlInput ? 'default' : 'outline'}
              onClick={() => setShowThumbUrlInput((v) => !v)}
              title={t('mediaFieldPasteUrl')}
              className="h-7 w-7 rounded-md p-0 font-normal"
            >
              <Link2 className="h-3.5 w-3.5" />
            </Button>
            {thumbnail && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onThumbnailChange('')}
                title={t('prodClearBtn')}
                className="h-7 w-7 rounded-md p-0 font-normal text-rose-600 hover:text-rose-700"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-100 dark:bg-white/[0.04]">
          {thumbnail ? (
            <SmartImage
              src={thumbnail}
              alt={t('prodThumbTitle')}
              preset="preview"
              fit="cover"
              zoomable
              lightboxItems={combinedLightbox}
              lightboxIndex={0}
              containerClassName="h-full w-full"
            />
          ) : (
            <button
              type="button"
              onClick={() => setPickerMode('thumbnail')}
              className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-400 transition-colors hover:bg-slate-200/50 hover:text-slate-600 dark:hover:bg-white/[0.04] dark:hover:text-slate-300"
            >
              <ImageIcon className="h-6 w-6 opacity-70" />
              <span className="text-xs">{t('mediaFieldEmptyThumb')}</span>
            </button>
          )}
        </div>

        {showThumbUrlInput && (
          <AppInput
            type="text"
            showCount={false}
            value={thumbnail}
            onChange={(e) => onThumbnailChange(e.target.value)}
            placeholder="https://... /api/media/file/..."
            className="h-8 w-full rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 font-mono text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
          />
        )}
      </div>

      {/* Multi-Image Gallery */}
      {showGallery && onGalleryChange && (
        <div className="space-y-2.5 border-t border-[var(--tm-hairline)] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('prodGalleryTitle')}{' '}
              <span className="font-mono text-[11px] font-normal tabular-nums text-slate-500">
                ({gallery.length}/{maxGalleryItems})
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPickerMode('gallery')}
                className="h-7 gap-1 rounded-md px-2 text-xs font-normal"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{t('prodGalleryAddBtn')}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={showGalleryUrlInput ? 'default' : 'outline'}
                onClick={() => setShowGalleryUrlInput((v) => !v)}
                title={t('mediaFieldAddUrl')}
                className="h-7 w-7 rounded-md p-0 font-normal"
              >
                <Link2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {showGalleryUrlInput && (
            <div className="flex items-center gap-1.5">
              <AppInput
                type="text"
                showCount={false}
                value={galleryUrlInput}
                onChange={(e) => setGalleryUrlInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddGalleryUrl();
                  }
                }}
                placeholder="https://... /api/media/file/..."
                className="h-8 flex-1 rounded-md border border-[var(--tm-hairline-strong)] bg-white px-2.5 font-mono text-xs text-slate-900 dark:bg-[#0d1017] dark:text-slate-100"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleAddGalleryUrl}
                className="h-8 shrink-0 rounded-md px-2.5 text-xs font-normal"
              >
                {t('mediaFieldAddBtn')}
              </Button>
            </div>
          )}

          {gallery.length === 0 ? (
            <button
              type="button"
              onClick={() => setPickerMode('gallery')}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--tm-hairline-strong)] py-5 text-xs text-slate-500 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-400"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t('prodGalleryEmpty')}</span>
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {gallery.map((imgUrl, idx) => {
                const isPrimary = thumbnail === imgUrl;
                return (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className={cn(
                      'group relative aspect-square overflow-hidden rounded-lg border bg-slate-100 dark:bg-white/[0.04]',
                      isPrimary
                        ? 'border-indigo-500 ring-1 ring-indigo-500/40'
                        : 'border-[var(--tm-hairline)]'
                    )}
                  >
                    <SmartImage
                      src={imgUrl}
                      alt={`${t('prodGalleryTitle')} ${idx + 1}`}
                      preset="thumb"
                      fit="cover"
                      zoomable
                      showZoomHint={false}
                      lightboxItems={gallery}
                      lightboxIndex={idx}
                      containerClassName="h-full w-full"
                    />
                    <div className="absolute inset-x-1 top-1 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        title={t('prodSetThumbTitle')}
                        onClick={() => onThumbnailChange(imgUrl)}
                        className={cn(
                          'flex h-6 w-6 items-center justify-center rounded-md transition-colors',
                          isPrimary
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-900/70 text-amber-300 hover:bg-slate-900'
                        )}
                      >
                        <Star className={cn('h-3 w-3', isPrimary && 'fill-current')} />
                      </button>
                      <button
                        type="button"
                        title={t('prodRemoveImgTitle')}
                        onClick={() => onGalleryChange(gallery.filter((_, i) => i !== idx))}
                        className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/70 text-rose-300 hover:bg-rose-600 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    {gallery.length > 1 && (
                      <div className="absolute inset-x-1 bottom-1 flex items-center justify-between opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveGalleryItem(idx, -1)}
                          aria-label={t('mediaFieldMoveLeft')}
                          className="flex h-5 w-5 items-center justify-center rounded bg-slate-900/75 text-white disabled:opacity-30"
                        >
                          <ChevronLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === gallery.length - 1}
                          onClick={() => handleMoveGalleryItem(idx, 1)}
                          aria-label={t('mediaFieldMoveRight')}
                          className="flex h-5 w-5 items-center justify-center rounded bg-slate-900/75 text-white disabled:opacity-30"
                        >
                          <ChevronRight className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <MediaPickerModal
        open={Boolean(pickerMode)}
        onClose={() => setPickerMode(null)}
        multiple={pickerMode === 'gallery'}
        defaultFolder={defaultFolder}
        resourceTypeFilter="image"
        selectedUrls={
          pickerMode === 'thumbnail' ? (thumbnail ? [thumbnail] : []) : gallery
        }
        onSelect={(picked) => {
          if (!pickerMode || picked.length === 0) return;
          if (pickerMode === 'thumbnail') {
            onThumbnailChange(picked[0].url);
          } else if (pickerMode === 'gallery' && onGalleryChange) {
            const urls = picked.map((p) => p.url);
            const merged = Array.from(new Set([...gallery, ...urls])).slice(0, maxGalleryItems);
            onGalleryChange(merged);
            if (!thumbnail && merged[0]) {
              onThumbnailChange(merged[0]);
            }
          }
          setPickerMode(null);
        }}
      />
    </div>
  );
}
