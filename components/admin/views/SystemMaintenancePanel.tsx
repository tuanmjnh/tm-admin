'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileJson,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';

interface MaintenanceReport {
  connected: boolean;
  checkedAt: string;
  totalCollections: number;
  totalDocuments: number;
  totalDatabaseCollections?: number;
  totalDatabaseDocuments?: number;
  collections: Array<{ key: string; count: number }>;
  allDatabaseCollections?: Array<{ name: string; count: number; mapped: boolean }>;
  diagnostics: {
    zeroStockActiveCount: number;
    restockedOutCount: number;
    negativeStockCount: number;
    hasPrimaryCompany: boolean;
    hasPrimaryConfig: boolean;
    configSchemaMode?: 'primary' | 'kv' | 'none';
    hasDefaultLanguage: boolean;
  };
}

interface MaintenanceActionOutput {
  action: string;
  executedAt: string;
  summary: string;
}

interface SystemMaintenancePanelProps {
  showToast: (msg: string) => void;
}

export function SystemMaintenancePanel({ showToast }: SystemMaintenancePanelProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { isAdminOrRoot, getAuthHeader } = useAuth();
  const isAdmin = isAdminOrRoot;

  const [report, setReport] = useState<MaintenanceReport | null>(null);
  const [inventoryScope, setInventoryScope] = useState<'all' | 'mapped'>('all');
  const [loading, setLoading] = useState<boolean>(false);
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<
    'recalc_stock_status' | 'ensure_base_docs' | null
  >(null);
  const [error, setError] = useState<string>('');
  const [lastResult, setLastResult] = useState<MaintenanceActionOutput | null>(null);

  const fetchReport = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/system/maintenance', {
        headers: getAuthHeader(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Unable to load diagnostics');
        return;
      }
      setReport(data as MaintenanceReport);
    } catch {
      setError(
        locale === 'vi'
          ? 'Không thể tải báo cáo kiểm tra cơ sở dữ liệu.'
          : 'Unable to reach diagnostics service.'
      );
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader, isAdmin, locale]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    async function loadInitial() {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/system/maintenance', {
          headers: getAuthHeader(),
          cache: 'no-store',
        });
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data?.error || 'Unable to load diagnostics');
          return;
        }
        setReport(data as MaintenanceReport);
      } catch {
        if (!cancelled) {
          setError(
            locale === 'vi'
              ? 'Không thể tải báo cáo kiểm tra cơ sở dữ liệu.'
              : 'Unable to reach diagnostics service.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadInitial();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, getAuthHeader, locale]);

  const runAction = async (
    action: 'dry_run_check' | 'recalc_stock_status' | 'ensure_base_docs'
  ) => {
    if (!isAdmin || runningAction) return;
    setRunningAction(action);
    setError('');
    try {
      const res = await fetch('/api/system/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Maintenance action failed');
        return;
      }

      let summaryText = '';
      if (action === 'dry_run_check' && data.wouldUpdate) {
        const w = data.wouldUpdate;
        summaryText =
          locale === 'vi'
            ? `Mô phỏng: ${w.markOutOfStock} SP cần chuyển hết hàng, ${w.restoreActive} SP cần mở bán lại, thiếu cấu hình gốc: ${w.createPrimaryCompany || w.createPrimaryConfig || w.createDefaultLanguage ? 'Có' : 'Không'}.`
            : `Dry-run: ${w.markOutOfStock} to mark out_of_stock, ${w.restoreActive} to restore active, missing base docs: ${w.createPrimaryCompany || w.createPrimaryConfig || w.createDefaultLanguage ? 'Yes' : 'No'}.`;
      } else if (action === 'recalc_stock_status' && data.updated) {
        summaryText =
          locale === 'vi'
            ? `Đã đồng bộ ${data.updated.total} sản phẩm (${data.updated.markedOutOfStock} hết hàng, ${data.updated.restoredActive} đang bán).`
            : `Reconciled ${data.updated.total} products (${data.updated.markedOutOfStock} out_of_stock, ${data.updated.restoredActive} active).`;
      } else if (action === 'ensure_base_docs' && data.created) {
        summaryText =
          locale === 'vi'
            ? `Kiểm tra cấu hình gốc hoàn tất (bổ sung: công ty=${data.created.company ? 1 : 0}, cấu hình=${data.created.config ? 1 : 0}, ngôn ngữ=${data.created.languages}).`
            : `Base documents verified (created: company=${data.created.company ? 1 : 0}, config=${data.created.config ? 1 : 0}, languages=${data.created.languages}).`;
      }

      setLastResult({
        action,
        executedAt: data.executedAt || new Date().toISOString(),
        summary: summaryText,
      });
      showToast(t('maintToastDone'));
      await fetchReport();
    } catch {
      setError(locale === 'vi' ? 'Lỗi kết nối khi chạy bảo trì.' : 'Network error during maintenance.');
    } finally {
      setRunningAction(null);
    }
  };

  if (!isAdmin) {
    return (
      <BentoCard solid>
        <div className="flex flex-col items-start justify-between gap-4 py-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
              <Lock className="h-4 w-4" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {t('accountsLockedTitle')}
              </h3>
              <p className="max-w-xl text-xs text-slate-500 dark:text-slate-400">
                {t('maintLockedDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push('/login')}
            className="btn-glass-primary min-h-[40px] shrink-0 gap-2 px-4"
          >
            {t('accountsSignInBtn')}
          </button>
        </div>
      </BentoCard>
    );
  }

  const anomalies = report
    ? report.diagnostics.zeroStockActiveCount +
      report.diagnostics.restockedOutCount +
      report.diagnostics.negativeStockCount
    : 0;
  const baseDocsReady = report
    ? report.diagnostics.hasPrimaryCompany &&
      report.diagnostics.hasPrimaryConfig &&
      report.diagnostics.hasDefaultLanguage
    : false;

  return (
    <div className="space-y-4">
      {/* Top 4 KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <BentoCard solid>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('maintTotalCollections')}</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {report ? (report.totalDatabaseCollections ?? report.totalCollections) : '—'}
          </p>
        </BentoCard>
        <BentoCard solid>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('maintTotalDocs')}</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {report
              ? (report.totalDatabaseDocuments ?? report.totalDocuments).toLocaleString('vi-VN')
              : '—'}
          </p>
        </BentoCard>
        <BentoCard solid>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('maintStockAnomalies')}</p>
          <p
            className={cn(
              'mt-1 font-mono text-2xl font-semibold tabular-nums',
              anomalies > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            )}
          >
            {report ? anomalies : '—'}
          </p>
        </BentoCard>
        <BentoCard solid>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('maintCoreDocsOk')}</p>
          <p
            className={cn(
              'mt-1 text-base font-semibold',
              baseDocsReady
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            )}
          >
            {report ? (baseDocsReady ? 'OK' : locale === 'vi' ? 'Cần bổ sung' : 'Missing') : '—'}
          </p>
        </BentoCard>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-3 text-xs text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      <BentoGrid>
        {/* Left: Safe Operations */}
        <BentoCard
          span={5}
          spanSm={6}
          solid
          title={t('maintTitle')}
          subtitle={t('maintSubtitle')}
        >
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={Boolean(runningAction)}
              onClick={() => void runAction('dry_run_check')}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100 dark:hover:bg-white/[0.06]"
            >
              <span className="inline-flex items-center gap-2">
                <Play className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {t('maintActionDryRun')}
              </span>
              {runningAction === 'dry_run_check' && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
            </button>

            <button
              type="button"
              disabled={Boolean(runningAction)}
              onClick={() => setPendingConfirmAction('recalc_stock_status')}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100 dark:hover:bg-white/[0.06]"
            >
              <span className="inline-flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {t('maintActionRecalcStock')}
              </span>
              {runningAction === 'recalc_stock_status' && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
            </button>

            <button
              type="button"
              disabled={Boolean(runningAction)}
              onClick={() => setPendingConfirmAction('ensure_base_docs')}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100 dark:hover:bg-white/[0.06]"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t('maintActionEnsureBase')}
              </span>
              {runningAction === 'ensure_base_docs' && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
            </button>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => void fetchReport()}
                disabled={loading}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
                <span>{locale === 'vi' ? 'Làm mới' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                disabled={!report}
                onClick={() => {
                  if (!report) return;
                  downloadJson('tm-admin-maintenance-diagnostics.json', report);
                  showToast(t('toastJsonDownloaded'));
                }}
                className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs font-normal text-slate-700 hover:bg-slate-100 disabled:opacity-45 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
              >
                <FileJson className="h-3.5 w-3.5" />
                <span>{t('maintExportReport')}</span>
              </button>
            </div>
          </div>

          {lastResult && (
            <div className="mt-4 border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>{t('maintLastResultTitle')}</span>
              </div>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                {lastResult.summary}
              </p>
              <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
                {new Date(lastResult.executedAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}
              </p>
            </div>
          )}
        </BentoCard>

        {/* Right: Collection Record Counts */}
        <BentoCard
          span={7}
          spanSm={6}
          solid
          flush
          title={locale === 'vi' ? 'Thống kê bảng dữ liệu MongoDB' : 'MongoDB Collection Inventory'}
          subtitle={
            report
              ? `${locale === 'vi' ? 'Kiểm tra lúc' : 'Checked at'} ${new Date(report.checkedAt).toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US')}`
              : undefined
          }
          action={
            <div className="inline-flex items-center rounded-md border border-[var(--tm-hairline)] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setInventoryScope('all')}
                className={cn(
                  'h-7 rounded px-2.5 font-normal transition-colors',
                  inventoryScope === 'all'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                {locale === 'vi' ? 'Toàn bộ DB' : 'All DB'}
              </button>
              <button
                type="button"
                onClick={() => setInventoryScope('mapped')}
                className={cn(
                  'h-7 rounded px-2.5 font-normal transition-colors',
                  inventoryScope === 'mapped'
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                )}
              >
                TM-Admin
              </button>
            </div>
          }
        >
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900">
                <tr className="border-b border-slate-200/80 text-slate-500 dark:border-white/[0.07] dark:text-slate-400">
                  <th className="px-4 py-2.5 font-medium">{t('maintColName')}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t('maintColCount')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {loading && !report ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={idx} className="h-10">
                      <td colSpan={2} className="px-4 py-2.5">
                        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-200/80 dark:bg-white/10" />
                      </td>
                    </tr>
                  ))
                ) : inventoryScope === 'all' &&
                  Array.isArray(report?.allDatabaseCollections) &&
                  report.allDatabaseCollections.length > 0 ? (
                  report.allDatabaseCollections.map((col) => (
                    <tr
                      key={col.name}
                      className="h-10 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-2 font-mono text-xs text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center gap-2">
                          <Database className="h-3 w-3 text-slate-400" />
                          <span>{col.name}</span>
                          {!col.mapped && (
                            <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 font-sans text-[10px] text-amber-700 dark:text-amber-300">
                              legacy
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-white">
                        {col.count.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))
                ) : (
                  (report?.collections ?? []).map((col) => (
                    <tr
                      key={col.key}
                      className="h-10 transition-colors hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-2 font-mono text-xs text-slate-700 dark:text-slate-200">
                        <span className="inline-flex items-center gap-2">
                          <Database className="h-3 w-3 text-slate-400" />
                          {col.key}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-white">
                        {col.count.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </BentoCard>
      </BentoGrid>

      {/* API Integration & OpenAPI 3.1 Handover Card */}
      <BentoCard
        solid
        title={locale === 'vi' ? 'Kết nối TM-Site & Đặc tả OpenAPI 3.1' : 'TM-Site Integration & OpenAPI 3.1'}
        subtitle={
          locale === 'vi'
            ? 'Sao chép nhanh các đường dẫn API chuẩn v1 hoặc tải tệp OpenAPI JSON để kết nối TM-Site và hệ thống ERP.'
            : 'Copy versioned v1 endpoints or download the live OpenAPI 3.1 schema for TM-Site and ERP integrations.'
        }
        action={
          <button
            type="button"
            onClick={async () => {
              try {
                const res = await fetch('/api/v1/openapi');
                if (!res.ok) return;
                const spec = await res.json();
                downloadJson('tm-admin-openapi-v1.json', spec);
                showToast(t('toastJsonDownloaded'));
              } catch {
                // Ignore transient error
              }
            }}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 px-3 text-xs font-normal text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{locale === 'vi' ? 'Tải OpenAPI JSON' : 'Download OpenAPI'}</span>
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { path: '/api/v1/openapi', access: 'OpenAPI 3.1' },
            { path: '/api/ready', access: 'Readiness' },
            { path: '/api/v1/public/bootstrap', access: 'Public' },
            { path: '/api/v1/service/summary', access: 'Service Key / Admin' },
            { path: '/api/v1/service/catalog', access: 'Service Key / Admin' },
            { path: '/api/v1/service/orders', access: 'Service Key / Admin' },
          ].map((ep) => (
            <div
              key={ep.path}
              className="flex items-center justify-between gap-2 rounded-md border border-slate-200/80 px-3 py-2 dark:border-white/[0.08]"
            >
              <div className="min-w-0">
                <p className="truncate font-mono text-xs text-slate-800 dark:text-slate-100">
                  {ep.path}
                </p>
                <p className="text-[11px] text-slate-400">{ep.access}</p>
              </div>
              <button
                type="button"
                aria-label={`Copy ${ep.path}`}
                onClick={() => {
                  const full =
                    typeof window !== 'undefined' ? `${window.location.origin}${ep.path}` : ep.path;
                  void navigator.clipboard?.writeText(full);
                  showToast(
                    locale === 'vi' ? `Đã sao chép ${ep.path}` : `Copied ${ep.path}`
                  );
                }}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </BentoCard>

      <ConfirmModal
        open={Boolean(pendingConfirmAction)}
        onClose={() => setPendingConfirmAction(null)}
        onConfirm={() => {
          if (pendingConfirmAction) void runAction(pendingConfirmAction);
        }}
        variant={pendingConfirmAction === 'recalc_stock_status' ? 'warning' : 'info'}
        icon={pendingConfirmAction === 'recalc_stock_status' ? Wrench : ShieldCheck}
        title={
          pendingConfirmAction === 'recalc_stock_status'
            ? t('maintActionRecalcStock')
            : t('maintActionEnsureBase')
        }
        message={
          pendingConfirmAction === 'recalc_stock_status'
            ? locale === 'vi'
              ? 'Hệ thống sẽ tự động đồng bộ trạng thái hết hàng/đang bán của sản phẩm khớp với số lượng tồn kho hiện tại.'
              : 'Automatically reconcile product active/out_of_stock statuses to match current stock quantities.'
            : locale === 'vi'
              ? 'Hệ thống sẽ chỉ bổ sung bản ghi công ty, cấu hình hoặc ngôn ngữ mặc định nếu còn thiếu (không ghi đè dữ liệu hiện có).'
              : 'Insert missing baseline company, config, or language documents without overwriting existing data.'
        }
      />
    </div>
  );
}
