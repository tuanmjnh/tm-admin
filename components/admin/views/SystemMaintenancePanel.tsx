'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadJson } from '@/lib/csvExport';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { SystemJobsBackupCard } from './SystemJobsBackupCard';
import { SystemTrashCard } from './SystemTrashCard';

interface LegacyDomainAudit {
  domain: string;
  legacyCollection: string;
  targetCollection: string;
  legacyTotal: number;
  legacyActive: number;
  targetBefore: number;
  missingToInsert: number;
  existingToEnrich: number;
  inserted: number;
  enriched: number;
  skipped: number;
  notes: string[];
}

interface LegacyMigrationReport {
  mode: 'dry_run' | 'apply';
  executedAt: string;
  domains: LegacyDomainAudit[];
  usersAudit: {
    legacyUsersCount: number;
    tmAccountsCount: number;
    unmigratedCount: number;
    note: string;
  };
  inventoriesAudit: {
    legacyInventoriesCount: number;
    stockMovementsCount: number;
    warehousesCount: number;
    note: string;
  };
  totals: {
    missingToInsert: number;
    existingToEnrich: number;
    inserted: number;
    enriched: number;
  };
}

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
    redis?: {
      configured: boolean;
      connected: boolean;
      subscriberActive: boolean;
      instanceId: string;
    };
  };
}

interface MaintenanceActionOutput {
  action: string;
  executedAt: string;
  summary: string;
}

interface SnapshotCollectionReport {
  collection: string;
  incoming: number;
  willInsert: number;
  willUpdate: number;
  skipped: number;
  applied: number;
}

interface SnapshotRestoreResponse {
  ok: boolean;
  mode: 'dry_run' | 'merge_upsert';
  executedAt: string;
  checksumVerified: boolean;
  collections: SnapshotCollectionReport[];
  totals: {
    incoming: number;
    willInsert: number;
    willUpdate: number;
    skipped: number;
    applied: number;
  };
}

interface ParsedSnapshotPayload {
  version: '1.0';
  sha256?: string;
  collections: Record<string, Record<string, unknown>[]>;
}

interface SystemMaintenancePanelProps {
  showToast: (msg: string) => void;
}

