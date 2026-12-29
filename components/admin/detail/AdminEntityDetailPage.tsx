'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  Box,
  ExternalLink,
  Loader2,
  Lock,
  Package,
  Search,
  Tag,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { resolveLocalized } from '@/lib/i18n/messages';
import {
  buildCompanyLegalTokens,
  resolveLegalTokens,
  type CompanyTokenSource,
} from '@/lib/legalPlaceholders';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { cn } from '@/lib/utils';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { SeoPreviewUrl } from '@/components/tm-ui/SeoPreviewUrl';
import { ImageGallery } from '@/components/tm-ui/SmartImage';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { PageDetailPreview } from '../views/content/PageDetailPreview';
import { PostDetailPreview } from '../views/content/PostDetailPreview';
import type { ContentPost, PostFormatType } from '../views/PostsView';
import { formatVnd, type ProductItem, type StaticPageItem } from '../types';

const Model3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-xs text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading 3D...
    </div>
  ),
});

export type AdminDetailEntityType = 'page' | 'post' | 'product';

interface AdminEntityDetailPageProps {
  entityType: AdminDetailEntityType;
  id: string;
}

type FetchState<T> =
  | { kind: 'loading' }
  | { kind: 'auth_required' }
  | { kind: 'not_found' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; item: T };

function getEntityMeta(entityType: AdminDetailEntityType) {
  switch (entityType) {
    case 'page':
      return {
        apiBase: '/api/pages',
        listHref: '/pages',
        labelKey: 'detailPageLabel' as const,
      };
    case 'post':
      return {
        apiBase: '/api/posts',
        listHref: '/posts',
        labelKey: 'detailPostLabel' as const,
      };
    default:
      return {
        apiBase: '/api/products',
        listHref: '/products',
        labelKey: 'detailProductLabel' as const,
      };
  }
}

