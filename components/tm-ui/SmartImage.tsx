'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Expand, ImageOff, Images } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  IMAGE_PRESETS,
  buildImageSrcSet,
  getOptimizedImageUrl,
  normalizeLightboxItems,
  sanitizeImageSrc,
  type ImagePreset,
  type LightboxImageItem,
} from '@/lib/imageUrl';
import { ImageLightbox } from './ImageLightbox';
import { useI18n } from './I18nProvider';

export interface SmartImageProps {
  src?: string | null;
  /** Optional explicit full-size URL used when opening fullscreen lightbox */
  fullSrc?: string | null;
  alt: string;
  title?: string;
  caption?: string;
  /** Semantic size preset controlling download resolution (default: 'card') */
  preset?: ImagePreset;
  /** Override requested width in px */
  width?: number;
  /** Optional height in px (used for smart cover crop on Cloudinary) */
  height?: number;
  /** Override quality (40-100) */
  quality?: number;
  /** Custom responsive `sizes` attribute */
  sizes?: string;
  /** Object fit mode (default: 'cover') */
  fit?: 'cover' | 'contain';
  /** High-priority above-the-fold loading (disables lazy load) */
  priority?: boolean;
  /** Bypass image resizer and render raw src */
  unoptimized?: boolean;
  /** Enable click-to-open fullscreen ImageLightbox (single or multi-image) */
  zoomable?: boolean;
  /** Optional multi-image list for slideshow when `zoomable` is enabled */
  lightboxItems?: Array<string | LightboxImageItem | null | undefined>;
  /** Initial index inside `lightboxItems` when clicked */
  lightboxIndex?: number;
  /** Optional external click handler instead of built-in lightbox */
  onOpenLightbox?: () => void;
  /** Show subtle expand icon on hover when zoomable (default: true) */
  showZoomHint?: boolean;
  /** Container classes (dimensions, border-radius, aspect ratio) */
  containerClassName?: string;
  /** Img element classes */
  className?: string;
  /** Custom fallback icon when src is missing or fails to load */
  fallbackIcon?: React.ReactNode;
}

