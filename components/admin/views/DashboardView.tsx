'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileJson, Plus, Settings } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { formatMoneyWithConfig, type SystemConfigData } from '@/lib/systemConfig';
import { cn } from '@/lib/utils';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import type { PageAction } from '@/components/tm-ui/types';
import type { NavTab } from '@/lib/adminRoutes';
import {
  formatVnd,
  type DashboardAnalyticsData,
  type OrderItem,
} from '../types';
import type { ContentPost } from './PostsView';

interface DashboardViewProps {
  posts: ContentPost[];
  orders: OrderItem[];
  configForm: SystemConfigData;
  isAuthSignedIn: boolean;
  pendingOrdersCount: number;
  lowStockCount: number;
  onNavigate: (tab: NavTab) => void;
  onCreatePost: () => void;
  onPreviewPost: (post: ContentPost) => void;
  showToast: (msg: string) => void;
}

export function DashboardView({
  posts,
  orders,
  configForm,
  isAuthSignedIn,
  pendingOrdersCount,
  lowStockCount,
  onNavigate,
  onCreatePost,
  onPreviewPost,
  showToast,
}: DashboardViewProps) {
  const { locale, t, enabledLanguages, defaultContentLocale } = useI18n();
  const [chartRange, setChartRange] = useState<'7d' | '30d'>('7d');
  const [dashAnalytics, setDashAnalytics] = useState<DashboardAnalyticsData | null>(null);

  useEffect(() => {
    if (!isAuthSignedIn) return;
    let cancelled = false;
    void apiFetch('/api/analytics/dashboard')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: DashboardAnalyticsData | null) => {
        if (!cancelled && data) setDashAnalytics(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthSignedIn]);

  const statusMeta: Record<ContentPost['status'], { text: string; color: string }> = {
    published: { text: t('statusPublished'), color: 'text-emerald-600 dark:text-emerald-400' },
    draft: { text: t('statusDraft'), color: 'text-slate-500 dark:text-slate-400' },
    scheduled: { text: t('statusScheduled'), color: 'text-amber-600 dark:text-amber-400' },
  };

  const missingTranslationsCount = useMemo(
    () => posts.filter((p) => enabledLanguages.some((l) => !p.title[l.code]?.trim())).length,
    [posts, enabledLanguages]
  );

  const translationCoveragePct = useMemo(() => {
    const totalSlots = posts.length * enabledLanguages.length;
    if (totalSlots === 0) return 100;
    let filled = 0;
    for (const p of posts) {
      for (const l of enabledLanguages) {
        if (p.title[l.code]?.trim()) filled++;
      }
    }
    return Math.round((filled / totalSlots) * 100);
  }, [posts, enabledLanguages]);

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'cancelled')
        .reduce((sum, o) => sum + o.total, 0),
    [orders]
  );

  const completedOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'completed').length,
    [orders]
  );

  const rawSeries =
    chartRange === '7d'
      ? (dashAnalytics?.series7d ?? [])
      : (dashAnalytics?.series30d ?? []);
  const maxSeriesRevenue = Math.max(1, ...rawSeries.map((pt) => pt.revenue));
  const chartData = rawSeries.map((pt) => ({
    label: pt.label,
    orders: pt.orders,
    revenue: pt.revenue,
    pct: pt.revenue > 0 ? Math.max(8, Math.round((pt.revenue / maxSeriesRevenue) * 100)) : 4,
  }));

  const dashboardActions: PageAction[] = useMemo(
    () => [
      {
        id: 'new-post',
        label: t('actionNewPost'),
        icon: Plus,
        primary: true,
        onSelect: onCreatePost,
      },
      {
        id: 'go-config',
        label: t('actionSettings'),
        icon: Settings,
        primary: true,
        tone: 'neutral',
        onSelect: () => onNavigate('company-config'),
      },
      {
        id: 'export-summary',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-orders-summary.csv',
            [
              t('colOrderCode'),
              t('colCustomer'),
              t('colTotal'),
              t('colPayment'),
              t('colStatus'),
              t('colUpdated'),
            ],
            orders.map((o) => [
              o.orderCode,
              o.customerName,
              o.total,
              o.paymentStatus,
              o.status,
              o.createdAt,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-summary-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-orders-summary.json', {
            exportedAt: new Date().toISOString(),
            totalOrders: orders.length,
            totalRevenue,
            items: orders,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, orders, totalRevenue]
  );

  return (
    <Page
      title={t('overviewTitle')}
      subtitle={t('overviewSubtitle')}
      actions={dashboardActions}
    >
      <BentoGrid>
        <BentoCard span={3} spanSm={3} blur>
          <div className="pt-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiRevenue')}</p>
            <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {formatMoneyWithConfig(totalRevenue, configForm)}
            </p>
            <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
              {t('kpiRevenueDelta')}
            </p>
          </div>
        </BentoCard>

        <BentoCard span={3} spanSm={3} blur>
          <div className="pt-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiOrders')}</p>
            <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {completedOrdersCount} / {orders.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('kpiOrdersDelta')}
            </p>
          </div>
        </BentoCard>

        <BentoCard span={3} spanSm={3} blur>
          <div className="pt-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiPosts')}</p>
            <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {posts.filter((p) => p.status === 'published').length} / {posts.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('kpiPostsSub')}
            </p>
          </div>
        </BentoCard>

        <BentoCard span={3} spanSm={3} blur>
          <div className="pt-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('kpiLanguages')}</p>
            <p className="mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
              {enabledLanguages.length}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('kpiLanguagesSub')}: {translationCoveragePct}%
            </p>
          </div>
        </BentoCard>

        <BentoCard
          span={8}
          spanSm={6}
          title={t('chartTitle')}
          subtitle={t('chartSubtitle')}
          action={
            <div className="inline-flex items-center rounded-lg border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
              <button
                type="button"
                onClick={() => setChartRange('7d')}
                className={cn(
                  'h-6 rounded-md px-2 text-[11px] font-medium transition-colors',
                  chartRange === '7d'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {t('range7d')}
              </button>
              <button
                type="button"
                onClick={() => setChartRange('30d')}
                className={cn(
                  'h-6 rounded-md px-2 text-[11px] font-medium transition-colors',
                  chartRange === '30d'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                )}
              >
                {t('range30d')}
              </button>
            </div>
          }
        >
          <div className="mt-3 flex h-44 items-end gap-2.5 sm:gap-4">
            {chartData.length === 0 ? (
              <div className="flex h-full w-full items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                {t('dashAnalyticsRealBadge')}
              </div>
            ) : (
              chartData.map((bar) => (
                <div
                  key={bar.label}
                  className="flex flex-1 flex-col items-center gap-2"
                  title={`${bar.label}: ${formatVnd(bar.revenue, locale)}`}
                >
                  <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {bar.orders}
                  </span>
                  <div className="flex h-32 w-full items-end rounded-md bg-slate-200/60 p-1 dark:bg-white/[0.04]">
                    <div
                      style={{ height: `${bar.pct}%` }}
                      className="w-full rounded-sm bg-indigo-600/85 transition-all duration-200 dark:bg-indigo-500/80"
                    />
                  </div>
                  <span className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                    {bar.label}
                  </span>
                </div>
              ))
            )}
          </div>
        </BentoCard>

        <BentoCard
          span={4}
          spanSm={6}
          title={t('opsTitle')}
          subtitle={t('opsSubtitle')}
        >
          <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
            >
              <span className="text-slate-600 dark:text-slate-300">
                {t('opsPendingOrders')}
              </span>
              <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {pendingOrdersCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('shipping')}
              className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
            >
              <span className="text-slate-600 dark:text-slate-300">
                {t('dashOpsActiveShipments')}
              </span>
              <span className="font-mono font-medium tabular-nums text-sky-600 dark:text-sky-400">
                {dashAnalytics?.summary.activeShipments ?? 0}
              </span>
            </button>
            {configForm.inventory?.mode !== 'off' && (
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
              >
                <span className="text-slate-600 dark:text-slate-300">{t('opsLowStock')}</span>
                <span className="font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                  {lowStockCount}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
            >
              <span className="text-slate-600 dark:text-slate-300">
                {t('dashOpsNetCashflow30d')}
              </span>
              <span className="font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatVnd(dashAnalytics?.summary.netCashflow30d ?? 0, locale)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
            >
              <span className="text-slate-600 dark:text-slate-300">
                {t('dashOpsReceivables')}
              </span>
              <span className="font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                {formatVnd(dashAnalytics?.summary.receivablesTotal ?? 0, locale)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('content')}
              className="flex w-full items-center justify-between py-2.5 text-left transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
            >
              <span className="text-slate-600 dark:text-slate-300">
                {t('opsMissingTranslations')}
              </span>
              <span className="font-mono font-medium tabular-nums text-indigo-600 dark:text-indigo-400">
                {missingTranslationsCount}
              </span>
            </button>
          </div>
        </BentoCard>

        <BentoCard
          span={12}
          spanSm={6}
          solid
          title={t('recentPostsTitle')}
          subtitle={t('recentPostsSubtitle')}
          action={
            <button
              type="button"
              onClick={() => onNavigate('content')}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              {t('viewAll')}
            </button>
          }
          flush
        >
          <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
            {posts.slice(0, 4).map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => onPreviewPost(post)}
                className="flex min-h-[54px] w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50/90 dark:hover:bg-white/[0.025]"
              >
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-slate-900 dark:text-slate-100">
                    {resolveLocalized(post.title, locale, defaultContentLocale)}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <span>{post.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className={statusMeta[post.status].color}>
                      {statusMeta[post.status].text}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">
                      {enabledLanguages
                        .filter((l) => post.title[l.code]?.trim())
                        .map((l) => l.code.toUpperCase())
                        .join(' / ')}
                    </span>
                  </p>
                </div>
                <span className="shrink-0 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {post.updatedAt}
                </span>
              </button>
            ))}
          </div>
        </BentoCard>
      </BentoGrid>
    </Page>
  );
}
