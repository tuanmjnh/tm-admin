'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import {
  subscribeJobProgressEvents,
  type RealtimeJobProgressPayload,
} from '../useAdminRealtimeEvents';

type BackgroundJobType =
  | 'export_orders'
  | 'export_finance'
  | 'export_inventory'
  | 'export_stock_movements'
  | 'snapshot_backup';

interface BackgroundJobItem {
  id: string;
  jobCode: string;
  type: BackgroundJobType;
  status: 'queued' | 'running' | 'completed' | 'failed';
  progress: number;
  processedRows: number;
  totalRows: number;
  fileName: string;
  mimeType: string;
  byteSize: number;
  sha256: string;
  summary: string;
  error: string;
  trigger: 'manual' | 'scheduled';
  createdByName: string;
  downloadUrl: string | null;
  createdAt: string | null;
}

interface SystemJobsBackupCardProps {
  showToast: (msg: string) => void;
}

export function SystemJobsBackupCard({ showToast }: SystemJobsBackupCardProps) {
  const { locale, t } = useI18n();
  const { user, can, isRoot, getAuthHeader } = useAuth();

  const [jobs, setJobs] = useState<BackgroundJobItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [creatingType, setCreatingType] = useState<BackgroundJobType | 'scheduled' | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BackgroundJobItem | null>(null);
  const [error, setError] = useState('');

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/system/jobs?limit=15', {
        headers: getAuthHeader(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Unable to load background jobs');
        return;
      }
      setJobs(Array.isArray(data?.items) ? (data.items as BackgroundJobItem[]) : []);
    } catch {
      setError('Unable to load background jobs');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  // Listen to live SSE `job.progress` updates
  useEffect(() => {
    return subscribeJobProgressEvents((ev: RealtimeJobProgressPayload) => {
      setJobs((prev) => {
        const idx = prev.findIndex((j) => j.id === ev.id);
        if (idx < 0) {
          void loadJobs();
          return prev;
        }
        const next = [...prev];
        const current = next[idx];
        next[idx] = {
          ...current,
          status: ev.status,
          progress: ev.progress,
          processedRows: ev.processedRows,
          totalRows: ev.totalRows,
          fileName: ev.fileName || current.fileName,
          byteSize: ev.byteSize || current.byteSize,
          error: ev.error || current.error,
          downloadUrl:
            ev.status === 'completed'
              ? `/api/system/jobs/${encodeURIComponent(ev.id)}/download`
              : current.downloadUrl,
        };
        return next;
      });
    });
  }, [loadJobs]);

  // Light fallback poll only when any job is actively queued or running
  const hasActiveJob = jobs.some((j) => j.status === 'queued' || j.status === 'running');
  useEffect(() => {
    if (!hasActiveJob) return;
    const timer = window.setInterval(() => {
      void loadJobs();
    }, 2500);
    return () => window.clearInterval(timer);
  }, [hasActiveJob, loadJobs]);

  const startJob = async (type: BackgroundJobType) => {
    if (creatingType) return;
    setCreatingType(type);
    setError('');
    try {
      const res = await fetch('/api/system/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ type, filters: {} }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Unable to start background job');
        return;
      }
      if (data?.job) {
        const created = data.job as BackgroundJobItem;
        setJobs((prev) => [created, ...prev.filter((j) => j.id !== created.id)].slice(0, 15));
        showToast(t('jobsToastEnqueued').replace('{code}', created.jobCode));
      }
    } catch {
      setError('Unable to start background job');
    } finally {
      setCreatingType(null);
    }
  };

  const runScheduledBackup = async () => {
    if (!isRoot || creatingType) return;
    setCreatingType('scheduled');
    setError('');
    try {
      const res = await fetch('/api/system/backups/scheduled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ minIntervalHours: 12, retentionDays: 14, sync: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Unable to run scheduled backup');
        return;
      }
      if (data?.skipped) {
        showToast(t('jobsToastScheduledSkipped'));
      } else if (data?.job) {
        showToast(
          t('jobsToastScheduledStarted').replace('{code}', String(data.job.jobCode ?? ''))
        );
      }
      await loadJobs();
    } catch {
      setError('Unable to run scheduled backup');
    } finally {
      setCreatingType(null);
    }
  };

  const handleDownload = async (job: BackgroundJobItem) => {
    if (!job.downloadUrl || downloadingId) return;
    setDownloadingId(job.id);
    setError('');
    try {
      const res = await fetch(job.downloadUrl, {
        headers: getAuthHeader(),
        cache: 'no-store',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setError(errData?.error || 'Download failed');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = job.fileName || `${job.jobCode.toLowerCase()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(t('jobsToastDownloaded').replace('{file}', job.fileName || job.jobCode));
    } catch {
      setError('Download failed');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteJob = async (job: BackgroundJobItem) => {
    if (!isRoot) return;
    try {
      const res = await fetch(`/api/system/jobs/${encodeURIComponent(job.id)}`, {
        method: 'DELETE',
        headers: getAuthHeader(),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        setError(errData?.error || 'Unable to delete job');
        return;
      }
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      showToast(t('jobsToastDeleted').replace('{code}', job.jobCode));
    } catch {
      setError('Unable to delete job');
    }
  };

  const jobTypeLabel = (type: BackgroundJobType): string => {
    if (type === 'export_orders') return t('jobsExportOrders');
    if (type === 'export_finance') return t('jobsExportFinance');
    if (type === 'export_inventory') return t('jobsExportInventory');
    if (type === 'export_stock_movements') return t('jobsExportMovements');
    return t('jobsSnapshotBackup');
  };

  const canOrders = isRoot || user?.role === 'admin' || can('orders', 'view');
  const canFinance = isRoot || user?.role === 'admin' || can('finance', 'view');
  const canInventory =
    isRoot || user?.role === 'admin' || can('inventory', 'view') || can('products', 'view');

  return (
    <BentoCard
      solid
      title={t('jobsTitle')}
      subtitle={t('jobsSubtitle')}
      action={
        <button
          type="button"
          onClick={() => void loadJobs()}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-3 text-xs text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          <span>{t('jobsRefresh')}</span>
        </button>
      }
    >
      {error && (
        <div className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Quick Export & Backup Triggers */}
      <div className="mb-4 flex flex-wrap gap-2">
        {canOrders && (
          <button
            type="button"
            disabled={Boolean(creatingType)}
            onClick={() => void startJob('export_orders')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.08]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>{t('jobsExportOrders')}</span>
          </button>
        )}
        {canFinance && (
          <button
            type="button"
            disabled={Boolean(creatingType)}
            onClick={() => void startJob('export_finance')}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.08]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{t('jobsExportFinance')}</span>
          </button>
        )}
        {canInventory && (
          <>
            <button
              type="button"
              disabled={Boolean(creatingType)}
              onClick={() => void startJob('export_inventory')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
              <span>{t('jobsExportInventory')}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(creatingType)}
              onClick={() => void startJob('export_stock_movements')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
              <span>{t('jobsExportMovements')}</span>
            </button>
          </>
        )}
        {isRoot && (
          <>
            <button
              type="button"
              disabled={Boolean(creatingType)}
              onClick={() => void startJob('snapshot_backup')}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-amber-300/70 bg-amber-50/70 px-3 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200 dark:hover:bg-amber-500/20"
            >
              <DatabaseBackup className="h-3.5 w-3.5" />
              <span>{t('jobsSnapshotBackup')}</span>
            </button>
            <button
              type="button"
              disabled={Boolean(creatingType)}
              onClick={() => void runScheduledBackup()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-slate-900 px-3 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>{t('jobsRunScheduledBackup')}</span>
            </button>
          </>
        )}
      </div>

      {/* Jobs List with Progress */}
      {jobs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          {t('jobsEmpty')}
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => {
            const isActive = job.status === 'queued' || job.status === 'running';
            return (
              <div
                key={job.id}
                className="flex flex-col gap-2 rounded-lg border border-slate-200/80 p-3 dark:border-white/[0.08] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-medium text-slate-900 dark:text-white">
                      {job.jobCode}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-700 dark:bg-white/[0.08] dark:text-slate-300">
                      {jobTypeLabel(job.type)}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-white/[0.05] dark:text-slate-400">
                      {job.trigger === 'scheduled' ? t('jobsTriggerScheduled') : t('jobsTriggerManual')}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
                        job.status === 'completed'
                          ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                          : job.status === 'failed'
                            ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                            : 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                      )}
                    >
                      {job.status === 'completed' && <CheckCircle2 className="h-3 w-3" />}
                      {job.status === 'failed' && <XCircle className="h-3 w-3" />}
                      {isActive && <RefreshCw className="h-3 w-3 animate-spin" />}
                      <span>
                        {job.status === 'completed'
                          ? t('jobsStatusCompleted')
                          : job.status === 'failed'
                            ? t('jobsStatusFailed')
                            : job.status === 'running'
                              ? t('jobsStatusRunning')
                              : t('jobsStatusQueued')}
                      </span>
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.08]">
                      <div
                        className={cn(
                          'h-full transition-all duration-300',
                          job.status === 'failed'
                            ? 'bg-rose-500'
                            : job.status === 'completed'
                              ? 'bg-emerald-500'
                              : 'bg-indigo-500'
                        )}
                        style={{ width: `${job.progress}%` }}
                      />
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {job.progress}%
                    </span>
                  </div>

                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {job.error
                      ? job.error
                      : [
                          job.summary,
                          job.byteSize > 0 ? `${(job.byteSize / 1024).toFixed(1)} KB` : '',
                          job.sha256 ? `sha256:${job.sha256.slice(0, 10)}` : '',
                          job.createdAt
                            ? new Date(job.createdAt).toLocaleString(
                                locale === 'vi' ? 'vi-VN' : 'en-US'
                              )
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {job.status === 'completed' && job.downloadUrl && (
                    <button
                      type="button"
                      disabled={downloadingId === job.id}
                      onClick={() => void handleDownload(job)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{t('jobsDownloadFile')}</span>
                    </button>
                  )}
                  {isRoot && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(job)}
                      aria-label={t('jobsDeleteTitle')}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void handleDeleteJob(pendingDelete);
          setPendingDelete(null);
        }}
        variant="danger"
        icon={Trash2}
        title={t('jobsDeleteTitle')}
        message={t('jobsDeleteDesc').replace('{code}', pendingDelete?.jobCode ?? '')}
      />
    </BentoCard>
  );
}
