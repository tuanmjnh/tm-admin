'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Download,
  Edit3,
  FileJson,
  Filter,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { DropdownMenu } from '@/components/tm-ui/DropdownMenu';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ConfirmModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { formatVnd, type FinanceTxItem } from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface FinanceViewProps {
  transactions: FinanceTxItem[];
  setTransactions: React.Dispatch<React.SetStateAction<FinanceTxItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function FinanceView({
  transactions,
  setTransactions,
  dbConnected,
  showToast,
}: FinanceViewProps) {
  const { locale, t } = useI18n();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  // Form Slideover
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceTxItem | null>(null);
  const [draftType, setDraftType] = useState<FinanceTxItem['type']>('income');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftAmount, setDraftAmount] = useState<number>(0);
  const [draftMethod, setDraftMethod] = useState<FinanceTxItem['paymentMethod']>('bank_transfer');
  const [draftCounterparty, setDraftCounterparty] = useState('');
  const [draftReference, setDraftReference] = useState('');
  const [draftStatus, setDraftStatus] = useState<FinanceTxItem['status']>('completed');
  const [draftNote, setDraftNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FinanceTxItem | null>(null);

  const methodLabel: Record<FinanceTxItem['paymentMethod'], string> = {
    cash: t('payMethodCash'),
    bank_transfer: t('payMethodBank'),
    card: t('payMethodCard'),
  };

  const openCreate = (type: FinanceTxItem['type']) => {
    setEditing(null);
    setDraftType(type);
    setDraftCategory(
      type === 'income'
        ? locale === 'vi'
          ? 'Thu bán hàng'
          : 'Sales revenue'
        : locale === 'vi'
          ? 'Chi phí vận hành'
          : 'Operating expense'
    );
    setDraftAmount(0);
    setDraftMethod('bank_transfer');
    setDraftCounterparty('');
    setDraftReference('');
    setDraftStatus('completed');
    setDraftNote('');
    setFormOpen(true);
  };

  const openEdit = (tx: FinanceTxItem) => {
    setEditing(tx);
    setDraftType(tx.type);
    setDraftCategory(tx.category);
    setDraftAmount(tx.amount);
    setDraftMethod(tx.paymentMethod);
    setDraftCounterparty(tx.counterparty);
    setDraftReference(tx.referenceCode);
    setDraftStatus(tx.status);
    setDraftNote(tx.note);
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!draftCategory.trim() || draftAmount <= 0) return;
    const payload = {
      type: draftType,
      category: draftCategory.trim(),
      amount: Math.max(1, Math.round(draftAmount)),
      paymentMethod: draftMethod,
      counterparty: draftCounterparty.trim(),
      referenceCode: draftReference.trim().toUpperCase(),
      status: draftStatus,
      note: draftNote.trim(),
    };

    if (editing) {
      if (dbConnected) {
        try {
          const res = await apiFetch(`/api/finance/${encodeURIComponent(editing.id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setTransactions((prev) => prev.map((x) => (x.id === editing.id ? data.item : x)));
              showToast(t('toastSavedTx'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      setTransactions((prev) =>
        prev.map((x) => (x.id === editing.id ? { ...x, ...payload } : x))
      );
    } else {
      if (dbConnected) {
        try {
          const res = await apiFetch('/api/finance', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data?.item) {
              setTransactions((prev) => [data.item, ...prev]);
              showToast(t('toastSavedTx'));
              setFormOpen(false);
              return;
            }
          }
        } catch {
          // Fall back locally
        }
      }
      const prefix = payload.type === 'income' ? 'PT' : 'PC';
      const created: FinanceTxItem = {
        id: `tx-${Date.now()}`,
        txCode: `${prefix}-2611-${String(Math.floor(1000 + Math.random() * 9000))}`,
        ...payload,
        txDate: '25/11/2026',
      };
      setTransactions((prev) => [created, ...prev]);
    }

    showToast(t('toastSavedTx'));
    setFormOpen(false);
  };

  const markCompleted = async (tx: FinanceTxItem) => {
    setTransactions((prev) =>
      prev.map((x) => (x.id === tx.id ? { ...x, status: 'completed' } : x))
    );
    if (dbConnected) {
      void apiFetch(`/api/finance/${encodeURIComponent(tx.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'completed' }),
      });
    }
    showToast(t('toastSavedTx'));
  };

  const summary = useMemo(() => {
    let income = 0;
    let expense = 0;
    let pendingCount = 0;
    for (const tx of transactions) {
      if (tx.status === 'pending') pendingCount++;
      if (tx.type === 'income') income += tx.amount;
      else expense += tx.amount;
    }
    return { income, expense, net: income - expense, pendingCount };
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (!q) return true;
      return (
        tx.txCode.toLowerCase().includes(q) ||
        tx.category.toLowerCase().includes(q) ||
        tx.counterparty.toLowerCase().includes(q) ||
        tx.referenceCode.toLowerCase().includes(q)
      );
    });
  }, [transactions, search, typeFilter]);

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'create-income',
        label: t('actionCreateIncome'),
        icon: ArrowDownLeft,
        primary: true,
        onSelect: () => openCreate('income'),
      },
      {
        id: 'create-expense',
        label: t('actionCreateExpense'),
        icon: ArrowUpRight,
        primary: true,
        tone: 'neutral',
        onSelect: () => openCreate('expense'),
      },
      {
        id: 'export-finance-csv',
        label: t('actionExportCsv'),
        icon: Download,
        onSelect: () => {
          downloadCsv(
            'tm-admin-finance.csv',
            [
              t('colTxCode'),
              t('colTxType'),
              t('colCategory'),
              t('colAmount'),
              t('colPaymentMethod'),
              t('colStatus'),
              t('colUpdated'),
            ],
            filtered.map((tx) => [
              tx.txCode,
              tx.type === 'income' ? t('txTypeIncome') : t('txTypeExpense'),
              tx.category,
              tx.amount,
              methodLabel[tx.paymentMethod],
              tx.status,
              tx.txDate,
            ])
          );
          showToast(t('toastCsvDownloaded'));
        },
      },
      {
        id: 'export-finance-json',
        label: t('actionExportJson'),
        icon: FileJson,
        onSelect: () => {
          downloadJson('tm-admin-finance.json', {
            exportedAt: new Date().toISOString(),
            total: filtered.length,
            items: filtered,
          });
          showToast(t('toastJsonDownloaded'));
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, filtered]
  );

  const filterActions: PageAction[] = useMemo(
    () => [
      { id: 'all', label: t('filterAll'), onSelect: () => setTypeFilter('all') },
      { id: 'income', label: t('txTypeIncome'), onSelect: () => setTypeFilter('income') },
      { id: 'expense', label: t('txTypeExpense'), onSelect: () => setTypeFilter('expense') },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const columns: GridColumn<FinanceTxItem>[] = [
    {
      key: 'txCode',
      label: t('colTxCode'),
      widthClass: 'w-36',
      render: (item) => (
        <div>
          <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
            {item.txCode}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {item.txDate}
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      label: t('colTxCategory'),
      render: (item) => (
        <div className="min-w-0">
          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
            {item.category}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{item.counterparty || '—'}</span>
            {item.referenceCode && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px]">{item.referenceCode}</span>
              </>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'method',
      label: t('colPaymentMethod'),
      widthClass: 'w-32',
      render: (item) => (
        <span className="text-xs text-slate-600 dark:text-slate-300">
          {methodLabel[item.paymentMethod]}
        </span>
      ),
    },
    {
      key: 'status',
      label: t('colStatus'),
      widthClass: 'w-28',
      render: (item) => (
        <span
          className={cn(
            'text-xs font-medium',
            item.status === 'completed'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-amber-600 dark:text-amber-400'
          )}
        >
          {item.status === 'completed' ? t('txStatusCompleted') : t('txStatusPending')}
        </span>
      ),
    },
    {
      key: 'amount',
      label: t('colAmount'),
      align: 'right',
      widthClass: 'w-40',
      render: (item) => (
        <span
          className={cn(
            'text-xs font-semibold',
            item.type === 'income'
              ? 'text-emerald-600 dark:text-emerald-400'
              : 'text-red-600 dark:text-red-400'
          )}
        >
          {item.type === 'income' ? '+' : '-'}
          {formatVnd(item.amount, locale)}
        </span>
      ),
    },
  ];

  const activeTypeLabel =
    typeFilter === 'all'
      ? t('filterAll')
      : typeFilter === 'income'
        ? t('txTypeIncome')
        : t('txTypeExpense');

  return (
    <Page
      title={t('financeTitle')}
      subtitle={t('financeSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('financeSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        <DropdownMenu
          actions={filterActions}
          align="left"
          sheetTitle={t('colTxType')}
          widthClass="w-44"
          trigger={({ toggle }) => (
            <button
              type="button"
              onClick={toggle}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white/85 px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10 sm:h-8 whitespace-nowrap shrink-0"
            >
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <span>
                {t('colTxType')}: {activeTypeLabel}
              </span>
              <ChevronDown className="h-3 w-3 opacity-60" />
            </button>
          )}
        />
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {filtered.length} / {transactions.length} {t('recordsCount')}
        </span>
      }
    >
      <div className="space-y-4">
        <BentoGrid>
          <BentoCard span={3} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('financeTotalIncome')}
              </p>
              <p className="mt-1.5 font-display text-xl font-semibold tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
                +{formatVnd(summary.income, locale)}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={3} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('financeTotalExpense')}
              </p>
              <p className="mt-1.5 font-display text-xl font-semibold tracking-tight tabular-nums text-red-600 dark:text-red-400">
                -{formatVnd(summary.expense, locale)}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={3} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('financeNetCashflow')}
              </p>
              <p
                className={cn(
                  'mt-1.5 font-display text-xl font-semibold tracking-tight tabular-nums',
                  summary.net >= 0
                    ? 'text-slate-900 dark:text-white'
                    : 'text-red-600 dark:text-red-400'
                )}
              >
                {summary.net >= 0 ? '+' : ''}
                {formatVnd(summary.net, locale)}
              </p>
            </div>
          </BentoCard>
          <BentoCard span={3} spanSm={3} blur>
            <div className="pt-3.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('financePendingCount')}
              </p>
              <p className="mt-1.5 font-display text-xl font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
                {summary.pendingCount}
              </p>
            </div>
          </BentoCard>
        </BentoGrid>

        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          onRowClick={openEdit}
          rowActions={(item) => {
            const acts: PageAction[] = [
              {
                id: 'edit',
                label: t('actionEdit'),
                icon: Edit3,
                onSelect: () => openEdit(item),
              },
            ];
            if (item.status === 'pending') {
              acts.push({
                id: 'complete',
                label: t('txMarkCompleted'),
                icon: CheckCircle2,
                onSelect: () => void markCompleted(item),
              });
            }
            acts.push({
              id: 'delete',
              label: t('deleteConfirmBtn'),
              icon: Trash2,
              tone: 'danger',
              onSelect: () => setDeleteTarget(item),
            });
            return acts;
          }}
          renderCard={(item, actionsMenu) => (
            <article className="glass-panel flex h-full flex-col justify-between p-4">
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {item.txCode} · {item.txDate}
                  </div>
                  <h3 className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.category}
                  </h3>
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {item.counterparty || methodLabel[item.paymentMethod]}
                  </p>
                </button>
                <div className="shrink-0">{actionsMenu}</div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-xs dark:border-white/[0.06]">
                <span className="text-slate-500 dark:text-slate-400">
                  {methodLabel[item.paymentMethod]}
                </span>
                <span
                  className={cn(
                    'font-mono font-semibold tabular-nums',
                    item.type === 'income'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  )}
                >
                  {item.type === 'income' ? '+' : '-'}
                  {formatVnd(item.amount, locale)}
                </span>
              </div>
            </article>
          )}
        />
      </div>

      {/* Create / Edit Transaction Slideover */}
      <ResponsiveSlideover
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? t('editTxTitle') : t('createTxTitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="min-h-[40px] rounded-lg border border-slate-200 px-4 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftCategory.trim() || draftAmount <= 0}
              onClick={() => void handleSave()}
              className="min-h-[40px] rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-45"
            >
              {t('save')}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldTxType')}
              </span>
              <AppSelect
                value={draftType}
                onChange={(e) => setDraftType(e.target.value as FinanceTxItem['type'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="income">{t('txTypeIncome')}</option>
                <option value="expense">{t('txTypeExpense')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldAmount')}
              </span>
              <AppInput
                type="number"
                min={1}
                value={draftAmount}
                onChange={(e) => setDraftAmount(Number(e.target.value) || 0)}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldTxCategory')}
            </span>
            <AppInput
              type="text"
              value={draftCategory}
              onChange={(e) => setDraftCategory(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldPaymentMethod')}
              </span>
              <AppSelect
                value={draftMethod}
                onChange={(e) =>
                  setDraftMethod(e.target.value as FinanceTxItem['paymentMethod'])
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="bank_transfer">{t('payMethodBank')}</option>
                <option value="cash">{t('payMethodCash')}</option>
                <option value="card">{t('payMethodCard')}</option>
              </AppSelect>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldStatus')}
              </span>
              <AppSelect
                value={draftStatus}
                onChange={(e) => setDraftStatus(e.target.value as FinanceTxItem['status'])}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="completed">{t('txStatusCompleted')}</option>
                <option value="pending">{t('txStatusPending')}</option>
              </AppSelect>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldCounterparty')}
            </span>
            <AppInput
              type="text"
              value={draftCounterparty}
              onChange={(e) => setDraftCounterparty(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldReferenceCode')}
            </span>
            <AppInput
              type="text"
              value={draftReference}
              onChange={(e) => setDraftReference(e.target.value.toUpperCase())}
              placeholder="DH-2611-..."
              className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              rows={2}
              value={draftNote}
              onChange={(e) => setDraftNote(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveSlideover>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          setTransactions((prev) => prev.filter((x) => x.id !== id));
          if (dbConnected) {
            void apiFetch(`/api/finance/${encodeURIComponent(id)}`, { method: 'DELETE' });
          }
          showToast(t('toastDeletedTx'));
          setDeleteTarget(null);
        }}
        title={t('deleteTxConfirmTitle')}
        message={deleteTarget ? `${deleteTarget.txCode} · ${deleteTarget.category}` : ''}
        confirmLabel={t('deleteConfirmBtn')}
        danger
      />
    </Page>
  );
}
