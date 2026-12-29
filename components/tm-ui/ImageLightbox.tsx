'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ImageOff,
  Loader2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCw,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useI18n } from './I18nProvider';
import {
  getLightboxImageUrl,
  getOptimizedImageUrl,
  normalizeLightboxItems,
  type LightboxImageItem,
} from '@/lib/imageUrl';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

export interface ImageLightboxProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Supports a single image or a multi-image gallery */
  items:
    | string
    | LightboxImageItem
    | Array<string | LightboxImageItem | null | undefined>;
  /** Initial active slide index when opened (default 0) */
  initialIndex?: number;
  /** Optional controlled active index */
  index?: number;
  onIndexChange?: (index: number) => void;
  /** Auto-slideshow interval in ms (default 4000) */
  slideshowIntervalMs?: number;
  /** Show bottom thumbnail strip for multi-image galleries (default true) */
  showThumbnails?: boolean;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ImageLightbox({
  open,
  onOpenChange,
  items: rawItems,
  initialIndex = 0,
  index: controlledIndex,
  onIndexChange,
  slideshowIntervalMs = 4000,
  showThumbnails = true,
}: ImageLightboxProps) {
  const { t } = useI18n();

  const items = useMemo(() => {
    const arr = Array.isArray(rawItems) ? rawItems : [rawItems];
    return normalizeLightboxItems(arr);
  }, [rawItems]);

  const total = items.length;
  const isMulti = total > 1;

  const [internalIndex, setInternalIndex] = useState(0);
  const currentIndex =
    controlledIndex !== undefined
      ? Math.max(0, Math.min(controlledIndex, Math.max(0, total - 1)))
      : Math.max(0, Math.min(internalIndex, Math.max(0, total - 1)));

  const setActiveIndex = useCallback(
    (next: number) => {
      if (total <= 0) return;
      const wrapped = ((next % total) + total) % total;
      if (controlledIndex === undefined) {
        setInternalIndex(wrapped);
      }
      onIndexChange?.(wrapped);
    },
    [controlledIndex, onIndexChange, total]
  );

  // Sync initial index when opening
  useEffect(() => {
    if (!open) return;
    if (controlledIndex === undefined) {
      const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, total - 1)));
      setInternalIndex(clamped);
    }
  }, [open, initialIndex, total, controlledIndex]);

  const currentItem = items[currentIndex] ?? null;

  // Viewer transform & slideshow state
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [qualityMode, setQualityMode] = useState<'hd' | 'original'>('hd');
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Per-slide HD load status & fallback to raw original URL
  const [loadedSrc, setLoadedSrc] = useState<string>('');
  const [useRawFallback, setUseRawFallback] = useState(false);
  const [hasFatalError, setHasFatalError] = useState(false);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Reset per-slide transforms when changing slides or closing
  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
    setUseRawFallback(false);
    setHasFatalError(false);
  }, [currentIndex, open, qualityMode]);

  // Stop slideshow & exit browser fullscreen on close
  useEffect(() => {
    if (!open) {
      setIsPlaying(false);
      if (typeof document !== 'undefined' && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
  }, [open]);

  // Track browser fullscreen state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Compute dedicated large-size URL (1920px HD or raw original) + cached blur-up preview
  const primaryDisplaySrc = useMemo(() => {
    if (!currentItem) return '';
    if (useRawFallback) {
      return currentItem.fullSrc || currentItem.src;
    }
    return getLightboxImageUrl(currentItem, qualityMode);
  }, [currentItem, qualityMode, useRawFallback]);

  const lowResPreviewSrc = useMemo(() => {
    if (!currentItem) return '';
    return currentItem.thumbSrc || getOptimizedImageUrl(currentItem.src, { preset: 'card' });
  }, [currentItem]);

  const isCurrentLoaded = loadedSrc === primaryDisplaySrc && !hasFatalError;

  // Preload adjacent slides in dedicated large size so next/prev feels instant
  useEffect(() => {
    if (!open || !isMulti || typeof window === 'undefined') return;
    const neighbors = [
      items[(currentIndex + 1) % total],
      items[(currentIndex - 1 + total) % total],
    ];
    for (const neighbor of neighbors) {
      if (!neighbor) continue;
      const preloadUrl = getLightboxImageUrl(neighbor, qualityMode);
      if (!preloadUrl) continue;
      const img = new window.Image();
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.src = preloadUrl;
    }
  }, [open, isMulti, items, currentIndex, total, qualityMode]);

  // Auto-scroll active thumbnail into view
  useEffect(() => {
    if (!open || !isMulti || !showThumbnails) return;
    const el = thumbRefs.current[currentIndex];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [open, isMulti, showThumbnails, currentIndex]);

  const goNext = useCallback(() => {
    if (!isMulti) return;
    setActiveIndex(currentIndex + 1);
  }, [currentIndex, isMulti, setActiveIndex]);

  const goPrev = useCallback(() => {
    if (!isMulti) return;
    setActiveIndex(currentIndex - 1);
  }, [currentIndex, isMulti, setActiveIndex]);

  // Auto-slideshow timer
  useEffect(() => {
    if (!open || !isPlaying || !isMulti) return;
    const timer = window.setInterval(() => {
      setActiveIndex(currentIndex + 1);
    }, Math.max(1500, slideshowIntervalMs));
    return () => window.clearInterval(timer);
  }, [open, isPlaying, isMulti, currentIndex, setActiveIndex, slideshowIntervalMs]);

  const zoomIn = useCallback(() => {
    setZoom((z) => Math.min(3, Math.round((z + 0.5) * 100) / 100));
  }, []);

  const zoomOut = useCallback(() => {
    setZoom((z) => {
      const next = Math.max(1, Math.round((z - 0.5) * 100) / 100);
      if (next <= 1) setPan({ x: 0, y: 0 });
      return next;
    });
  }, []);

  const resetTransform = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  }, []);

  const rotateRight = useCallback(() => {
    setRotation((r) => (r + 90) % 360);
  }, []);

  const toggleNativeFullscreen = useCallback(async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        const target = stageContainerRef.current ?? document.documentElement;
        if (target.requestFullscreen) {
          await target.requestFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if sandboxed iframe blocks Fullscreen API
    }
  }, []);

  const handleCopyUrl = useCallback(async () => {
    if (!currentItem) return;
    const raw = currentItem.fullSrc || currentItem.src;
    const absoluteUrl =
      raw.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${raw}`
        : raw;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopied(true);
      toast.success(t('lightboxCopiedUrl'));
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t('lightboxLoadError'));
    }
  }, [currentItem, t]);

  const handleDownload = useCallback(() => {
    if (!currentItem || typeof document === 'undefined') return;
    const downloadUrl = currentItem.fullSrc || currentItem.src;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = currentItem.title || currentItem.alt || 'image';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [currentItem]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        goPrev();
      } else if (e.key === ' ' && isMulti) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        resetTransform();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        rotateRight();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleNativeFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    isMulti,
    goNext,
    goPrev,
    zoomIn,
    zoomOut,
    resetTransform,
    rotateRight,
    toggleNativeFullscreen,
  ]);

  // Mouse wheel zoom
  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 4) return;
    if (e.deltaY < 0) {
      setZoom((z) => Math.min(3, Math.round((z + 0.25) * 100) / 100));
    } else {
      setZoom((z) => {
        const next = Math.max(1, Math.round((z - 0.25) * 100) / 100);
        if (next <= 1) setPan({ x: 0, y: 0 });
        return next;
      });
    }
  }, []);

  // Pointer drag pan when zoomed
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (zoom <= 1) return;
      e.preventDefault();
      setIsDragging(true);
      dragOriginRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [zoom, pan.x, pan.y]
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    setPan({ x: dragOriginRef.current.panX + dx, y: dragOriginRef.current.panY + dy });
  }, []);

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    dragOriginRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

  // Touch swipe left/right on mobile & tablet (when zoom === 1)
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  }, []);

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!touchStartRef.current || !isMulti || zoom > 1) {
        touchStartRef.current = null;
        return;
      }
      const touch = e.changedTouches[0];
      const dx = touch.clientX - touchStartRef.current.x;
      const dy = touch.clientY - touchStartRef.current.y;
      touchStartRef.current = null;

      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        setIsPlaying(false);
        if (dx < 0) {
          goNext();
        } else {
          goPrev();
        }
      }
    },
    [isMulti, zoom, goNext, goPrev]
  );

  const handleDoubleClick = useCallback(() => {
    if (zoom > 1) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    } else {
      setZoom(2);
    }
  }, [zoom]);

  if (total === 0) return null;

  const toolbarBtnClass =
    'inline-flex h-9 w-9 items-center justify-center rounded-md font-normal text-white/80 transition-colors hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/70 disabled:opacity-40';

  const stopEvent = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange} modal>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          onClick={stopEvent}
          onDoubleClick={stopEvent}
          onMouseDown={stopEvent}
          onMouseUp={stopEvent}
          onMouseOver={stopEvent}
          onMouseMove={stopEvent}
          onPointerDown={stopEvent}
          onPointerUp={stopEvent}
          onPointerOver={stopEvent}
          onPointerMove={stopEvent}
          onWheel={stopEvent}
          onContextMenu={stopEvent}
          className="pointer-events-auto fixed inset-0 z-[240] bg-slate-950/95 backdrop-blur-md"
        />
        <DialogPrimitive.Content
          ref={stageContainerRef}
          data-lightbox="true"
          aria-describedby={undefined}
          onClick={stopEvent}
          onDoubleClick={stopEvent}
          onMouseDown={stopEvent}
          onMouseUp={stopEvent}
          onMouseOver={stopEvent}
          onMouseMove={stopEvent}
          onPointerDown={stopEvent}
          onPointerUp={stopEvent}
          onPointerOver={stopEvent}
          onPointerMove={stopEvent}
          onWheel={stopEvent}
          onContextMenu={stopEvent}
          className="pointer-events-auto fixed inset-0 z-[241] isolate flex h-dvh w-screen flex-col overflow-hidden bg-slate-950/95 text-white outline-none select-none backdrop-blur-md"
        >
          <DialogPrimitive.Title className="sr-only">
            {currentItem?.title || currentItem?.alt || t('lightboxViewFullscreen')}
          </DialogPrimitive.Title>

          <TooltipProvider delayDuration={250}>
            {/* Top Toolbar */}
            <header className="relative z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-slate-950/75 px-3 backdrop-blur-md sm:px-4">
              {/* Left: Counter & Active Title */}
              <div className="flex min-w-0 items-center gap-2.5">
                {isMulti && (
                  <span className="inline-flex h-7 shrink-0 items-center rounded-md border border-white/15 bg-white/[0.06] px-2 font-mono text-xs tabular-nums text-white/90">
                    {currentIndex + 1} / {total}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-white sm:text-sm">
                    {currentItem?.title || currentItem?.alt || t('lightboxViewFullscreen')}
                  </p>
                  {(currentItem?.width && currentItem?.height) || currentItem?.sizeBytes ? (
                    <p className="truncate font-mono text-[11px] tabular-nums text-white/55">
                      {[
                        currentItem.width && currentItem.height
                          ? `${currentItem.width}×${currentItem.height}`
                          : '',
                        formatFileSize(currentItem.sizeBytes),
                        currentItem.provider ? currentItem.provider.toUpperCase() : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  ) : null}
                </div>
              </div>

              {/* Right: Action Controls */}
              <div className="flex shrink-0 items-center gap-1">
                {isMulti && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className={cn(
                          toolbarBtnClass,
                          isPlaying && 'bg-indigo-500/25 text-indigo-300 hover:bg-indigo-500/35'
                        )}
                        aria-label={isPlaying ? t('lightboxPause') : t('lightboxPlay')}
                      >
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      {isPlaying ? t('lightboxPause') : t('lightboxPlay')}
                    </TooltipContent>
                  </Tooltip>
                )}

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={zoomOut}
                      disabled={zoom <= 1}
                      className={cn(toolbarBtnClass, 'hidden sm:inline-flex')}
                      aria-label={t('lightboxZoomOut')}
                    >
                      <ZoomOut className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxZoomOut')}</TooltipContent>
                </Tooltip>

                <button
                  type="button"
                  onClick={resetTransform}
                  title={t('lightboxResetZoom')}
                  className="hidden h-8 min-w-[46px] items-center justify-center rounded-md px-1.5 font-mono text-[11px] font-normal tabular-nums text-white/75 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
                >
                  {Math.round(zoom * 100)}%
                </button>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={zoomIn}
                      disabled={zoom >= 3}
                      className={cn(toolbarBtnClass, 'hidden sm:inline-flex')}
                      aria-label={t('lightboxZoomIn')}
                    >
                      <ZoomIn className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxZoomIn')}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={rotateRight}
                      className={toolbarBtnClass}
                      aria-label={t('lightboxRotate')}
                    >
                      <RotateCw className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxRotate')}</TooltipContent>
                </Tooltip>

                {/* Quality toggle: HD 1920px vs Raw Original */}
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() =>
                        setQualityMode((prev) => (prev === 'hd' ? 'original' : 'hd'))
                      }
                      className={cn(
                        'inline-flex h-8 items-center gap-1 rounded-md border px-2 font-mono text-[11px] font-normal transition-colors',
                        qualityMode === 'original'
                          ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                          : 'border-white/15 bg-white/[0.06] text-white/80 hover:bg-white/12 hover:text-white'
                      )}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span className="hidden md:inline">
                        {qualityMode === 'original'
                          ? t('lightboxModeOriginal')
                          : t('lightboxModeHd')}
                      </span>
                      <span className="md:hidden">
                        {qualityMode === 'original' ? 'RAW' : 'HD'}
                      </span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxToggleQualityHint')}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className={cn(toolbarBtnClass, 'hidden sm:inline-flex')}
                      aria-label={t('lightboxCopyUrl')}
                    >
                      {copied ? (
                        <Check className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxCopyUrl')}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={handleDownload}
                      className={toolbarBtnClass}
                      aria-label={t('lightboxDownload')}
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxDownload')}</TooltipContent>
                </Tooltip>

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => void toggleNativeFullscreen()}
                      className={cn(toolbarBtnClass, 'hidden md:inline-flex')}
                      aria-label={
                        isNativeFullscreen
                          ? t('lightboxFullscreenExit')
                          : t('lightboxFullscreenEnter')
                      }
                    >
                      {isNativeFullscreen ? (
                        <Minimize className="h-4 w-4" />
                      ) : (
                        <Maximize className="h-4 w-4" />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">
                    {isNativeFullscreen
                      ? t('lightboxFullscreenExit')
                      : t('lightboxFullscreenEnter')}
                  </TooltipContent>
                </Tooltip>

                <div className="mx-1 h-5 w-px bg-white/15" />

                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenChange(false);
                      }}
                      className={toolbarBtnClass}
                      aria-label={t('lightboxClose')}
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{t('lightboxClose')}</TooltipContent>
                </Tooltip>
              </div>

              {/* Subtle playing progress bar */}
              {isPlaying && isMulti && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-white/10">
                  <div
                    key={`${currentIndex}-${slideshowIntervalMs}`}
                    className="h-full origin-left bg-indigo-400"
                    style={{
                      animation: `tm-lightbox-progress ${slideshowIntervalMs}ms linear forwards`,
                    }}
                  />
                </div>
              )}
            </header>

            {/* Main Viewport Stage */}
            <div
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              onDoubleClick={handleDoubleClick}
              onClick={(e) => {
                e.stopPropagation();
                // Close when clicking empty backdrop around image (only if not zoomed)
                if (e.target === e.currentTarget && zoom === 1) {
                  e.preventDefault();
                  onOpenChange(false);
                }
              }}
              className={cn(
                'relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-6',
                zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
              )}
            >
              {/* Prev button */}
              {isMulti && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        setIsPlaying(false);
                        goPrev();
                      }}
                      aria-label={t('lightboxPrev')}
                      className="absolute left-2.5 top-1/2 z-20 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md border border-white/12 bg-slate-950/65 text-white/85 backdrop-blur-md transition-colors hover:bg-slate-900/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:left-4"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" className="hidden sm:block">
                    {t('lightboxPrev')}
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Next button */}
              {isMulti && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        e.currentTarget.blur();
                        setIsPlaying(false);
                        goNext();
                      }}
                      aria-label={t('lightboxNext')}
                      className="absolute right-2.5 top-1/2 z-20 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-md border border-white/12 bg-slate-950/65 text-white/85 backdrop-blur-md transition-colors hover:bg-slate-900/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 sm:right-4"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="hidden sm:block">
                    {t('lightboxNext')}
                  </TooltipContent>
                </Tooltip>
              )}

              {/* Image Canvas */}
              {currentItem && !hasFatalError ? (
                <div
                  className="relative flex max-h-full max-w-full items-center justify-center"
                  style={{
                    transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom}) rotate(${rotation}deg)`,
                    transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.2, 0, 0, 1)',
                    willChange: 'transform',
                  }}
                >
                  {/* Cached blur-up preview while HD large image streams in */}
                  {!isCurrentLoaded && lowResPreviewSrc && lowResPreviewSrc !== primaryDisplaySrc && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={lowResPreviewSrc}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute max-h-[calc(100dvh-10rem)] max-w-[calc(100vw-3rem)] rounded-md object-contain opacity-60 blur-sm sm:max-w-[calc(100vw-8rem)]"
                    />
                  )}

                  {/* Dedicated large HD / Original image */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={primaryDisplaySrc}
                    src={primaryDisplaySrc}
                    alt={currentItem.alt || currentItem.title || ''}
                    decoding="async"
                    fetchPriority="high"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={() => setLoadedSrc(primaryDisplaySrc)}
                    onError={() => {
                      const rawFallback = currentItem.fullSrc || currentItem.src;
                      if (!useRawFallback && rawFallback && rawFallback !== primaryDisplaySrc) {
                        setUseRawFallback(true);
                      } else {
                        setHasFatalError(true);
                      }
                    }}
                    className={cn(
                      'relative max-h-[calc(100dvh-10rem)] max-w-[calc(100vw-3rem)] rounded-md object-contain shadow-2xl transition-opacity duration-200 sm:max-w-[calc(100vw-8rem)]',
                      isMulti && showThumbnails && 'max-h-[calc(100dvh-14rem)]',
                      isCurrentLoaded ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-6 py-8 text-center">
                  <ImageOff className="h-8 w-8 text-white/45" />
                  <p className="text-xs text-white/70">{t('lightboxLoadError')}</p>
                </div>
              )}

              {/* Subtle HD loading indicator */}
              {!isCurrentLoaded && !hasFatalError && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-md border border-white/12 bg-slate-950/80 px-3 py-1.5 text-[11px] text-white/80 backdrop-blur-md">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                  <span>{t('lightboxLoadingHd')}</span>
                </div>
              )}
            </div>

            {/* Caption + Multi-Image Thumbnail Filmstrip */}
            {(currentItem?.caption || (isMulti && showThumbnails)) && (
              <footer className="relative z-20 shrink-0 border-t border-white/[0.08] bg-slate-950/80 px-3 py-2.5 backdrop-blur-md sm:px-4">
                {currentItem?.caption && (
                  <p className="mx-auto mb-2 max-w-2xl truncate text-center text-xs text-white/75">
                    {currentItem.caption}
                  </p>
                )}

                {isMulti && showThumbnails && (
                  <div className="mx-auto flex max-w-4xl items-center justify-start gap-2 overflow-x-auto py-0.5 sm:justify-center">
                    {items.map((item, idx) => {
                      const active = idx === currentIndex;
                      const thumbUrl =
                        item.thumbSrc ||
                        getOptimizedImageUrl(item.src, { preset: 'thumb', fit: 'cover', height: 96 });
                      return (
                        <button
                          key={item.id ?? `${item.src}-${idx}`}
                          ref={(node) => {
                            thumbRefs.current[idx] = node;
                          }}
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setActiveIndex(idx);
                          }}
                          aria-label={`${idx + 1} / ${total}${item.title ? ` — ${item.title}` : ''}`}
                          aria-current={active ? 'true' : undefined}
                          className={cn(
                            'relative h-12 w-12 shrink-0 overflow-hidden rounded-md border bg-slate-900 transition-all sm:h-14 sm:w-14',
                            active
                              ? 'border-indigo-400 opacity-100 ring-2 ring-indigo-400/50'
                              : 'border-white/10 opacity-55 hover:border-white/30 hover:opacity-90'
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={thumbUrl}
                            alt={item.alt || item.title || ''}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              const el = e.currentTarget;
                              if (el.dataset.fallbackApplied !== '1' && item.src) {
                                el.dataset.fallbackApplied = '1';
                                el.src = item.src;
                              }
                            }}
                            className="h-full w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </footer>
            )}
          </TooltipProvider>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
