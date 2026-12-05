'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Globe, Home, Moon, Scale, ShieldCheck, Sun } from 'lucide-react';
import type { LegalDocumentData } from '@/lib/legalDocs.server';
import { cn } from '@/lib/utils';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { useBrand } from '@/components/tm-ui/BrandProvider';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { useTheme } from '@/components/tm-ui/ThemeProvider';

export function LegalDocumentView({ doc }: { doc: LegalDocumentData }) {
  const { brand } = useBrand();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { locale, setLocale, t } = useI18n();
  const { authenticated, user } = useAuth();
  const isPrivacy = doc.slug === 'privacy-policy';
  const isVi = locale === 'vi';

  const activeDoc = isVi ? doc.locales.vi : doc.locales.en;
  const homeHref =
    user?.role === 'customer' ? '/portal' : user?.role === 'supplier' ? '/supplier' : '/';

  return (
    <div className="relative flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
      <AppBackdrop grid />

      {/* Full-width Minimal Glass Header */}
      <header className="tm-chrome-glass sticky top-0 z-30 border-b border-[var(--tm-hairline)]">
        <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href={authenticated ? homeHref : '/login'} className="flex items-center gap-2.5">
            <BrandIcon size="md" />
            <span className="font-display text-sm font-medium tracking-tight text-slate-900 dark:text-white">
              {brand.name}
            </span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <nav className="hidden items-center gap-1 sm:flex">
              <Link
                href="/privacy"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-normal transition-colors',
                  isPrivacy
                    ? 'bg-[var(--tm-accent-soft)] font-medium text-indigo-600 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{t('legalPrivacyTitle')}</span>
              </Link>
              <Link
                href="/terms"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-normal transition-colors',
                  !isPrivacy
                    ? 'bg-[var(--tm-accent-soft)] font-medium text-indigo-600 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                )}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>{t('legalTermsTitle')}</span>
              </Link>
            </nav>

            <button
              type="button"
              onClick={() => setLocale(isVi ? 'en' : 'vi')}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-2.5 text-[11px] font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{locale.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
            </button>

            <Link
              href={authenticated ? homeHref : '/login'}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              {authenticated ? (
                <>
                  <Home className="h-3.5 w-3.5" />
                  <span>{t('legalBackHome')}</span>
                </>
              ) : (
                <>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t('legalSignIn')}</span>
                </>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Document Body */}
      <main className="relative z-10 mx-auto w-full max-w-[var(--tm-prose-max-w,960px)] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {/* Mobile switch tabs between Privacy & Terms */}
        <div className="mb-4 flex items-center gap-1.5 sm:hidden">
          <Link
            href="/privacy"
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border text-xs font-normal transition-colors',
              isPrivacy
                ? 'border-indigo-500/40 bg-[var(--tm-accent-soft)] font-medium text-indigo-600 dark:text-indigo-300'
                : 'border-[var(--tm-hairline)] bg-[var(--tm-surface)] text-slate-600 dark:text-slate-300'
            )}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t('legalPrivacyShort')}</span>
          </Link>
          <Link
            href="/terms"
            className={cn(
              'inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md border text-xs font-normal transition-colors',
              !isPrivacy
                ? 'border-indigo-500/40 bg-[var(--tm-accent-soft)] font-medium text-indigo-600 dark:text-indigo-300'
                : 'border-[var(--tm-hairline)] bg-[var(--tm-surface)] text-slate-600 dark:text-slate-300'
            )}
          >
            <Scale className="h-3.5 w-3.5" />
            <span>{t('legalTermsShort')}</span>
          </Link>
        </div>

        <article className="glass-panel p-5 sm:p-9">
          <div className="mb-6 border-b border-[var(--tm-hairline)] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {isPrivacy ? (
                  <ShieldCheck className="h-3 w-3 text-indigo-500" />
                ) : (
                  <Scale className="h-3 w-3 text-indigo-500" />
                )}
                {isPrivacy ? t('legalPrivacyBadge') : t('legalTermsBadge')}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {t('legalUpdatedLabel')}: {doc.updatedAt}
              </span>
            </div>
            <h1 className="mt-3 font-display text-xl font-medium tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              {activeDoc.title}
            </h1>
          </div>

          <div
            className="tm-editor-prose text-sm leading-relaxed text-slate-700 dark:text-slate-300"
            dangerouslySetInnerHTML={{ __html: activeDoc.html }}
          />
        </article>
      </main>

      <footer className="relative z-10 py-6 text-center text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            {t('legalBackHome')}
          </Link>
          <span>·</span>
          <Link href="/login" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            {t('legalSignIn')}
          </Link>
          <span>·</span>
          <Link href="/privacy" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            {t('legalPrivacyTitle')}
          </Link>
          <span>·</span>
          <Link href="/terms" className="underline-offset-4 hover:text-slate-900 hover:underline dark:hover:text-white">
            {t('legalTermsTitle')}
          </Link>
        </div>
        <p className="mt-1 text-slate-400 dark:text-slate-500">
          {brand.name} · v0.1.0
        </p>
      </footer>
    </div>
  );
}