export function SmartImage({
  src,
  fullSrc,
  alt,
  title,
  caption,
  preset = 'card',
  width,
  height,
  quality,
  sizes,
  fit = 'cover',
  priority = false,
  unoptimized = false,
  zoomable = false,
  lightboxItems,
  lightboxIndex = 0,
  onOpenLightbox,
  showZoomHint = true,
  containerClassName,
  className,
  fallbackIcon,
}: SmartImageProps) {
  const { t } = useI18n();
  const cleanRawSrc = sanitizeImageSrc(src);
  const cleanFullSrc = sanitizeImageSrc(fullSrc) || cleanRawSrc;

  const [prevRawSrc, setPrevRawSrc] = useState(cleanRawSrc);
  const [useRawFallback, setUseRawFallback] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState('');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  if (prevRawSrc !== cleanRawSrc) {
    setPrevRawSrc(cleanRawSrc);
    setUseRawFallback(false);
    setFailed(false);
  }

  const transformOptions = useMemo(
    () => ({
      preset,
      width,
      height,
      quality,
      fit,
      unoptimized,
    }),
    [preset, width, height, quality, fit, unoptimized]
  );

  const resolvedSrc = useMemo(() => {
    if (!cleanRawSrc) return '';
    if (useRawFallback) return cleanRawSrc;
    return getOptimizedImageUrl(cleanRawSrc, transformOptions);
  }, [cleanRawSrc, useRawFallback, transformOptions]);

  const resolvedSrcSet = useMemo(() => {
    if (!cleanRawSrc || useRawFallback) return undefined;
    return buildImageSrcSet(cleanRawSrc, transformOptions);
  }, [cleanRawSrc, useRawFallback, transformOptions]);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !resolvedSrc || failed) return;
    if (img.complete) {
      if (img.naturalWidth > 0) {
        setLoadedSrc(resolvedSrc);
      } else if (!useRawFallback && resolvedSrc !== cleanRawSrc) {
        setUseRawFallback(true);
      } else {
        setFailed(true);
      }
    }
  }, [resolvedSrc, cleanRawSrc, useRawFallback, failed]);

  const resolvedSizes = sizes ?? IMAGE_PRESETS[preset].sizes;
  const isLoaded = loadedSrc === resolvedSrc && resolvedSrc !== '';

  const resolvedLightboxItems = useMemo<LightboxImageItem[]>(() => {
    if (!zoomable || onOpenLightbox) return [];
    if (lightboxItems && lightboxItems.length > 0) {
      return normalizeLightboxItems(lightboxItems, alt);
    }
    if (!cleanRawSrc) return [];
    return [
      {
        src: cleanRawSrc,
        fullSrc: cleanFullSrc,
        thumbSrc: resolvedSrc || cleanRawSrc,
        alt,
        title,
        caption,
      },
    ];
  }, [zoomable, onOpenLightbox, lightboxItems, alt, cleanRawSrc, cleanFullSrc, resolvedSrc, title, caption]);

  const canZoom = Boolean((zoomable || onOpenLightbox) && cleanRawSrc && !failed);

  const handleActivateZoom = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (!canZoom) return;
    e.stopPropagation();
    if (onOpenLightbox) {
      onOpenLightbox();
    } else if (resolvedLightboxItems.length > 0) {
      setLightboxOpen(true);
    }
  };

  if (!cleanRawSrc || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center overflow-hidden bg-slate-100 text-slate-400 dark:bg-white/[0.04] dark:text-slate-500',
          containerClassName
        )}
        aria-label={alt || undefined}
      >
        {fallbackIcon ?? <ImageOff className="h-5 w-5 opacity-70" />}
      </div>
    );
  }

  const imageNode = (
    <>
      {!isLoaded && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 animate-pulse bg-slate-200/75 dark:bg-white/[0.06]"
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={resolvedSrc}
        srcSet={resolvedSrcSet}
        sizes={resolvedSrcSet ? resolvedSizes : undefined}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onLoad={() => setLoadedSrc(resolvedSrc)}
        onError={() => {
          if (!useRawFallback && resolvedSrc !== cleanRawSrc) {
            setUseRawFallback(true);
          } else {
            setFailed(true);
          }
        }}
        className={cn(
          'h-full w-full transition-opacity duration-200',
          fit === 'contain' ? 'object-contain' : 'object-cover',
          isLoaded ? 'opacity-100' : 'opacity-0',
          className
        )}
      />
    </>
  );

  return (
    <>
      {canZoom ? (
        <div
          role="button"
          tabIndex={0}
          onClick={handleActivateZoom}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleActivateZoom(e);
            }
          }}
          aria-label={t('lightboxViewFullscreen')}
          className={cn(
            'group/smart-img relative cursor-zoom-in overflow-hidden bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-white/[0.04]',
            containerClassName
          )}
        >
          {imageNode}
          {showZoomHint && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/15 bg-slate-950/65 text-white opacity-0 backdrop-blur-sm transition-opacity duration-150 group-hover/smart-img:opacity-100"
            >
              <Expand className="h-3.5 w-3.5" />
            </span>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'relative overflow-hidden bg-slate-100 dark:bg-white/[0.04]',
            containerClassName
          )}
        >
          {imageNode}
        </div>
      )}

      {zoomable && !onOpenLightbox && resolvedLightboxItems.length > 0 && (
        <ImageLightbox
          open={lightboxOpen}
          onOpenChange={setLightboxOpen}
          items={resolvedLightboxItems}
          initialIndex={lightboxIndex}
        />
      )}
    </>
  );
}

export interface ImageGalleryProps {
  /** Supports 1 image or multiple images */
  items:
    | string
    | LightboxImageItem
    | Array<string | LightboxImageItem | null | undefined>;
  alt?: string;
  /**
   * - `hero-thumbs`: large preview + selectable thumbnail rail below (ideal for product/post previews)
   * - `grid`: responsive grid of image cards
   * - `strip`: compact horizontal row of thumbnails
   */
  layout?: 'hero-thumbs' | 'grid' | 'strip';
  /** Preset for primary / grid images (default: 'preview' for hero-thumbs, 'card' for grid, 'thumb' for strip) */
  preset?: ImagePreset;
  /** Preset for thumbnails in `hero-thumbs` mode (default: 'thumb') */
  thumbPreset?: ImagePreset;
  /** Aspect ratio class for hero image in `hero-thumbs` (default: 'aspect-[16/10]') */
  heroAspectClassName?: string;
  /** Custom grid columns class in `grid` layout */
  gridClassName?: string;
  className?: string;
  slideshowIntervalMs?: number;
  emptyFallback?: React.ReactNode;
}