export function SystemMaintenancePanel({ showToast }: SystemMaintenancePanelProps) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const { user: authUser, isAdminOrRoot, getAuthHeader } = useAuth();
  const isAdmin = isAdminOrRoot;
  const isRoot = authUser?.role === 'root';

  const [report, setReport] = useState<MaintenanceReport | null>(null);
  const [inventoryScope, setInventoryScope] = useState<'all' | 'mapped'>('all');
  const [loading, setLoading] = useState<boolean>(false);
  const [runningAction, setRunningAction] = useState<string | null>(null);
  const [pendingConfirmAction, setPendingConfirmAction] = useState<
    'recalc_stock_status' | 'ensure_base_docs' | 'reconcile_counters' | null
  >(null);
  const [error, setError] = useState<string>('');
  const [lastResult, setLastResult] = useState<MaintenanceActionOutput | null>(null);
  const [migReport, setMigReport] = useState<LegacyMigrationReport | null>(null);
  const [migLoading, setMigLoading] = useState<'dry_run' | 'apply' | null>(null);
  const [migConfirmOpen, setMigConfirmOpen] = useState(false);

  const snapFileInputRef = useRef<HTMLInputElement | null>(null);
  const [snapExporting, setSnapExporting] = useState(false);
  const [snapLoading, setSnapLoading] = useState<'dry_run' | 'apply' | null>(null);
  const [snapFileName, setSnapFileName] = useState('');
  const [snapPayload, setSnapPayload] = useState<ParsedSnapshotPayload | null>(null);
  const [snapPreview, setSnapPreview] = useState<SnapshotRestoreResponse | null>(null);
  const [snapConfirmOpen, setSnapConfirmOpen] = useState(false);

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
    action:
      | 'dry_run_check'
      | 'recalc_stock_status'
      | 'ensure_base_docs'
      | 'reconcile_counters',
    dryRun = false
  ) => {
    if (!isAdmin || runningAction) return;
    const actionKey = dryRun ? `${action}:dry` : action;
    setRunningAction(actionKey);
    setError('');
    try {
      const res = await fetch('/api/system/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ action, dryRun }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Maintenance action failed');
        return;
      }

      let summaryText = '';
      if (action === 'reconcile_counters' && data.reconciled) {
        const r = data.reconciled as Record<string, number>;
        summaryText = t('maintReconcileSummary')
          .replace(
            '{roles}',
            dryRun ? String(r.rolesDrifted ?? 0) : `${r.rolesUpdated ?? 0}/${r.rolesDrifted ?? 0}`
          )
          .replace(
            '{customers}',
            dryRun
              ? String(r.customersDrifted ?? 0)
              : `${r.customersUpdated ?? 0}/${r.customersDrifted ?? 0}`
          )
          .replace(
            '{suppliers}',
            dryRun
              ? String(r.suppliersDrifted ?? 0)
              : `${r.suppliersUpdated ?? 0}/${r.suppliersDrifted ?? 0}`
          )
          .replace(
            '{products}',
            dryRun
              ? String(r.productsDrifted ?? 0)
              : `${r.productsUpdated ?? 0}/${r.productsDrifted ?? 0}`
          )
          .replace('{ledger}', String(r.stockLedgerDrifted ?? 0))
          .replace(
            '{orders}',
            dryRun
              ? String(r.ordersDrifted ?? 0)
              : `${r.ordersUpdated ?? 0}/${r.ordersDrifted ?? 0}`
          );
      } else if (action === 'dry_run_check' && data.wouldUpdate) {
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

  const runMigration = async (mode: 'dry_run' | 'apply') => {
    if (!isAdmin || migLoading) return;
    setMigLoading(mode);
    setError('');
    try {
      const res = await fetch('/api/system/migrate', {
        method: mode === 'dry_run' ? 'GET' : 'POST',
        headers:
          mode === 'dry_run'
            ? getAuthHeader()
            : { 'Content-Type': 'application/json', ...getAuthHeader() },
        ...(mode === 'apply' ? { body: JSON.stringify({ mode: 'apply' }) } : {}),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Legacy migration audit failed');
        return;
      }
      if (data?.report) {
        setMigReport(data.report as LegacyMigrationReport);
      }
      showToast(mode === 'dry_run' ? t('migToastDryRunDone') : t('migToastApplyDone'));
      if (mode === 'apply') {
        await fetchReport();
      }
    } catch {
      setError(
        locale === 'vi'
          ? 'Lỗi kết nối khi chạy đối soát dữ liệu cũ.'
          : 'Network error running legacy migration audit.'
      );
    } finally {
      setMigLoading(null);
    }
  };

  const handleExportSnapshot = async () => {
    if (!isRoot || snapExporting) return;
    setSnapExporting(true);
    setError('');
    try {
      const res = await fetch('/api/system/snapshot', {
        headers: getAuthHeader(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || t('snapErrorFailed'));
        return;
      }
      const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      downloadJson(`tm-admin-snapshot-${dateTag}.json`, data);
      showToast(t('snapToastExported'));
    } catch {
      setError(t('snapErrorFailed'));
    } finally {
      setSnapExporting(false);
    }
  };

  const handleSnapshotFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !isRoot) return;
    if (file.size > 8 * 1024 * 1024) {
      setError(t('snapErrorInvalidFile'));
      return;
    }
    setError('');
    setSnapLoading('dry_run');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (
        !parsed ||
        parsed.version !== '1.0' ||
        !parsed.collections ||
        typeof parsed.collections !== 'object' ||
        Array.isArray(parsed.collections)
      ) {
        setError(t('snapErrorInvalidFile'));
        return;
      }

      const payload: ParsedSnapshotPayload = {
        version: '1.0',
        ...(typeof parsed.sha256 === 'string' ? { sha256: parsed.sha256 } : {}),
        collections: parsed.collections as Record<string, Record<string, unknown>[]>,
      };

      const res = await fetch('/api/system/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ mode: 'dry_run', snapshot: payload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || t('snapErrorInvalidFile'));
        return;
      }
      setSnapFileName(file.name);
      setSnapPayload(payload);
      setSnapPreview(data as SnapshotRestoreResponse);
      showToast(t('snapToastDryRunReady'));
    } catch {
      setError(t('snapErrorInvalidFile'));
    } finally {
      setSnapLoading(null);
    }
  };

  const handleApplySnapshot = async () => {
    if (!isRoot || !snapPayload || snapLoading) return;
    setSnapLoading('apply');
    setError('');
    try {
      const res = await fetch('/api/system/snapshot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ mode: 'merge_upsert', snapshot: snapPayload }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || t('snapErrorFailed'));
        return;
      }
      setSnapPreview(data as SnapshotRestoreResponse);
      showToast(t('snapToastRestored'));
      await fetchReport();
    } catch {
      setError(t('snapErrorFailed'));
    } finally {
      setSnapLoading(null);
    }
  };

  const handleClearSnapshot = () => {
    setSnapFileName('');
    setSnapPayload(null);
    setSnapPreview(null);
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
              onClick={() => void runAction('reconcile_counters', true)}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100 dark:hover:bg-white/[0.06]"
            >
              <span className="inline-flex items-center gap-2">
                <Play className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                {t('maintReconcileDryRun')}
              </span>
              {runningAction === 'reconcile_counters:dry' && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-400" />
              )}
            </button>

            <button
              type="button"
              disabled={Boolean(runningAction)}
              onClick={() => setPendingConfirmAction('reconcile_counters')}
              className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-left text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100 dark:hover:bg-white/[0.06]"
            >
              <span className="inline-flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                {t('maintActionReconcile')}
              </span>
              {runningAction === 'reconcile_counters' && (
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

            <div className="mt-4 border-t border-slate-200/80 pt-3 dark:border-white/[0.07]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('maintRedisLabel')}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                    report?.diagnostics?.redis?.connected
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : report?.diagnostics?.redis?.configured
                        ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300'
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      report?.diagnostics?.redis?.connected
                        ? 'bg-emerald-500'
                        : report?.diagnostics?.redis?.configured
                          ? 'bg-amber-500'
                          : 'bg-slate-400'
                    )}
                  />
                  {report?.diagnostics?.redis?.connected
                    ? t('maintRedisConnected')
                    : report?.diagnostics?.redis?.configured
                      ? t('maintRedisConfigured')
                      : t('maintRedisFallback')}
                </span>
                {report?.diagnostics?.redis?.subscriberActive && (
                  <span className="rounded-full bg-indigo-500/12 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                    {t('maintRedisSubscriber')}
                  </span>
                )}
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

      {/* Async CSV Exports & Scheduled Backups */}
      <SystemJobsBackupCard showToast={showToast} />

      {/* R-08 Soft-Delete Trash & Restore */}
      <SystemTrashCard showToast={showToast} />

      {/* Legacy Sen-Tuan Audit & Non-Destructive Sync Card */}
      <BentoCard
        solid
        title={t('migSectionTitle')}
        subtitle={t('migSectionSubtitle')}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={Boolean(migLoading)}
              onClick={() => void runMigration('dry_run')}
            >
              <Play className={cn('h-3.5 w-3.5', migLoading === 'dry_run' && 'animate-spin')} />
              <span>{t('migRunDryRun')}</span>
            </Button>
            {isRoot && (
              <Button
                size="sm"
                disabled={Boolean(migLoading)}
                onClick={() => setMigConfirmOpen(true)}
              >
                <Wrench className={cn('h-3.5 w-3.5', migLoading === 'apply' && 'animate-spin')} />
                <span>{t('migRunApply')}</span>
              </Button>
            )}
          </div>
        }
      >
        {!isRoot && (
          <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
            {t('migRootOnlyHint')}
          </p>
        )}

        {migReport ? (
          <div className="space-y-3">
            <div className="overflow-x-auto rounded-md border border-[var(--tm-hairline)]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="bg-slate-50/80 dark:bg-white/[0.02]">
                  <tr className="border-b border-[var(--tm-hairline)] text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-2 font-medium">Domain</th>
                    <th className="px-3 py-2 text-right font-medium">Legacy</th>
                    <th className="px-3 py-2 text-right font-medium">TM-Admin</th>
                    <th className="px-3 py-2 text-right font-medium">
                      {locale === 'vi' ? 'Thiếu' : 'Missing'}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {locale === 'vi' ? 'Cần bổ sung' : 'Enrich'}
                    </th>
                    <th className="px-3 py-2 text-right font-medium">
                      {locale === 'vi' ? 'Đã ghi' : 'Applied'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--tm-hairline)]">
                  {migReport.domains.map((d) => (
                    <tr key={d.domain} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-3 py-2">
                        <p className="font-mono text-xs text-slate-800 dark:text-slate-100">
                          {d.legacyCollection} → {d.targetCollection}
                        </p>
                        {d.notes.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {d.notes[0]}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {d.legacyActive}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {d.targetBefore}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {d.missingToInsert}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        {d.existingToEnrich}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        {d.inserted + d.enriched}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-md border border-[var(--tm-hairline)] px-3 py-2 text-xs">
                <p className="font-medium text-slate-800 dark:text-slate-100">
                  users ({migReport.usersAudit.legacyUsersCount}) vs accounts (
                  {migReport.usersAudit.tmAccountsCount})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {migReport.usersAudit.note}
                </p>
              </div>
              <div className="rounded-md border border-[var(--tm-hairline)] px-3 py-2 text-xs">
                <p className="font-medium text-slate-800 dark:text-slate-100">
                  crm_inventories ({migReport.inventoriesAudit.legacyInventoriesCount}) ·{' '}
                  stock_movements ({migReport.inventoriesAudit.stockMovementsCount})
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {migReport.inventoriesAudit.note}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {locale === 'vi'
              ? 'Bấm "Quét đối soát (Dry-Run)" để xem chính xác số bản ghi thiếu và ảnh/SEO cần bổ sung từ cơ sở dữ liệu cũ.'
              : 'Click "Run Audit (Dry-Run)" to inspect exact missing records and media/SEO backfill candidates from legacy collections.'}
          </p>
        )}
      </BentoCard>

      {/* Root-only Workspace Backup & Restore Snapshot */}
      {isRoot && (
        <BentoCard
          solid
          title={t('snapSectionTitle')}
          subtitle={t('snapSectionSubtitle')}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={snapFileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleSnapshotFileChange(e)}
                className="hidden"
              />
              <Button
                size="sm"
                variant="outline"
                disabled={snapExporting || Boolean(snapLoading)}
                onClick={() => void handleExportSnapshot()}
              >
                <Download className={cn('h-3.5 w-3.5', snapExporting && 'animate-pulse')} />
                <span>{snapExporting ? t('snapExporting') : t('snapExportBtn')}</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={snapExporting || Boolean(snapLoading)}
                onClick={() => snapFileInputRef.current?.click()}
              >
                <Upload className={cn('h-3.5 w-3.5', snapLoading === 'dry_run' && 'animate-pulse')} />
                <span>{t('snapUploadBtn')}</span>
              </Button>
            </div>
          }
        >
          {snapPreview ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-100">
                    {t('snapDryRunTitle')}
                  </span>
                  {snapFileName && (
                    <span className="rounded border border-[var(--tm-hairline)] px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {snapFileName}
                    </span>
                  )}
                  {snapPreview.checksumVerified && (
                    <span className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                      <ShieldCheck className="h-3 w-3" />
                      SHA-256 OK
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={Boolean(snapLoading)}
                    onClick={handleClearSnapshot}
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{t('snapClearBtn')}</span>
                  </Button>
                  {snapPayload && snapPreview.mode === 'dry_run' && (
                    <Button
                      size="sm"
                      disabled={Boolean(snapLoading) || snapPreview.totals.willInsert + snapPreview.totals.willUpdate === 0}
                      onClick={() => setSnapConfirmOpen(true)}
                    >
                      <CheckCircle2 className={cn('h-3.5 w-3.5', snapLoading === 'apply' && 'animate-spin')} />
                      <span>{snapLoading === 'apply' ? t('snapApplying') : t('snapApplyBtn')}</span>
                    </Button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-md border border-[var(--tm-hairline)]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-50/80 dark:bg-white/[0.02]">
                    <tr className="border-b border-[var(--tm-hairline)] text-slate-500 dark:text-slate-400">
                      <th className="px-3 py-2 font-medium">{t('snapColCollection')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('snapColIncoming')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('snapColWillInsert')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('snapColWillUpdate')}</th>
                      <th className="px-3 py-2 text-right font-medium">{t('snapColSkipped')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--tm-hairline)]">
                    {snapPreview.collections.map((row) => (
                      <tr key={row.collection} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                        <td className="px-3 py-2 font-mono text-xs text-slate-800 dark:text-slate-100">
                          {row.collection}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {row.incoming.toLocaleString('vi-VN')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                          +{row.willInsert.toLocaleString('vi-VN')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                          {row.willUpdate.toLocaleString('vi-VN')}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {row.skipped.toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50/80 font-medium dark:bg-white/[0.03]">
                      <td className="px-3 py-2 text-slate-700 dark:text-slate-200">Total</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {snapPreview.totals.incoming.toLocaleString('vi-VN')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        +{snapPreview.totals.willInsert.toLocaleString('vi-VN')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        {snapPreview.totals.willUpdate.toLocaleString('vi-VN')}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                        {snapPreview.totals.skipped.toLocaleString('vi-VN')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {locale === 'vi'
                ? 'Tải về tệp JSON sao lưu có mã kiểm tra SHA-256 (tự động loại trừ tài khoản, phiên đăng nhập và khóa API), hoặc nạp tệp snapshot để xem trước Dry-Run trước khi áp dụng.'
                : 'Download a SHA-256 verified JSON backup (automatically excluding accounts, sessions, and API keys), or upload a snapshot file to inspect a Dry-Run preview before restoring.'}
            </p>
          )}
        </BentoCard>
      )}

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
            { path: '/api/v1/public/redirects', access: 'Public SEO' },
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
        variant={
          pendingConfirmAction === 'recalc_stock_status' ||
          pendingConfirmAction === 'reconcile_counters'
            ? 'warning'
            : 'info'
        }
        icon={pendingConfirmAction === 'ensure_base_docs' ? ShieldCheck : Wrench}
        title={
          pendingConfirmAction === 'recalc_stock_status'
            ? t('maintActionRecalcStock')
            : pendingConfirmAction === 'reconcile_counters'
              ? t('maintReconcileConfirmTitle')
              : t('maintActionEnsureBase')
        }
        message={
          pendingConfirmAction === 'recalc_stock_status'
            ? locale === 'vi'
              ? 'Hệ thống sẽ tự động đồng bộ trạng thái hết hàng/đang bán của sản phẩm khớp với số lượng tồn kho hiện tại.'
              : 'Automatically reconcile product active/out_of_stock statuses to match current stock quantities.'
            : pendingConfirmAction === 'reconcile_counters'
              ? t('maintReconcileConfirmDesc')
              : locale === 'vi'
                ? 'Hệ thống sẽ chỉ bổ sung bản ghi công ty, cấu hình hoặc ngôn ngữ mặc định nếu còn thiếu (không ghi đè dữ liệu hiện có).'
                : 'Insert missing baseline company, config, or language documents without overwriting existing data.'
        }
      />

      <ConfirmModal
        open={migConfirmOpen}
        onClose={() => setMigConfirmOpen(false)}
        onConfirm={() => {
          setMigConfirmOpen(false);
          void runMigration('apply');
        }}
        variant="warning"
        icon={Wrench}
        title={t('migApplyConfirmTitle')}
        message={t('migApplyConfirmDesc')}
      />

      <ConfirmModal
        open={snapConfirmOpen}
        onClose={() => setSnapConfirmOpen(false)}
        onConfirm={() => {
          setSnapConfirmOpen(false);
          void handleApplySnapshot();
        }}
        variant="warning"
        icon={Upload}
        title={t('snapConfirmTitle')}
        message={t('snapConfirmDesc')}
      />
    </div>
  );
}
