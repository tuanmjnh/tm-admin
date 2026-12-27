'use client';

import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileJson,
  Printer,
  RefreshCw,
  Trash2,
  Wallet,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { CopyableText } from '@/components/tm-ui/CopyButton';
import { FilterPopover } from '@/components/tm-ui/FilterPopover';
import { GridList } from '@/components/tm-ui/GridList';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import {
  PrintableDocumentModal,
  type PrintableDocumentData,
} from '@/components/tm-ui/PrintableDocumentModal';
import { ConfirmModal, ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { GridColumn, PageAction, ViewMode } from '@/components/tm-ui/types';
import { useServerPaginatedResource } from '../useServerPaginatedResource';
import { useDeferredSearch, useSearchAutocomplete } from '../useSearchAutocomplete';
import {
  formatVnd,
  type FinanceDebtsData,
  type FinanceTxItem,
  type OrderItem,
  type SupplierItem,
} from '../types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';
import { AppTextarea } from '@/components/ui/textarea';

interface FinanceViewProps {
  transactions: FinanceTxItem[];
  setTransactions: React.Dispatch<React.SetStateAction<FinanceTxItem[]>>;
  orders?: OrderItem[];
  setOrders?: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  suppliers?: SupplierItem[];
  setSuppliers?: React.Dispatch<React.SetStateAction<SupplierItem[]>>;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function FinanceView({
  transactions,
  setTransactions: setParentTransactions,
  setOrders,
  setSuppliers,
  dbConnected,
  showToast,
}: FinanceViewProps) {
  const { locale, t } = useI18n();
  const [subTab, setSubTab] = useState<'cashbook' | 'debts'>('cashbook');
  const {
    query: search,
    setQuery: setSearch,
    submittedQuery: submittedSearch,
    submit: submitSearch,
  } = useDeferredSearch('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | FinanceTxItem['paymentMethod']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FinanceTxItem['status']>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [printTx, setPrintTx] = useState<FinanceTxItem | null>(null);

  // Debts & partial payment state
  const [debts, setDebts] = useState<FinanceDebtsData | null>(null);
  const [debtsLoading, setDebtsLoading] = useState(false);
  const [payModal, setPayModal] = useState<{
    targetType: 'order' | 'supplier';
    targetId: string;
    label: string;
    maxAmount: number;
  } | null>(null);
  const [payAmount, setPayAmount] = useState<number>(0);
  const [payMethod, setPayMethod] = useState<FinanceTxItem['paymentMethod']>('bank_transfer');
  const [payNote, setPayNote] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  const loadDebts = useCallback(async () => {
    setDebtsLoading(true);
    try {
      const res = await apiFetch('/api/finance/debts');
      if (res.ok) {
        const data = (await res.json()) as FinanceDebtsData;
        setDebts(data);
      }
    } finally {
      setDebtsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab !== 'debts') return;
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiFetch('/api/finance/debts');
        if (!cancelled && res.ok) {
          const data = (await res.json()) as FinanceDebtsData;
          setDebts(data);
        }
      } finally {
        if (!cancelled) setDebtsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subTab]);

  const openPaymentModal = (
    targetType: 'order' | 'supplier',
    targetId: string,
    label: string,
    maxAmount: number
  ) => {
    setPayModal({ targetType, targetId, label, maxAmount });
    setPayAmount(maxAmount);
    setPayMethod('bank_transfer');
    setPayNote('');
  };

  const handleRecordPayment = async () => {
    if (!payModal || payAmount <= 0) return;
    setPaySubmitting(true);
    try {
      const res = await apiFetch('/api/finance/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: payModal.targetType,
          targetId: payModal.targetId,
          amount: Math.min(Math.round(payAmount), payModal.maxAmount),
          paymentMethod: payMethod,
          note: payNote.trim(),
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.transaction) {
          setTransactions((prev) => [data.transaction, ...prev]);
        }
        if (data.order && setOrders) {
          setOrders((prev) =>
            prev.map((o) =>
              o.id === data.order.id
                ? {
                    ...o,
                    paidAmount: data.order.paidAmount,
                    paymentStatus: data.order.paymentStatus,
                  }
                : o
            )
          );
        }
        if (data.supplier && setSuppliers) {
          setSuppliers((prev) =>
            prev.map((s) =>
              s.id === data.supplier.id ? { ...s, debtBalance: data.supplier.debtBalance } : s
            )
          );
        }
        setPayModal(null);
        showToast(t('toastRecordedPayment'));
        void loadDebts();
      }
    } finally {
      setPaySubmitting(false);
    }
  };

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
      type === 'income' ? t('finDefaultIncomeCategory') : t('finDefaultExpenseCategory')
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

  const financeFilters = useMemo(
    () => ({ type: typeFilter, paymentMethod: methodFilter, status: statusFilter }),
    [typeFilter, methodFilter, statusFilter]
  );
  const paginatedFinance = useServerPaginatedResource<FinanceTxItem>({
    endpoint: '/api/finance',
    enabled: dbConnected && subTab === 'cashbook',
    fallbackItems: transactions,
    defaultLimit: 50,
    query: submittedSearch,
    debounceMs: 0,
    filters: financeFilters,
    accumulate: true,
  });

  const financeAutocomplete = useSearchAutocomplete<FinanceTxItem>({
    endpoint: '/api/finance',
    enabled: dbConnected && subTab === 'cashbook',
    query: search,
    submittedQuery: submittedSearch,
    filters: financeFilters,
    limit: 8,
  });

  const { setItems: setPaginatedFinanceItems } = paginatedFinance;
  const setTransactions: React.Dispatch<React.SetStateAction<FinanceTxItem[]>> = useCallback(
    (updater) => {
      setParentTransactions(updater);
      setPaginatedFinanceItems(updater);
    },
    [setParentTransactions, setPaginatedFinanceItems]
  );

  const filtered = useMemo(() => {
    if (dbConnected) return paginatedFinance.items;
    return transactions.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (methodFilter !== 'all' && tx.paymentMethod !== methodFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      return matchesSearch(search, tx.txCode, tx.category, tx.counterparty, tx.referenceCode);
    });
  }, [dbConnected, paginatedFinance.items, transactions, search, typeFilter, methodFilter, statusFilter]);

  const methodBreakdown = useMemo(() => {
    const map: Record<
      FinanceTxItem['paymentMethod'],
      { income: number; expense: number; count: number }
    > = {
      cash: { income: 0, expense: 0, count: 0 },
      bank_transfer: { income: 0, expense: 0, count: 0 },
      card: { income: 0, expense: 0, count: 0 },
    };
    for (const tx of filtered) {
      const bucket = map[tx.paymentMethod] ?? map.cash;
      bucket.count += 1;
      if (tx.type === 'income') bucket.income += tx.amount;
      else bucket.expense += tx.amount;
    }
    return map;
  }, [filtered]);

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

  const activeFilterCount =
    (typeFilter !== 'all' ? 1 : 0) +
    (methodFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0);

  const printDocData = useMemo<PrintableDocumentData | null>(() => {
    if (!printTx) return null;
    return {
      kind: 'finance_voucher',
      code: printTx.txCode,
      title: printTx.type === 'income' ? t('txTypeIncome') : t('txTypeExpense'),
      issuedAt: printTx.txDate,
      statusText:
        printTx.status === 'completed' ? t('txStatusCompleted') : t('txStatusPending'),
      paymentText: methodLabel[printTx.paymentMethod],
      channelText: printTx.referenceCode || undefined,
      customerName: printTx.counterparty || '—',
      items: [
        {
          productName: printTx.category,
          sku: printTx.txCode,
          quantity: 1,
          unitPrice: printTx.amount,
          lineTotal: printTx.amount,
        },
      ],
      subtotal: printTx.amount,
      total: printTx.amount,
      hideMoneyColumns: true,
      note: printTx.note || undefined,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printTx, locale]);

  const columns: GridColumn<FinanceTxItem>[] = [
    {
      key: 'txCode',
      label: t('colTxCode'),
      widthClass: 'w-36',
      render: (item) => (
        <div>
          <CopyableText
            value={item.txCode}
            label={t('colTxCode')}
            revealOnHover
            textClassName="text-xs font-semibold text-slate-900 dark:text-slate-100"
          />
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
                <CopyableText
                  value={item.referenceCode}
                  label={t('colTxCode')}
                  revealOnHover
                  textClassName="text-[11px]"
                />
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

  return (
    <Page
      title={t('financeTitle')}
      subtitle={t('financeSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      onSearchSubmit={submitSearch}
      searchActiveQuery={submittedSearch}
      searchLoading={subTab === 'cashbook' ? (dbConnected ? financeAutocomplete.loading : false) : debtsLoading}
      searchSuggestions={
        subTab === 'cashbook'
          ? (dbConnected ? financeAutocomplete.items : filtered).slice(0, 8).map((tx) => ({
              id: tx.id,
              label: tx.txCode,
              sublabel: [tx.counterparty, tx.category].filter(Boolean).join(' · '),
              value: tx.txCode,
              meta: `${tx.type === 'income' ? '+' : '-'}${formatVnd(tx.amount, locale)}`,
            }))
          : undefined
      }
      searchPlaceholder={t('financeSearchPlaceholder')}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
      filters={
        subTab === 'cashbook' ? (
          <FilterPopover
            popover
            label={t('redirectsFilterLabel')}
            resetLabel={t('resetFilters')}
            activeCount={activeFilterCount}
            onReset={() => {
              setTypeFilter('all');
              setMethodFilter('all');
              setStatusFilter('all');
            }}
          >
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('colTxType')}
              </span>
              <AppSelect
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | 'income' | 'expense')}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="all">{t('filterAll')}</option>
                <option value="income">{t('txTypeIncome')}</option>
                <option value="expense">{t('txTypeExpense')}</option>
              </AppSelect>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('colPaymentMethod')}
              </span>
              <AppSelect
                value={methodFilter}
                onChange={(e) =>
                  setMethodFilter(e.target.value as 'all' | FinanceTxItem['paymentMethod'])
                }
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="all">{t('finFilterAllMethods')}</option>
                <option value="cash">{t('payMethodCash')}</option>
                <option value="bank_transfer">{t('payMethodBank')}</option>
                <option value="card">{t('payMethodCard')}</option>
              </AppSelect>
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('colStatus')}
              </span>
              <AppSelect
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as 'all' | FinanceTxItem['status'])
                }
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
              >
                <option value="all">{t('finFilterAllStatuses')}</option>
                <option value="completed">{t('txStatusCompleted')}</option>
                <option value="pending">{t('txStatusPending')}</option>
              </AppSelect>
            </label>
          </FilterPopover>
        ) : undefined
      }
      footerLeft={
        <span className="font-mono tabular-nums">
          {subTab === 'cashbook' ? paginatedFinance.total : (debts?.receivables.length ?? 0) + (debts?.payables.length ?? 0)}{' '}
          {t('recordsCount')}
        </span>
      }
      loading={subTab === 'cashbook' ? paginatedFinance.loading : debtsLoading}
      fill={subTab === 'cashbook'}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--tm-hairline)] pb-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={subTab === 'cashbook' ? 'default' : 'ghost'}
              onClick={() => setSubTab('cashbook')}
              className="gap-1.5"
            >
              <Wallet className="h-3.5 w-3.5" />
              {t('financeTabCashbook')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant={subTab === 'debts' ? 'default' : 'ghost'}
              onClick={() => setSubTab('debts')}
              className="gap-1.5"
            >
              <CreditCard className="h-3.5 w-3.5" />
              {t('financeTabDebts')}
            </Button>
          </div>
          {subTab === 'debts' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={debtsLoading}
              onClick={() => void loadDebts()}
              className="gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', debtsLoading && 'animate-spin')} />
              <span>{t('actionRefresh')}</span>
            </Button>
          )}
        </div>

        {subTab === 'debts' ? (
          <div className="space-y-4">
            <BentoGrid>
              <BentoCard span={4} spanSm={3} blur>
                <div className="pt-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('financeDebtKpiReceivable')}
                  </p>
                  <p className="mt-1 font-mono text-xl font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    {formatVnd(debts?.summary.totalReceivables ?? 0, locale)}
                  </p>
                </div>
              </BentoCard>
              <BentoCard span={4} spanSm={3} blur>
                <div className="pt-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('financeDebtKpiPayable')}
                  </p>
                  <p className="mt-1 font-mono text-xl font-medium tabular-nums text-rose-600 dark:text-rose-400">
                    {formatVnd(debts?.summary.totalPayables ?? 0, locale)}
                  </p>
                </div>
              </BentoCard>
              <BentoCard span={4} spanSm={6} blur>
                <div className="pt-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('financeDebtKpiNet')}
                  </p>
                  <p className="mt-1 font-mono text-xl font-medium tabular-nums text-slate-900 dark:text-white">
                    {formatVnd(debts?.summary.netPosition ?? 0, locale)}
                  </p>
                </div>
              </BentoCard>
            </BentoGrid>

            <BentoGrid>
              <BentoCard span={6} spanSm={6} title={t('financeDebtSectionAR')} bodyClassName="space-y-2.5">
                {debtsLoading ? (
                  <p className="text-xs text-slate-500">{t('loading')}</p>
                ) : !debts || debts.receivables.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('financeEmptyAR')}</p>
                ) : (
                  debts.receivables.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                          {item.orderCode} · {item.customerName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {t('financePaidSoFar')}:{' '}
                          <span className="font-mono tabular-nums">
                            {formatVnd(item.paidAmount, locale)}
                          </span>{' '}
                          / {formatVnd(item.total, locale)} · {t('financeRemainingBalance')}:{' '}
                          <span className="font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                            {formatVnd(item.remaining, locale)}
                          </span>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openPaymentModal(
                            'order',
                            item.id,
                            `${item.orderCode} · ${item.customerName}`,
                            item.remaining
                          )
                        }
                      >
                        {t('financeRecordPayment')}
                      </Button>
                    </div>
                  ))
                )}
              </BentoCard>

              <BentoCard span={6} spanSm={6} title={t('financeDebtSectionAP')} bodyClassName="space-y-2.5">
                {debtsLoading ? (
                  <p className="text-xs text-slate-500">{t('loading')}</p>
                ) : !debts || debts.payables.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t('financeEmptyAP')}</p>
                ) : (
                  debts.payables.map((sup) => (
                    <div
                      key={sup.id}
                      className="flex items-center justify-between gap-3 rounded-md border border-[var(--tm-hairline)] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {sup.name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-rose-600 dark:text-rose-400 tabular-nums">
                          {sup.supplierCode} · {formatVnd(sup.debtBalance, locale)}
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openPaymentModal(
                            'supplier',
                            sup.id,
                            `${sup.supplierCode} · ${sup.name}`,
                            sup.debtBalance
                          )
                        }
                      >
                        {t('financeSettleDebt')}
                      </Button>
                    </div>
                  ))
                )}
              </BentoCard>
            </BentoGrid>
          </div>
        ) : (
        <>
        <BentoGrid className="shrink-0">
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

        {/* Payment Method Breakdown Strip */}
        <div className="grid shrink-0 grid-cols-1 gap-2 sm:grid-cols-3">
          {(['cash', 'bank_transfer', 'card'] as const).map((method) => {
            const stat = methodBreakdown[method];
            const net = stat.income - stat.expense;
            return (
              <div
                key={method}
                className="flex items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium text-slate-800 dark:text-slate-100">
                      {methodLabel[method]}
                    </span>
                    <span className="rounded border border-[var(--tm-hairline)] px-1 py-0.2 font-mono text-[10px] tabular-nums text-slate-500">
                      {stat.count}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                    <span className="text-emerald-600 dark:text-emerald-400">
                      +{formatVnd(stat.income, locale)}
                    </span>
                    <span>·</span>
                    <span className="text-rose-600 dark:text-rose-400">
                      -{formatVnd(stat.expense, locale)}
                    </span>
                  </div>
                </div>
                <div
                  className={cn(
                    'shrink-0 font-mono text-xs font-medium tabular-nums',
                    net >= 0
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {net >= 0 ? '+' : ''}
                  {formatVnd(net, locale)}
                </div>
              </div>
            );
          })}
        </div>

        <GridList
          items={filtered}
          columns={columns}
          viewMode={viewMode}
          loading={paginatedFinance.loading && filtered.length === 0}
          scrollable
          hasMore={dbConnected && paginatedFinance.hasMore}
          loadingMore={paginatedFinance.loadingMore}
          onLoadMore={paginatedFinance.loadMore}
          onRowClick={openEdit}
          rowActions={(item) => {
            const acts: PageAction[] = [
              {
                id: 'edit',
                label: t('actionEdit'),
                icon: Edit3,
                onSelect: () => openEdit(item),
              },
              {
                id: 'print',
                label: t('finPrintVoucherAction'),
                icon: Printer,
                onSelect: () => setPrintTx(item),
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
        </>
        )}
      </div>

      {/* Record Order / Supplier Payment Modal */}
      <ResponsiveModal
        open={Boolean(payModal)}
        onClose={() => setPayModal(null)}
        title={
          payModal?.targetType === 'order'
            ? t('financePaymentModalOrder')
            : t('financePaymentModalSupplier')
        }
        description={payModal?.label}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setPayModal(null)}>
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={paySubmitting || payAmount <= 0}
              onClick={() => void handleRecordPayment()}
            >
              {t('confirm')}
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('financePaymentAmount')} (max {formatVnd(payModal?.maxAmount ?? 0, locale)})
            </span>
            <AppInput
              type="number"
              min={1}
              max={payModal?.maxAmount ?? undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(Number(e.target.value) || 0)}
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('fieldPaymentMethod')}
            </span>
            <AppSelect
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as FinanceTxItem['paymentMethod'])}
              className="mt-1.5 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            >
              <option value="bank_transfer">{t('payMethodBank')}</option>
              <option value="cash">{t('payMethodCash')}</option>
              <option value="card">{t('payMethodCard')}</option>
            </AppSelect>
          </label>
          <label className="block">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              rows={2}
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
            />
          </label>
        </div>
      </ResponsiveModal>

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
              className="min-h-[40px] rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/8"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              disabled={!draftCategory.trim() || draftAmount <= 0}
              onClick={() => void handleSave()}
              className="btn-glass-primary min-h-[40px] px-4 disabled:opacity-45"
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
      <PrintableDocumentModal
        open={Boolean(printTx)}
        onClose={() => setPrintTx(null)}
        documentData={printDocData}
        onPrintError={showToast}
      />
    </Page>
  );
}
