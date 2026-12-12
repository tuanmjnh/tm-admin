'use client';

import React, { useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Music,
  X,
} from 'lucide-react';
import { useI18n } from './I18nProvider';

const Model3DPreview = dynamic(() => import('./Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-indigo-400" />
    </div>
  ),
});

export interface ViewerAsset {
  id: string;
  name: string;
  url: string;
  mimeType?: string;
  resourceType?: string;
  format?: string;
}

interface MediaAssetViewerProps {
  open: boolean;
  items: ViewerAsset[];
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

type ViewerKind = 'image' | 'video' | 'audio' | 'pdf' | 'model3d' | 'text' | 'other';

function resolveKind(asset: ViewerAsset): ViewerKind {
  const type = (asset.resourceType || '').toLowerCase();
  const mime = (asset.mimeType || '').toLowerCase();
  const ext = (asset.format || asset.url.split('?')[0].split('.').pop() || '').toLowerCase();
  if (type === 'model3d' || ['glb', 'gltf', 'obj', 'stl'].includes(ext)) return 'model3d';
  if (type === 'video' || mime.startsWith('video/')) return 'video';
  if (type === 'audio' || mime.startsWith('audio/')) return 'audio';
  if (type === 'pdf' || mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (type === 'image' || mime.startsWith('image/')) return 'image';
  if (mime.startsWith('text/') || ['json', 'txt', 'md', 'csv'].includes(ext)) return 'text';
  return 'other';
}

export function MediaAssetViewer({
  open,
  items,
  index,
  onClose,
  onIndexChange,
}: MediaAssetViewerProps) {
  const { t } = useI18n();
  const total = items.length;
  const currentIndex = Math.max(0, Math.min(index, Math.max(0, total - 1)));
  const asset = items[currentIndex] ?? null;
  const kind = asset ? resolveKind(asset) : 'other';

  const move = useCallback(
    (delta: number) => {
      if (total <= 0) return;
      onIndexChange(((currentIndex + delta) % total + total) % total);
    },
    [currentIndex, onIndexChange, total]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      else if (event.key === 'ArrowLeft') move(-1);
      else if (event.key === 'ArrowRight') move(1);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, move, onClose]);

  if (!open || !asset) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={asset.name}
      className="fixed inset-0 z-[200] flex flex-col bg-slate-950/95 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 text-white"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{asset.name}</p>
          <p className="truncate font-mono text-[11px] text-white/50">
            {kind.toUpperCase()}
            {asset.mimeType ? ` · ${asset.mimeType}` : ''}
            {total > 1 ? ` · ${currentIndex + 1}/${total}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <a
            href={asset.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white"
            aria-label={t('viewerOpenTab')}
            title={t('viewerOpenTab')}
          >
            <ExternalLink className="h-4 w-4" />
          </a>
          <a
            href={asset.url}
            download
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white"
            aria-label={t('download')}
            title={t('download')}
          >
            <Download className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-md text-white/75 transition hover:bg-white/10 hover:text-white"
            aria-label={t('close')}
            title={t('close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center p-3 sm:p-6"
        onClick={(event) => event.stopPropagation()}
      >
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={() => move(-1)}
              className="absolute left-2 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 sm:left-5"
              aria-label={t('viewerPrev')}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              className="absolute right-2 top-1/2 z-10 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70 sm:right-5"
              aria-label={t('viewerNext')}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {kind === 'image' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={asset.url}
            alt={asset.name}
            className="max-h-full max-w-full object-contain"
          />
        )}

        {kind === 'video' && (
          <video
            key={asset.id}
            src={asset.url}
            controls
            autoPlay
            playsInline
            className="max-h-full max-w-full rounded-lg bg-black"
          />
        )}

        {kind === 'audio' && (
          <div className="w-full max-w-xl rounded-xl border border-white/10 bg-white/5 p-6 text-white">
            <Music className="mx-auto mb-4 h-10 w-10 text-indigo-300" />
            <audio key={asset.id} src={asset.url} controls autoPlay className="w-full" />
          </div>
        )}

        {kind === 'pdf' && (
          <iframe
            key={asset.id}
            src={asset.url}
            title={asset.name}
            className="h-full w-full rounded-lg bg-white"
          />
        )}

        {kind === 'model3d' && (
          <div className="h-full w-full max-w-5xl overflow-hidden rounded-lg bg-[#0e1118]">
            <Model3DPreview url={asset.url} />
          </div>
        )}

        {kind === 'text' && (
          <iframe
            key={asset.id}
            src={asset.url}
            title={asset.name}
            className="h-full w-full rounded-lg bg-white"
          />
        )}

        {kind === 'other' && (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-8 py-10 text-center text-white">
            <FileText className="h-10 w-10 text-white/50" />
            <p className="text-sm">{t('viewerUnsupported')}</p>
            <a
              href={asset.url}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-white px-3 py-1.5 text-xs font-medium text-slate-900"
            >
              {t('viewerOpenTab')}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
