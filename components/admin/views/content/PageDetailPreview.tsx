'use client';

import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  Box,
  Calendar,
  FileText,
  Globe,
  Layers,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import { resolveLocalized } from '@/lib/i18n/messages';
import {
  buildCompanyLegalTokens,
  resolveLegalTokens,
  type CompanyTokenSource,
} from '@/lib/legalPlaceholders';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { EditLocaleDropdown } from '@/components/tm-ui/EditLocaleDropdown';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { SeoPreviewUrl } from '@/components/tm-ui/SeoPreviewUrl';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import type { StaticPageItem } from '../../types';

const Model3DPreview = dynamic(() => import('@/components/tm-ui/Model3DPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-xs text-slate-400">
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      Loading 3D...
    </div>
  ),
});

function getPageTemplateIcon(template: StaticPageItem['template']) {
  switch (template) {
    case 'landing':
      return Layers;
    case 'policy':
      return ShieldCheck;
    case 'contact':
      return MapPin;
    default:
      return FileText;
  }
}

interface PageDetailPreviewProps {
  page: StaticPageItem;
  company?: CompanyTokenSource | null;
  templateLabel: Record<StaticPageItem['template'], string>;
  statusMeta: Record<StaticPageItem['status'], { text: string; color: string }>;
  onEdit: (page: StaticPageItem) => void;
}

export function PageDetailPreview({
  page,
  company,
  templateLabel,
  statusMeta,
  onEdit,
}: PageDetailPreviewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [previewLocale, setPreviewLocale] = useState<string>(locale || defaultContentLocale);

  const TemplateIcon = getPageTemplateIcon(page.template);
  const status = statusMeta[page.status] ?? statusMeta.draft;

  const legalTokens = useMemo(
    () =>
      company
        ? buildCompanyLegalTokens(company, previewLocale, defaultContentLocale, {
            brandName: company.brandName?.trim() || '',
            email: company.email?.trim() || '',
          })
        : null,
    [company, previewLocale, defaultContentLocale]
  );

  const rawDisplayTitle = resolveLocalized(page.title ?? {}, previewLocale, defaultContentLocale);
  const displayTitle = legalTokens
    ? resolveLegalTokens(rawDisplayTitle, legalTokens)
    : rawDisplayTitle;
  const displaySlug = resolveLocalized(page.slug ?? {}, previewLocale, defaultContentLocale);
  const rawBody = resolveLocalized(page.body ?? {}, previewLocale, defaultContentLocale, '');
  const hasBody = Boolean(
    rawBody.replace(/<[^>]*>/g, '').trim() || /<(?:img|iframe|hr|table)\b/i.test(rawBody)
  );

  const rawSeoTitle = resolveLocalized(
    page.seoTitle ?? {},
    previewLocale,
    defaultContentLocale,
    displayTitle
  );
  const seoTitle = legalTokens ? resolveLegalTokens(rawSeoTitle, legalTokens) : rawSeoTitle;
  const rawSeoDescription = resolveLocalized(
    page.seoDescription ?? {},
    previewLocale,
    defaultContentLocale,
    ''
  );
  const seoDescription = legalTokens
    ? resolveLegalTokens(rawSeoDescription, legalTokens)
    : rawSeoDescription;
  const seoKeywords = useMemo(
    () => (Array.isArray(page.seoKeywords) ? page.seoKeywords.filter(Boolean) : []),
    [page.seoKeywords]
  );

  const sanitizedBodyHtml = useMemo(() => {
    if (!hasBody) return '';
    const clean = sanitizeRichHtml(rawBody);
    return legalTokens ? resolveLegalTokens(clean, legalTokens, { escapeHtml: true }) : clean;
  }, [hasBody, rawBody, legalTokens]);

  return (
    <div className="space-y-5">
      {/* Locale switcher & template/status/sitemap header strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2 py-1 font-medium text-slate-700 dark:text-slate-200">
            <TemplateIcon className="h-3.5 w-3.5 text-indigo-500" />
            <span>{templateLabel[page.template]}</span>
          </span>
          <span className={cn('text-xs font-medium', status.color)}>{status.text}</span>
          {page.showInSitemap && (
            <StatusBadge label={t('pagesSitemapBadge')} tone="success" dot />
          )}
        </div>

        <EditLocaleDropdown
          value={previewLocale}
          languages={enabledLanguages}
          onChange={setPreviewLocale}
          filledMap={Object.fromEntries(
            enabledLanguages.map((l) => [l.code, Boolean(page.title[l.code]?.trim())])
          )}
        />
      </div>

      {/* Metadata strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <User className="h-3.5 w-3.5" />
          <span className="text-slate-700 dark:text-slate-200">{page.author || '—'}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5" />
          <span className="font-mono">{page.updatedAt}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5" />
          <span className="font-mono text-[11px] uppercase text-slate-600 dark:text-slate-300">
            {page.editorPreference === 'tinymce' ? 'TinyMCE' : 'TipTap'}
          </span>
        </span>
        {displaySlug && (
          <span className="truncate font-mono text-[11px] text-slate-400">/{displaySlug}</span>
        )}
      </div>

      {/* Interactive 3D Model Preview */}
      {page.model3d?.url && (
        <section className="space-y-2">
          <h4 className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <Box className="h-3.5 w-3.5 text-indigo-500" />
            <span>{t('contentModel3dHeading')}</span>
          </h4>
          <Model3DPreview
            url={page.model3d.url}
            posterUrl={page.model3d.posterUrl}
            usdzUrl={page.model3d.usdzUrl}
            autoRotate={page.model3d.autoRotate}
            cameraControls={page.model3d.cameraControls}
            autoPlayAnimation={page.model3d.autoPlayAnimation}
            className="h-64 w-full"
          />
        </section>
      )}

      {/* Sanitized Rich HTML Body */}
      <section className="space-y-2">
        <h4 className="text-xs font-medium text-slate-600 dark:text-slate-300">
          {t('fieldContent')} ({previewLocale.toUpperCase()})
        </h4>
        {hasBody ? (
          <div
            className="tm-editor-prose max-h-[420px] overflow-y-auto rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-4 text-sm text-slate-700 dark:text-slate-200"
            dangerouslySetInnerHTML={{ __html: sanitizedBodyHtml }}
          />
        ) : (
          <div className="rounded-lg border border-dashed border-[var(--tm-hairline)] px-4 py-5 text-center text-xs text-slate-400">
            {t('missingTranslationHint')}
          </div>
        )}
      </section>

      {/* Unified Storefront SEO / SERP Preview */}
      <section className="space-y-2 rounded-xl border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <span>{t('seoSerpPreviewTitle')}</span>
        </div>
        <SeoPreviewUrl
          path={displaySlug || 'trang-tinh'}
          adminDetailPath={`/pages/${page.id}`}
        />
        <p className="line-clamp-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
          {seoTitle || t('pageSerpDefaultTitle')}
        </p>
        <p className="line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {seoDescription || t('pageSerpDefaultDesc')}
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
            const titleVal = page.title[lang.code]?.trim();
            const rawLangBody = page.body[lang.code] ?? '';
            const hasLangBody = Boolean(
              rawLangBody.replace(/<[^>]*>/g, '').trim() ||
                /<(?:img|iframe|hr|table)\b/i.test(rawLangBody)
            );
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
                  <div className="flex flex-wrap items-center gap-2">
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onEdit(page)}
                  className="shrink-0"
                >
                  {t('actionEdit')}
                </Button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
