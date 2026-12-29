'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Box,
  Calendar,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Music,
  Quote,
  Search,
  Tag,
  User,
} from 'lucide-react';
import { resolveLocalized } from '@/lib/i18n/messages';
import { extractUrlHostname, sanitizeSafeHttpUrl } from '@/lib/mediaEmbed';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { cn } from '@/lib/utils';
import { EditLocaleDropdown } from '@/components/tm-ui/EditLocaleDropdown';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { PostMediaEmbedPlayer } from '@/components/tm-ui/PostMediaEmbedPlayer';
import { SeoPreviewUrl } from '@/components/tm-ui/SeoPreviewUrl';
import { SmartImage } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { ContentPost, PostFormatType } from '../PostsView';

const Model3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-xs text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading 3D...
    </div>
  ),
});

export function getPostFormatIcon(format: PostFormatType | undefined) {
  switch (format) {
    case 'gallery':
      return ImageIcon;
    case 'video':
      return Film;
    case 'audio':
      return Music;
    case 'quote':
      return Quote;
    case 'link':
      return Link2;
    case 'dynamic':
      return Layers;
    case '3d':
      return Box;
    default:
      return FileText;
  }
}

interface PostDetailPreviewProps {
  post: ContentPost;
  formatLabel: Record<PostFormatType, string>;
  statusMeta: Record<ContentPost['status'], { text: string; color: string }>;
  onEdit: (post: ContentPost) => void;
}