export function AdminEntityDetailPage({ entityType, id }: AdminEntityDetailPageProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const meta = getEntityMeta(entityType);

  const [state, setState] = useState<FetchState<StaticPageItem | ContentPost | ProductItem>>({
    kind: 'loading',
  });
  const [pageCompany, setPageCompany] = useState<CompanyTokenSource | null>(null);
  const [productDescLocale, setProductDescLocale] = useState<string>(locale || defaultContentLocale);

  useEffect(() => {
    let active = true;
    setState({ kind: 'loading' });
    setPageCompany(null);
    apiFetch(`${meta.apiBase}/${encodeURIComponent(id)}`)
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401 || res.status === 403) {
          setState({ kind: 'auth_required' });
          return;
        }
        if (res.status === 404 || res.status === 400) {
          setState({ kind: 'not_found' });
          return;
        }
        if (!res.ok) {
          setState({ kind: 'error', message: t('detailNotFound') });
          return;
        }
        const data = await res.json();
        if (!active) return;
        if (!data?.item) {
          setState({ kind: 'not_found' });
          return;
        }
        if (data?.company) {
          setPageCompany(data.company as CompanyTokenSource);
        }
        setState({ kind: 'ready', item: data.item });
      })
      .catch(() => {
        if (!active) return;
        setState({ kind: 'error', message: t('detailNotFound') });
      });

    return () => {
      active = false;
    };
  }, [id, meta.apiBase, t]);

  const templateLabel: Record<StaticPageItem['template'], string> = useMemo(
    () => ({
      standard: t('pagesTplStandard'),
      landing: t('pagesTplLanding'),
      policy: t('pagesTplPolicy'),
      contact: t('pagesTplContact'),
    }),
    [t]
  );

  const pageStatusMeta: Record<StaticPageItem['status'], { text: string; color: string }> = useMemo(
    () => ({
      published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
      draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    }),
    [t]
  );

  const postStatusMeta: Record<ContentPost['status'], { text: string; color: string }> = useMemo(
    () => ({
      published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
      draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
      scheduled: { text: t('statusScheduled'), color: 'text-amber-600 dark:text-amber-400' },
    }),
    [t]
  );

  const postFormatLabel: Record<PostFormatType, string> = useMemo(
    () => ({
      standard: t('postFormatStandard'),
      gallery: t('postFormatGallery'),
      video: t('postFormatVideo'),
      audio: t('postFormatAudio'),
      quote: t('postFormatQuote'),
      link: t('postFormatLink'),
      dynamic: t('postFormatDynamic'),
      '3d': t('postFormat3d'),
    }),
    [t]
  );

  const headerTitle = useMemo(() => {
    if (state.kind !== 'ready') return t(meta.labelKey);
    if (entityType === 'product') {
      const p = state.item as ProductItem;
      return resolveLocalized(p.name ?? {}, locale, defaultContentLocale) || p.sku || t(meta.labelKey);
    }
    const item = state.item as StaticPageItem | ContentPost;
    const raw = resolveLocalized(item.title ?? {}, locale, defaultContentLocale) || t(meta.labelKey);
    if (entityType === 'page' && pageCompany) {
      const tokens = buildCompanyLegalTokens(pageCompany, locale, defaultContentLocale, {
        brandName: pageCompany.brandName?.trim() || '',
        email: pageCompany.email?.trim() || '',
      });
      return resolveLegalTokens(raw, tokens);
    }
    return raw;
  }, [state, entityType, locale, defaultContentLocale, t, meta.labelKey, pageCompany]);

  const headerSubtitle = useMemo(() => {
    if (state.kind !== 'ready') return id;
    if (entityType === 'page') {
      const p = state.item as StaticPageItem;
      return `${templateLabel[p.template]} · ${pageStatusMeta[p.status].text} · ${p.updatedAt}`;
    }
    if (entityType === 'post') {
      const p = state.item as ContentPost;
      return `${p.category} · ${postFormatLabel[p.format ?? 'standard']} · ${(postStatusMeta[p.status] ?? postStatusMeta.draft).text} · ${p.updatedAt}`;
    }
    const p = state.item as ProductItem;
    const statusText =
      p.status === 'active'
        ? t('statusActive')
        : p.status === 'out_of_stock'
          ? t('productStatusOut')
          : t('statusDraft');
    return `${p.sku} · ${statusText} · ${p.updatedAt}`;
  }, [state, id, entityType, templateLabel, pageStatusMeta, postFormatLabel, postStatusMeta, t]);

  const openListUrl = meta.listHref;

  return (
    <div className="relative min-h-dvh w-full text-slate-900 dark:text-slate-100">
      <AppBackdrop grid />
      <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-12 pt-4 sm:px-6">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 -mx-1 mb-5 flex items-center justify-between gap-3 border-b border-[var(--tm-hairline)] bg-[var(--tm-canvas)]/90 px-1 py-2.5 backdrop-blur-md">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  href={openListUrl}
                  aria-label={t('detailBackToList')}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-0 bg-transparent text-slate-600 shadow-none transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t('detailBackToList')}</TooltipContent>
            </Tooltip>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-medium text-slate-900 sm:text-base dark:text-slate-100">
                {headerTitle}
              </h1>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <Link href={openListUrl} className="shrink-0">
            <Button type="button" variant="outline" size="sm" className="h-8 gap-1.5 font-normal">
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('detailOpenListBtn')}</span>
            </Button>
          </Link>
        </header>

        {/* Body */}
        {state.kind === 'loading' && (
          <div className="glass-panel flex min-h-[260px] items-center justify-center rounded-xl p-8">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-indigo-500" />
            <span className="text-xs text-slate-500 dark:text-slate-400">{t('loading')}</span>
          </div>
        )}

        {state.kind === 'auth_required' && (
          <div className="glass-panel flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-xl p-8 text-center">
            <Lock className="h-8 w-8 text-amber-500" />
            <p className="max-w-sm text-sm text-slate-700 dark:text-slate-200">
              {t('detailAuthRequired')}
            </p>
            <Link href="/login">
              <Button size="md">{t('detailLoginBtn')}</Button>
            </Link>
          </div>
        )}

        {(state.kind === 'not_found' || state.kind === 'error') && (
          <div className="glass-panel flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-xl p-8 text-center">
            <AlertCircle className="h-8 w-8 text-slate-400" />
            <p className="max-w-sm text-sm text-slate-700 dark:text-slate-200">
              {state.kind === 'error' ? state.message : t('detailNotFound')}
            </p>
            <Link href={openListUrl}>
              <Button variant="outline" size="md">
                {t('detailBackToList')}
              </Button>
            </Link>
          </div>
        )}

        {state.kind === 'ready' && entityType === 'page' && (
          <div className="glass-panel rounded-xl p-5 sm:p-6">
            <PageDetailPreview
              page={state.item as StaticPageItem}
              company={pageCompany}
              templateLabel={templateLabel}
              statusMeta={pageStatusMeta}
              onEdit={() => {
                window.location.href = '/pages';
              }}
            />
          </div>
        )}

        {state.kind === 'ready' && entityType === 'post' && (
          <div className="glass-panel rounded-xl p-5 sm:p-6">
            <PostDetailPreview
              post={state.item as ContentPost}
              formatLabel={postFormatLabel}
              statusMeta={postStatusMeta}
              onEdit={() => {
                window.location.href = '/posts';
              }}
            />
          </div>
        )}

        {state.kind === 'ready' && entityType === 'product' && (() => {
          const product = state.item as ProductItem;
          const productName = resolveLocalized(product.name ?? {}, locale, defaultContentLocale);
          const productSlug = resolveLocalized(product.slug ?? {}, locale, defaultContentLocale);
          const mediaItems = [
            ...(product.thumbnail ? [product.thumbnail] : []),
            ...(Array.isArray(product.gallery)
              ? product.gallery.filter((g) => g && g !== product.thumbnail)
              : []),
          ];
          const rawDesc = resolveLocalized(product.description ?? {}, productDescLocale, defaultContentLocale, '');
          const hasDesc = Boolean(
            rawDesc.replace(/<[^>]*>/g, '').trim() || /<(?:img|iframe|hr|table)\b/i.test(rawDesc)
          );
          const marginPct =
            product.price > 0 && typeof product.costPrice === 'number' && product.costPrice > 0
              ? Math.round(((product.price - product.costPrice) / product.price) * 100)
              : null;
          const variants = Array.isArray(product.variants) ? product.variants : [];
          const attributes = Array.isArray(product.attributes) ? product.attributes : [];

          return (
            <div className="glass-panel space-y-6 rounded-xl p-5 sm:p-6">
              {/* Media Gallery & 3D */}
              {mediaItems.length > 0 && (
                <ImageGallery
                  items={mediaItems}
                  alt={productName}
                  layout="hero-thumbs"
                  preset="preview"
                  thumbPreset="thumb"
                  heroAspectClassName="aspect-[16/9]"
                />
              )}

              {product.model3d?.url && (
                <section className="space-y-2">
                  <h2 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <Box className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('contentModel3dHeading')}</span>
                  </h2>
                  <Model3DPreview
                    url={product.model3d.url}
                    posterUrl={product.model3d.posterUrl || product.thumbnail}
                    usdzUrl={product.model3d.usdzUrl}
                    autoRotate={product.model3d.autoRotate}
                    cameraControls={product.model3d.cameraControls}
                    autoPlayAnimation={product.model3d.autoPlayAnimation}
                    className="h-72 w-full"
                  />
                </section>
              )}

              {/* Metrics strip */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colPrice')}</p>
                  <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                    {formatVnd(product.price, locale)}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('prodCostLabel')}</p>
                  <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-700 dark:text-slate-200">
                    {product.costPrice ? formatVnd(product.costPrice, locale) : '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('prodMarginLabel')}</p>
                  <p
                    className={cn(
                      'mt-1 font-mono text-sm font-medium tabular-nums',
                      marginPct === null
                        ? 'text-slate-400'
                        : marginPct >= 20
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : marginPct > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {marginPct !== null ? `${marginPct}%` : '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{t('colStock')}</p>
                  <p className="mt-1 font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
                    {product.stock} {product.uom || ''}
                  </p>
                </div>
              </div>

              {/* Tags */}
              {Array.isArray(product.tags) && product.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag className="h-3.5 w-3.5 text-slate-400" />
                  {product.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Rich HTML Description */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t('fieldDescription')} ({productDescLocale.toUpperCase()})
                  </h2>
                  <div className="inline-flex rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
                    {(['vi', 'en'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setProductDescLocale(code)}
                        className={cn(
                          'h-6 rounded-[4px] px-2 font-mono text-[11px] uppercase transition-colors',
                          productDescLocale === code
                            ? 'bg-[var(--tm-surface-solid)] text-slate-900 shadow-xs dark:bg-indigo-500/20 dark:text-indigo-200'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        )}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>
                {hasDesc ? (
                  <div
                    className="tm-editor-prose max-h-[420px] overflow-y-auto rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-4 text-sm text-slate-700 dark:text-slate-200"
                    dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(rawDesc) }}
                  />
                ) : (
                  <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
                    {t('previewNoContent')}
                  </div>
                )}
              </section>

              {/* Attributes */}
              {attributes.length > 0 && (
                <section className="space-y-2">
                  <h2 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <Package className="h-3.5 w-3.5 text-indigo-500" />
                    <span>{t('prodSpecsTitle')}</span>
                  </h2>
                  <div className="divide-y divide-[var(--tm-hairline)] rounded-xl border border-[var(--tm-hairline)]">
                    {attributes.map((attr, idx) => (
                      <div key={attr.code || idx} className="flex items-center justify-between gap-4 px-3.5 py-2 text-xs">
                        <span className="text-slate-500 dark:text-slate-400">{attr.label}</span>
                        <span className="text-right font-medium text-slate-800 dark:text-slate-100">
                          {attr.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Variants */}
              {variants.length > 0 && (
                <section className="space-y-2">
                  <h2 className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {variants.length} {t('prodVariantsSuffix')}
                  </h2>
                  <div className="overflow-x-auto rounded-xl border border-[var(--tm-hairline)]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-[11px] text-slate-500">
                        <tr>
                          <th className="px-3 py-2 font-medium">{t('colSku')}</th>
                          <th className="px-3 py-2 font-medium">{t('colTitle')}</th>
                          <th className="px-3 py-2 text-right font-medium">{t('colPrice')}</th>
                          <th className="px-3 py-2 text-right font-medium">{t('colStock')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--tm-hairline)]">
                        {variants.map((v) => (
                          <tr key={v.id || v.sku}>
                            <td className="px-3 py-2 font-mono text-[11px] text-slate-500">{v.sku}</td>
                            <td className="px-3 py-2 font-medium text-slate-800 dark:text-slate-100">
                              {v.label}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              {formatVnd(v.price, locale)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums">
                              <StatusBadge
                                label={String(v.stock)}
                                tone={v.stock > 0 ? 'success' : 'danger'}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Unified SEO Preview */}
              <section className="space-y-2 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Search className="h-3.5 w-3.5 text-slate-400" />
                  <span>{t('seoSerpPreviewTitle')}</span>
                </div>
                <SeoPreviewUrl
                  path={`products/${productSlug || product.sku.toLowerCase()}`}
                  adminDetailPath={`/products/${product.id}`}
                />
                <p className="line-clamp-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
                  {resolveLocalized(
                    product.seo?.metaTitle ?? {},
                    locale,
                    defaultContentLocale,
                    productName || t('prodSearchTitleFallback')
                  )}
                </p>
                <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {resolveLocalized(
                    product.seo?.metaDescription ?? {},
                    locale,
                    defaultContentLocale,
                    t('prodSearchDescFallback')
                  )}
                </p>
              </section>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
