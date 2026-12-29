'use client';

import React, { useMemo } from 'react';
import { AlertCircle, ExternalLink, Film, Globe, Music } from 'lucide-react';
import {
  resolveMediaEmbed,
  type MediaEmbedProvider,
  type PostMediaType,
} from '@/lib/mediaEmbed';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';

export interface PostMediaEmbedPlayerProps {
  type: PostMediaType;
  url: string;
  title?: string;
  compact?: boolean;
  className?: string;
}

const PROVIDER_LABELS: Record<MediaEmbedProvider, string> = {
  youtube: 'YouTube',
  vimeo: 'Vimeo',
  spotify: 'Spotify',
  soundcloud: 'SoundCloud',
  direct: 'Direct',
  iframe: 'Iframe',
  invalid: 'Invalid',
};

export function PostMediaEmbedPlayer({
  type,
  url,
  title,
  compact = false,
  className,
}: PostMediaEmbedPlayerProps) {
  const { t } = useI18n();
  const embed = useMemo(() => resolveMediaEmbed(url, type), [url, type]);

  const icon =
    embed.kind === 'audio' || embed.provider === 'spotify' || embed.provider === 'soundcloud' ? (
      <Music className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
    ) : embed.kind === 'video' || embed.provider === 'youtube' || embed.provider === 'vimeo' ? (
      <Film className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
    ) : (
      <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
    );

  const displayTitle =
    title?.trim() ||
    (embed.hostname ? embed.hostname : type === 'audio' ? t('postFormatAudio') : t('postFormatVideo'));

  if (embed.kind === 'invalid') {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2.5 text-xs text-amber-700 dark:text-amber-300',
          className
        )}
      >
        <AlertCircle className="h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{t('postMediaInvalidUrl')}</p>
          {url.trim() && <p className="truncate font-mono text-[11px] opacity-80">{url}</p>}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]',
        className
      )}
    >
      {/* Header strip */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--tm-hairline)] px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          {icon}
          <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-100">
            {displayTitle}
          </span>
          <span className="shrink-0 rounded border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
            {PROVIDER_LABELS[embed.provider]}
          </span>
        </div>
        {embed.originalUrl && (
          <a
            href={embed.originalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-[11px] text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
            title={t('postOpenOriginalLink')}
          >
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {/* Live player body */}
      {embed.kind === 'video' && (
        <div className={cn('bg-black', compact ? 'max-h-56' : 'aspect-video w-full')}>
          <video
            src={embed.embedUrl}
            controls
            playsInline
            preload="metadata"
            className={cn('w-full object-contain', compact ? 'max-h-56' : 'h-full')}
          >
            {t('postMediaBrowserUnsupported')}
          </video>
        </div>
      )}

      {embed.kind === 'audio' && (
        <div className="flex flex-col gap-2 px-3 py-3">
          <audio
            src={embed.embedUrl}
            controls
            preload="metadata"
            className="h-10 w-full"
          >
            {t('postMediaBrowserUnsupported')}
          </audio>
        </div>
      )}

      {embed.kind === 'iframe' && (
        <div
          className={cn(
            'w-full',
            embed.compact
              ? embed.provider === 'spotify'
                ? 'h-[152px]'
                : 'h-[166px]'
              : compact
                ? 'aspect-video max-h-56'
                : 'aspect-video'
          )}
        >
          <iframe
            src={embed.embedUrl}
            title={displayTitle}
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            referrerPolicy="strict-origin-when-cross-origin"
            className="h-full w-full border-0"
          />
        </div>
      )}
    </div>
  );
}