export function PostDetailPreview({
  post,
  formatLabel,
  statusMeta,
  onEdit,
}: PostDetailPreviewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [previewLocale, setPreviewLocale] = useState<string>(locale || defaultContentLocale);

  const format: PostFormatType = post.format ?? 'standard';
  const FormatIcon = getPostFormatIcon(format);
  const status = statusMeta[post.status] ?? statusMeta.draft;

  const displayTitle = resolveLocalized(post.title ?? {}, previewLocale, defaultContentLocale);
  const displaySlug = resolveLocalized(post.slug ?? {}, previewLocale, defaultContentLocale);
  const displayExcerpt = resolveLocalized(post.excerpt ?? {}, previewLocale, defaultContentLocale)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const rawBody = resolveLocalized(post.body ?? {}, previewLocale, defaultContentLocale, '');
  const hasBody = Boolean(rawBody.replace(/<[^>]*>/g, '').trim());

  const gallery = useMemo(
    () => (Array.isArray(post.gallery) ? post.gallery.filter((u) => Boolean(u?.trim())) : []),
    [post.gallery]
  );
  const mediaItems = useMemo(
    () => (Array.isArray(post.media) ? post.media.filter((m) => Boolean(m?.url?.trim())) : []),
    [post.media]
  );
  const quoteText = post.quote?.text
    ? resolveLocalized(post.quote.text, previewLocale, defaultContentLocale, '').trim()
    : '';
  const quoteAuthor = post.quote?.author?.trim() ?? '';
  const hasQuote = Boolean(quoteText || quoteAuthor);

  const safeLinkUrl = sanitizeSafeHttpUrl(post.linkUrl);
  const linkHostname = extractUrlHostname(post.linkUrl);

  const tags = useMemo(
    () => (Array.isArray(post.tags) ? post.tags.filter(Boolean) : []),
    [post.tags]
  );
  const seoTitle = resolveLocalized(
    post.seoTitle ?? {},
    previewLocale,
    defaultContentLocale,
    displayTitle
  );
  const seoDescription = resolveLocalized(
    post.seoDescription ?? {},
    previewLocale,
    defaultContentLocale,
    displayExcerpt
  );
  const seoKeywords = Array.isArray(post.seoKeywords) ? post.seoKeywords.filter(Boolean) : [];

  const showMediaBlock =
    format === 'video' || format === 'audio' || format === 'dynamic' || mediaItems.length > 0;
  const showGalleryBlock =
    format === 'gallery' || format === 'dynamic' || gallery.length > 0;
  const showQuoteBlock =
    format === 'quote' || format === 'dynamic' || hasQuote;
  const showLinkBlock =
    format === 'link' || format === 'dynamic' || Boolean(post.linkUrl?.trim());
  const show3dBlock =
    Boolean(post.model3d?.url) && (format === '3d' || format === 'dynamic' || Boolean(post.model3d?.url));

  const lightboxGalleryItems = useMemo(
    () =>
      gallery.map((url, idx) => ({
        src: url,
        alt: `${displayTitle} #${idx + 1}`,
      })),
    [gallery, displayTitle]
  );

  // Order format-primary block first for clarity
  const renderMediaSection = () => (
    <section key="media" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          {format === 'audio' ? (
            <Music className="h-3.5 w-3.5 text-indigo-500" />
          ) : (
            <Film className="h-3.5 w-3.5 text-indigo-500" />
          )}
          <span>
            {format === 'audio' ? t('postDetailAudioSection') : t('postDetailVideoSection')}
          </span>
          {mediaItems.length > 0 && (
            <span className="font-mono text-[11px] text-slate-400">({mediaItems.length})</span>
          )}
        </h4>
      </div>
      {mediaItems.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
          {t('postMediaEmbedsEmpty')}
        </div>
      ) : (
        <div className="space-y-3">
          {mediaItems.map((item, idx) => (
            <PostMediaEmbedPlayer
              key={`${item.type}-${idx}-${item.url}`}
              type={item.type}
              url={item.url}
              title={item.title}
            />
          ))}
        </div>
      )}
    </section>
  );

  const renderGallerySection = () => (
    <section key="gallery" className="space-y-2.5">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
        <ImageIcon className="h-3.5 w-3.5 text-indigo-500" />
        <span>{t('postDetailGallerySection')}</span>
        {gallery.length > 0 && (
          <span className="font-mono text-[11px] text-slate-400">({gallery.length})</span>
        )}
      </h4>
      {gallery.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
          {t('postDetailGalleryEmpty')}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {gallery.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              className="aspect-[4/3] overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]"
            >
              <SmartImage
                src={url}
                alt={`${displayTitle} #${idx + 1}`}
                preset="card"
                fit="cover"
                lightboxItems={lightboxGalleryItems}
                lightboxIndex={idx}
                containerClassName="h-full w-full"
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );

  const renderQuoteSection = () => (
    <section key="quote" className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
        <Quote className="h-3.5 w-3.5 text-indigo-500" />
        <span>{t('postDetailQuoteSection')}</span>
      </h4>
      {!hasQuote ? (
        <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
          {t('postDetailQuoteEmpty')}
        </div>
      ) : (
        <blockquote className="relative overflow-hidden rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] px-5 py-4 dark:bg-indigo-500/[0.08]">
          <Quote className="pointer-events-none absolute top-3 right-3 h-7 w-7 text-indigo-500/15" />
          <p className="text-sm leading-relaxed italic text-slate-800 dark:text-slate-100">
            &ldquo;{quoteText || t('missingTranslationHint')}&rdquo;
          </p>
          {quoteAuthor && (
            <footer className="mt-2.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              — {quoteAuthor}
            </footer>
          )}
        </blockquote>
      )}
    </section>
  );

  const renderLinkSection = () => (
    <section key="link" className="space-y-2">
      <h4 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
        <Link2 className="h-3.5 w-3.5 text-indigo-500" />
        <span>{t('postDetailLinkSection')}</span>
      </h4>
      {!safeLinkUrl ? (
        <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
          {t('postDetailLinkEmpty')}
        </div>
      ) : (
        <a
          href={safeLinkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex items-center justify-between gap-3 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5 transition-colors hover:border-indigo-500/40"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] text-indigo-500">
              <Globe className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-300">
                {linkHostname || safeLinkUrl}
              </p>
              <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {safeLinkUrl}
              </p>
            </div>
          </div>
          <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-indigo-500" />
        </a>
      )}
    </section>
  );

  const render3dSection = () =>
    post.model3d?.url ? (
      <section key="3d" className="space-y-2">
        <h4 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Box className="h-3.5 w-3.5 text-indigo-500" />
          <span>{t('contentModel3dHeading')}</span>
        </h4>
        <Model3DPreview
          url={post.model3d.url}
          posterUrl={post.model3d.posterUrl || post.thumbnail}
          usdzUrl={post.model3d.usdzUrl}
          autoRotate={post.model3d.autoRotate}
          cameraControls={post.model3d.cameraControls}
          autoPlayAnimation={post.model3d.autoPlayAnimation}
          className="h-64 w-full"
        />
      </section>
    ) : null;

  // Build ordered format blocks so the active format's primary media is always first
  const blocks: Array<{ key: string; render: () => React.ReactNode }> = [];
  if (showMediaBlock) blocks.push({ key: 'media', render: renderMediaSection });
  if (show3dBlock) blocks.push({ key: '3d', render: render3dSection });
  if (showGalleryBlock) blocks.push({ key: 'gallery', render: renderGallerySection });
  if (showQuoteBlock) blocks.push({ key: 'quote', render: renderQuoteSection });
  if (showLinkBlock) blocks.push({ key: 'link', render: renderLinkSection });

  const primaryKey =
    format === 'video' || format === 'audio'
      ? 'media'
      : format === 'gallery'
        ? 'gallery'
        : format === 'quote'
          ? 'quote'
          : format === 'link'
            ? 'link'
            : format === '3d'
              ? '3d'
              : null;

  if (primaryKey) {
    blocks.sort((a, b) => (a.key === primaryKey ? -1 : b.key === primaryKey ? 1 : 0));
  }

  return (
    <div className="space-y-5">
      {/* Locale switcher & format/status header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2 py-1 font-medium text-slate-700 dark:text-slate-200">
            <FormatIcon className="h-3.5 w-3.5 text-indigo-500" />
            <span>{formatLabel[format]}</span>
          </span>
          <span className={cn('text-xs font-medium', status.color)}>{status.text}</span>
          <span className="text-slate-300 dark:text-white/20">·</span>
          <span className="text-slate-500 dark:text-slate-400">{post.category}</span>
        </div>

        <EditLocaleDropdown
          value={previewLocale}
          languages={enabledLanguages}
          onChange={setPreviewLocale}
          filledMap={Object.fromEntries(
            enabledLanguages.map((l) => [l.code, Boolean(post.title[l.code]?.trim())])
          )}
        />
      </div>

      {/* Metadata strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <User className="h-3.5 w-3.5" />
          <span className="text-slate-700 dark:text-slate-200">{post.author}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" />
          <span className="font-mono">{post.updatedAt}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Eye className="h-3.5 w-3.5" />
          <span className="font-mono tabular-nums">
            {(post.views ?? 0).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}{' '}
            {t('viewsUnit')}
          </span>
        </span>
        {displaySlug && (
          <span className="truncate font-mono text-[11px] text-slate-400">/{displaySlug}</span>
        )}
      </div>

      {/* Cover Thumbnail (avoid duplicating hero if 3D/video already takes the spotlight) */}
      {post.thumbnail && format !== '3d' && (
        <div className="aspect-[16/9] max-h-60 w-full overflow-hidden rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]">
          <SmartImage
            src={post.thumbnail}
            alt={displayTitle}
            preset="preview"
            fit="cover"
            containerClassName="h-full w-full"
          />
        </div>
      )}

      {/* Excerpt */}
      {displayExcerpt && (
        <p className="border-l-2 border-indigo-500/40 pl-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {displayExcerpt}
        </p>
      )}

      {/* Format-specific structured blocks (Video/Audio live players, Gallery, Quote, Link, 3D) */}
      {blocks.map((b) => b.render())}

      {/* Tags */}
      {tags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
            >
              <Tag className="h-3 w-3 text-slate-400" />
              <span>{tag}</span>
            </span>
          ))}
        </div>
      )}

      {/* Body HTML */}
      <section className="space-y-2">
        <h4 className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {t('fieldContent')} ({previewLocale.toUpperCase()})
        </h4>
        {hasBody ? (
          <div
            className="tm-editor-prose max-h-[420px] overflow-y-auto rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-4 text-sm text-slate-700 dark:text-slate-200"
            dangerouslySetInnerHTML={{
              __html: sanitizeRichHtml(rawBody),
            }}
          />
        ) : (
          <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
            {t('missingTranslationHint')}
          </div>
        )}
      </section>

      {/* SEO Summary */}
      <section className="space-y-2 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <span>{t('seoSerpPreviewTitle')}</span>
        </div>
        <SeoPreviewUrl
          path={`posts/${displaySlug || 'bai-viet'}`}
          adminDetailPath={`/posts/${post.id}`}
        />
        <p className="line-clamp-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
          {seoTitle || t('postSerpDefaultTitle')}
        </p>
        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {seoDescription || t('postSerpDefaultDesc')}
        </p>
        {seoKeywords.length > 0 && (
          <div className="flex flex-wrap gap-1 pt-1">
            {seoKeywords.map((kw) => (
              <span
                key={kw}
                className="rounded border border-indigo-500/20 bg-indigo-500/5 px-1.5 py-0.5 text-[10px] text-indigo-700 dark:text-indigo-300"
              >
                {kw}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Translation Coverage */}
      <section className="space-y-2">
        <h4 className="text-xs font-medium text-slate-500 dark:text-slate-400">
          {t('contentTranslationsTitle')}
        </h4>
        <div className="divide-y divide-[var(--tm-hairline)] rounded-xl border border-[var(--tm-hairline)]">
          {enabledLanguages.map((lang) => {
            const titleVal = post.title[lang.code]?.trim();
            const hasLangBody = Boolean(post.body[lang.code]?.replace(/<[^>]*>/g, '').trim());
            const complete = Boolean(titleVal && hasLangBody);
            return (
              <div
                key={lang.code}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => setPreviewLocale(lang.code)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      {lang.nativeName}
                    </span>
                    <span className="font-mono text-[11px] uppercase text-slate-400">
                      {lang.code}
                    </span>
                    <StatusBadge
                      label={
                        complete
                          ? t('contentTransComplete')
                          : titleVal
                            ? t('contentTransPartial')
                            : t('contentTransEmpty')
                      }
                      tone={complete ? 'success' : titleVal ? 'warning' : 'neutral'}
                      dot
                    />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {titleVal || t('missingTranslationHint')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(post)}
                  className="shrink-0 rounded-md border border-[var(--tm-hairline)] px-2.5 py-1 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  {t('actionEdit')}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