export function ImageGallery({
  items: rawItems,
  alt = '',
  layout = 'hero-thumbs',
  preset,
  thumbPreset = 'thumb',
  heroAspectClassName = 'aspect-[16/10]',
  gridClassName = 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4',
  className,
  slideshowIntervalMs = 4000,
  emptyFallback,
}: ImageGalleryProps) {
  const { t } = useI18n();
  const items = useMemo(() => {
    const arr = Array.isArray(rawItems) ? rawItems : [rawItems];
    return normalizeLightboxItems(arr, alt);
  }, [rawItems, alt]);

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxStartIndex, setLightboxStartIndex] = useState(0);

  const safeSelected = Math.max(0, Math.min(selectedIndex, Math.max(0, items.length - 1)));

  const openSlideshowAt = (idx: number) => {
    setLightboxStartIndex(idx);
    setLightboxOpen(true);
  };

  if (items.length === 0) {
    if (emptyFallback) return <>{emptyFallback}</>;
    return (
      <div
        className={cn(
          'flex h-40 items-center justify-center rounded-xl border border-dashed border-slate-200/80 bg-slate-50/70 text-slate-400 dark:border-white/[0.08] dark:bg-white/[0.02]',
          className
        )}
      >
        <ImageOff className="h-6 w-6 opacity-60" />
      </div>
    );
  }

  if (layout === 'strip') {
    const stripPreset = preset ?? 'thumb';
    return (
      <>
        <div className={cn('flex items-center gap-2 overflow-x-auto pb-1', className)}>
          {items.map((item, idx) => (
            <SmartImage
              key={item.id ?? `${item.src}-${idx}`}
              src={item.src}
              fullSrc={item.fullSrc}
              alt={item.alt || alt}
              title={item.title}
              preset={stripPreset}
              fit="cover"
              onOpenLightbox={() => openSlideshowAt(idx)}
              showZoomHint={false}
              containerClassName="h-14 w-14 shrink-0 rounded-lg border border-slate-200/70 transition-opacity hover:opacity-90 dark:border-white/10"
            />
          ))}
        </div>
        <ImageLightbox
          open={lightboxOpen}
          onOpenChange={setLightboxOpen}
          items={items}
          initialIndex={lightboxStartIndex}
          slideshowIntervalMs={slideshowIntervalMs}
        />
      </>
    );
  }

  if (layout === 'grid') {
    const gridPreset = preset ?? 'card';
    return (
      <>
        <div className={cn('grid gap-2.5', gridClassName, className)}>
          {items.map((item, idx) => (
            <SmartImage
              key={item.id ?? `${item.src}-${idx}`}
              src={item.src}
              fullSrc={item.fullSrc}
              alt={item.alt || alt}
              title={item.title}
              preset={gridPreset}
              fit="cover"
              onOpenLightbox={() => openSlideshowAt(idx)}
              containerClassName="aspect-square rounded-lg border border-slate-200/70 dark:border-white/10"
            />
          ))}
        </div>
        <ImageLightbox
          open={lightboxOpen}
          onOpenChange={setLightboxOpen}
          items={items}
          initialIndex={lightboxStartIndex}
          slideshowIntervalMs={slideshowIntervalMs}
        />
      </>
    );
  }

  // Default: 'hero-thumbs' (cleanly handles both 1 image and multi-image gallery)
  const heroItem = items[safeSelected];
  const heroPreset = preset ?? 'preview';

  return (
    <>
      <div className={cn('space-y-2.5', className)}>
        <div className="relative overflow-hidden rounded-xl border border-slate-200/70 dark:border-white/[0.08]">
          <SmartImage
            src={heroItem.src}
            fullSrc={heroItem.fullSrc}
            alt={heroItem.alt || alt}
            title={heroItem.title}
            preset={heroPreset}
            fit="cover"
            priority
            onOpenLightbox={() => openSlideshowAt(safeSelected)}
            containerClassName={cn('w-full', heroAspectClassName)}
          />
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => openSlideshowAt(safeSelected)}
              className="absolute bottom-2.5 right-2.5 inline-flex h-7 items-center gap-1.5 rounded-md border border-white/15 bg-slate-950/70 px-2.5 font-mono text-[11px] font-normal tabular-nums text-white backdrop-blur-md transition-colors hover:bg-slate-950/90"
            >
              <Images className="h-3.5 w-3.5 text-indigo-300" />
              <span>
                {safeSelected + 1}/{items.length} {t('lightboxPhotosCount')}
              </span>
            </button>
          )}
        </div>

        {items.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {items.map((item, idx) => {
              const active = idx === safeSelected;
              return (
                <button
                  key={item.id ?? `${item.src}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  onDoubleClick={() => openSlideshowAt(idx)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border transition-all',
                    active
                      ? 'border-indigo-500 ring-2 ring-indigo-500/35'
                      : 'border-slate-200/70 opacity-70 hover:opacity-100 dark:border-white/10'
                  )}
                >
                  <SmartImage
                    src={item.src}
                    alt={item.alt || alt}
                    preset={thumbPreset}
                    fit="cover"
                    containerClassName="h-full w-full"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      <ImageLightbox
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        items={items}
        initialIndex={lightboxStartIndex}
        slideshowIntervalMs={slideshowIntervalMs}
      />
    </>
  );
}
