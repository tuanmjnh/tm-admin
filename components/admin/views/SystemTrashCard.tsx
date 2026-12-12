'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/components/tm-ui/AuthProvider';
import { BentoCard } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';

type TrashEntity =
  | 'product'
  | 'customer'
  | 'purchase_order'
  | 'quotation'
  | 'post'
  | 'page'
  | 'category'
  | 'customer_segment'
  | 'redirect'
  | 'role';

interface TrashItem {
  id: string;
  entity: TrashEntity;
  code: string;
  title: string;
  deletedAt: string | null;
  deletedBy: string;
}

interface SystemTrashCardProps {
  showToast: (msg: string) => void;
}

const ENTITY_LIST: TrashEntity[] = [
  'product',
  'customer',
  'purchase_order',
  'quotation',
  'post',
  'page',
  'category',
  'customer_segment',
  'redirect',
  'role',
];

export function SystemTrashCard({ showToast }: SystemTrashCardProps) {
  const { locale, t } = useI18n();
  const { isRoot, getAuthHeader } = useAuth();

  const [items, setItems] = useState<TrashItem[]>([]);
  const [countsByEntity, setCountsByEntity] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [selectedEntity, setSelectedEntity] = useState<'all' | TrashEntity>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [actingKey, setActingKey] = useState<string | null>(null);
  const [pendingPurge, setPendingPurge] = useState<TrashItem | null>(null);
  const [pendingRestore, setPendingRestore] = useState<TrashItem | null>(null);
  const [error, setError] = useState('');

  const loadTrash = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ entity: selectedEntity, limit: '100' });
      const res = await fetch(`/api/system/trash?${qs.toString()}`, {
        headers: getAuthHeader(),
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Unable to load trash');
        return;
      }
      setItems(Array.isArray(data?.items) ? (data.items as TrashItem[]) : []);
      setCountsByEntity(
        data?.countsByEntity && typeof data.countsByEntity === 'object'
          ? (data.countsByEntity as Record<string, number>)
          : {}
      );
      setTotal(Number(data?.total) || 0);
    } catch {
      setError('Unable to load trash');
    } finally {
      setLoading(false);
    }
  }, [getAuthHeader, selectedEntity]);

  useEffect(() => {
    void loadTrash();
  }, [loadTrash]);

  const entityLabel = (entity: TrashEntity): string => {
    switch (entity) {
      case 'product':
        return t('trashEntityProduct');
      case 'customer':
        return t('trashEntityCustomer');
      case 'purchase_order':
        return t('trashEntityPo');
      case 'quotation':
        return t('trashEntityQuotation');
      case 'post':
        return t('trashEntityPost');
      case 'page':
        return t('trashEntityPage');
      case 'category':
        return t('trashEntityCategory');
      case 'customer_segment':
        return t('trashEntitySegment');
      case 'redirect':
        return t('trashEntityRedirect');
      case 'role':
        return t('trashEntityRole');
    }
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.deletedBy.toLowerCase().includes(q)
    );
  }, [items, query]);

  const runTrashAction = async (action: 'restore' | 'purge', item: TrashItem) => {
    const key = `${action}:${item.entity}:${item.id}`;
    if (actingKey) return;
    setActingKey(key);
    setError('');
    try {
      const res = await fetch('/api/system/trash', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeader() },
        body: JSON.stringify({ action, entity: item.entity, id: item.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Trash operation failed');
        return;
      }
      showToast(
        (action === 'restore' ? t('trashToastRestored') : t('trashToastPurged')).replace(
          '{name}',
          item.title || item.code
        )
      );
      await loadTrash();
    } catch {
      setError('Trash operation failed');
    } finally {
      setActingKey(null);
    }
  };

  return (
    <BentoCard
      solid
      title={t('trashTitle')}
      subtitle={t('trashSubtitle')}
      action={
        <button
          type="button"
          onClick={() => void loadTrash()}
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

      {/* Search + Entity Filter Chips */}
      <div className="mb-3 space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('trashSearchPlaceholder')}
            className="h-9 w-full rounded-md border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedEntity('all')}
            className={cn(
              'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors',
              selectedEntity === 'all'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.05]'
            )}
          >
            <span>{t('trashFilterAll')}</span>
            <span className="font-mono opacity-80">({total})</span>
          </button>
          {ENTITY_LIST.map((ent) => {
            const count = countsByEntity[ent] ?? 0;
            if (count === 0 && selectedEntity !== ent) return null;
            return (
              <button
                key={ent}
                type="button"
                onClick={() => setSelectedEntity(ent)}
                className={cn(
                  'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-medium transition-colors',
                  selectedEntity === ent
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                )}
              >
                <span>{entityLabel(ent)}</span>
                <span className="font-mono opacity-80">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          {t('trashEmpty')}
        </div>
      ) : (
        <div className="divide-y divide-slate-200/70 rounded-lg border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/[0.08]">
          {filteredItems.map((item) => {
            const busy = Boolean(actingKey);
            return (
              <div
                key={`${item.entity}:${item.id}`}
                className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-white/[0.08] dark:text-slate-300">
                      {entityLabel(item.entity)}
                    </span>
                    {item.code && (
                      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {item.code}
                      </span>
                    )}
                    <span className="truncate text-xs font-medium text-slate-900 dark:text-white">
                      {item.title || item.code || item.id}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.deletedBy || '—'} ·{' '}
                    {item.deletedAt
                      ? new Date(item.deletedAt).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')
                      : '—'}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPendingRestore(item)}
                    className="inline-flex h-8 items-center gap-1 rounded-md border border-emerald-300/70 bg-emerald-50/70 px-2.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t('trashRestore')}</span>
                  </button>
                  {isRoot && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPendingPurge(item)}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-rose-300/70 bg-rose-50/70 px-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t('trashPurge')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        onConfirm={() => {
          if (pendingRestore) void runTrashAction('restore', pendingRestore);
          setPendingRestore(null);
        }}
        variant="success"
        icon={RotateCcw}
        title={t('trashRestoreConfirmTitle')}
        message={t('trashRestoreConfirmDesc').replace(
          '{name}',
          pendingRestore?.title || pendingRestore?.code || ''
        )}
        confirmLabel={t('trashRestore')}
      />

      <ConfirmModal
        open={Boolean(pendingPurge)}
        onClose={() => setPendingPurge(null)}
        onConfirm={() => {
          if (pendingPurge) void runTrashAction('purge', pendingPurge);
          setPendingPurge(null);
        }}
        variant="danger"
        icon={Trash2}
        title={t('trashPurgeConfirmTitle')}
        message={t('trashPurgeConfirmDesc').replace(
          '{name}',
          pendingPurge?.title || pendingPurge?.code || ''
        )}
      />
    </BentoCard>
  );
}
