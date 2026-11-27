'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FileText, Moon, ShieldCheck, Sun } from 'lucide-react';
import type { LegalDocumentData } from '@/lib/legalDocs.server';
import { cn } from '@/lib/utils';
import { AppBackdrop } from '@/components/tm-ui/AppBackdrop';
import { useBrand } from '@/components/tm-ui/BrandProvider';
import { BrandIcon } from '@/components/tm-ui/BrandIcon';
import { useTheme } from '@/components/tm-ui/ThemeProvider';

export function LegalDocumentView({ doc }: { doc: LegalDocumentData }) {
  const { brand } = useBrand();
  const { resolvedTheme, toggleTheme } = useTheme();
  const isPrivacy = doc.slug === 'privacy-policy';

  return (
    <div className="relative flex min-h-screen flex-col text-slate-900 dark:text-slate-100">
      <AppBackdrop grid />

      {/* Full-width Minimal Glass Header */}
      <header className="tm-chrome-glass sticky top-0 z-30 border-b border-[var(--tm-hairline)]">
        <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/login" className="flex items-center gap-2.5">
            <BrandIcon size="md" />
            <span className="font-display text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              {brand.name}
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <nav className="hidden items-center gap-1 sm:flex">
              <Link
                href="/privacy"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                  isPrivacy
                    ? 'bg-[var(--tm-accent-soft)] text-indigo-600 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Privacy Policy</span>
              </Link>
              <Link
                href="/terms"
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors',
                  !isPrivacy
                    ? 'bg-[var(--tm-accent-soft)] text-indigo-600 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300'
                )}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Terms of Service</span>
              </Link>
            </nav>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-600" />
              )}
            </button>

            <Link
              href="/login"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-[var(--tm-surface-subtle)] dark:text-slate-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Document Body */}
      <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <article className="glass-panel p-6 sm:p-10">
          <div className="mb-6 border-b border-[var(--tm-hairline)] pb-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {isPrivacy ? (
                  <ShieldCheck className="h-3 w-3 text-indigo-500" />
                ) : (
                  <FileText className="h-3 w-3 text-indigo-500" />
                )}
                {isPrivacy ? 'Google OAuth & Data Compliance' : 'Platform Terms'}
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Updated: {doc.updatedAt}
              </span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              {doc.title}
            </h1>
          </div>

          <div
            className="tm-editor-prose text-sm leading-relaxed text-slate-700 dark:text-slate-300"
            dangerouslySetInnerHTML={{ __html: doc.html }}
          />
        </article>
      </main>

      <footer className="relative z-10 py-6 text-center text-[11px] text-slate-500">
        <div className="flex items-center justify-center gap-3">
          <Link href="/privacy" className="hover:text-slate-900 dark:hover:text-slate-200">
            Privacy Policy
          </Link>
          <span>·</span>
          <Link href="/terms" className="hover:text-slate-900 dark:hover:text-slate-200">
            Terms of Service
          </Link>
        </div>
        <p className="mt-1">
          {brand.name} · v0.1.0
        </p>
      </footer>
    </div>
  );
}
