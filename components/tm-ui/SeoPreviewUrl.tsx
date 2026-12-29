'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { resolvePreviewTarget } from '@/lib/storefrontUrl';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useI18n } from './I18nProvider';

interface SeoPreviewUrlProps {
  /** Storefront path segment, e.g. `dieu-khoan-su-dung`, `posts/hello`, `products/sku-1`. */
  path: string;
  /** Internal admin detail route fallback when `NEXT_PUBLIC_SITE_URL` is unset (e.g. `/pages/${id}`). */
  adminDetailPath?: string;
  className?: string;
}

/**
 * Renders the URL line inside SEO / Google SERP previews:
 * - When `NEXT_PUBLIC_SITE_URL` is configured: opens the live storefront URL in a new tab (`_blank`).
 * - When unconfigured: shows an amber warning icon with tooltip info and links directly
 *   to the internal admin detail page (`/pages/[id]`, `/posts/[id]`, `/products/[id]`) in a new tab (`_blank`).
 */
export function SeoPreviewUrl({ path, adminDetailPath, className }: SeoPreviewUrlProps) {
  const { t } = useI18n();
  const [origin, setOrigin] = useState<string>('');

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const target = resolvePreviewTarget(path, adminDetailPath, origin);
  const warningText = target.href ? t('seoSiteUrlMissingWarning') : t('seoUnsavedDetailHint');

  return (
    <div className={cn('flex min-w-0 items-center gap-1.5', className)}>
      {!target.isConfigured && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={warningText}
              className="inline-flex shrink-0 cursor-help items-center justify-center rounded-sm text-amber-500 transition-colors hover:text-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 dark:text-amber-400 dark:hover:text-amber-300"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs text-xs leading-relaxed">
            {warningText}
          </TooltipContent>
        </Tooltip>
      )}

      {target.href ? (
        <a
          href={target.href}
          target="_blank"
          rel="noopener noreferrer"
          title={target.isConfigured ? t('seoOpenStorefrontHint') : t('seoOpenDetailHint')}
          className={cn(
            'inline-flex min-w-0 max-w-full items-center gap-1 font-mono text-[11px] hover:underline',
            target.isConfigured
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-amber-700 dark:text-amber-300'
          )}
        >
          <span className="truncate">{target.displayUrl}</span>
          <ExternalLink className="h-3 w-3 shrink-0 opacity-80" />
        </a>
      ) : (
        <p className="truncate font-mono text-[11px] text-amber-700/90 dark:text-amber-300/90">
          {target.displayUrl}
        </p>
      )}
    </div>
  );
}
