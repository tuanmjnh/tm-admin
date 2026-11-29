'use client';

import React, { useMemo } from 'react';
import {
  AlertCircle,
  Download,
  FileJson,
  FileSpreadsheet,
  Printer,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { formatMoneyWithConfig, type SystemConfigData } from '@/lib/systemConfig';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import type { PageAction } from '@/components/tm-ui/types';
import {
  computeMonthlyPayroll,
  type CustomerItem,
  type FinanceTxItem,
  type OrderItem,
  type ProductItem,
  type StaffItem,
  type StockMovementItem,
} from '../types';

interface ReportsViewProps {
  orders: OrderItem[];
  products: ProductItem[];
  financeTxs: FinanceTxItem[];
  customers: CustomerItem[];
  staff: StaffItem[];
  stockMovements: StockMovementItem[];
  configForm: SystemConfigData;
  showToast: (msg: string) => void;
}

export function ReportsView({
  orders,
  products,
  financeTxs,
  customers,
  staff,
  stockMovements,
  configForm,
  showToast,
}: ReportsViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();

  const validOrders = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled'),
    [orders]
  );

  const netRevenue = useMemo(
    () => validOrders.reduce((sum, o) => sum + o.total, 0),
    [validOrders]
  );

  const totalDiscounts = useMemo(
    () => validOrders.reduce((sum, o) => sum + o.discount, 0),
    [validOrders]
  );

  const totalIncome = useMemo(
    () =>
      financeTxs
        .filter((tx) => tx.type === 'income' && tx.status === 'completed')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [financeTxs]
  );

  const totalExpense = useMemo(
    () =>
      financeTxs
        .filter((tx) => tx.type === 'expense' && tx.status === 'completed')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [financeTxs]
  );

  const netCashflow = totalIncome - totalExpense;

  const monthlyPayroll = useMemo(
    () =>
      staff
        .filter((s) => s.status !== 'inactive')
        .reduce((sum, s) => sum + computeMonthlyPayroll(s), 0),
    [staff]
  );

  const inventoryValuation = useMemo(
    () => products.reduce((sum, p) => sum + p.stock * p.price, 0),
    [products]
  );

  const unpaidOrders = useMemo(
    () => validOrders.filter((o) => o.paymentStatus === 'unpaid' || o.paymentStatus === 'partial'),
    [validOrders]
  );

  const unpaidTotal = useMemo(
    () =>
      unpaidOrders.reduce(
        (sum, o) => sum + Math.max(0, o.total - (o.paidAmount ?? 0)),
        0
      ),
    [unpaidOrders]
  );

  const pendingExpenses = useMemo(
    () => financeTxs.filter((tx) => tx.status === 'pending'),
    [financeTxs]
  );

  const channelStats = useMemo(() => {
    const channels: Array<{ key: OrderItem['channel']; label: string; color: string }> = [
      { key: 'pos', label: t('orderChannelPos'), color: 'bg-indigo-500' },
      { key: 'website', label: t('orderChannelWebsite'), color: 'bg-emerald-500' },
      { key: 'wholesale', label: t('orderChannelWholesale'), color: 'bg-amber-500' },
    ];
    return channels.map((ch) => {
      const list = validOrders.filter((o) => o.channel === ch.key);
      const amount = list.reduce((sum, o) => sum + o.total, 0);
      const pct = netRevenue > 0 ? Math.round((amount / netRevenue) * 100) : 0;
      return { ...ch, count: list.length, amount, pct };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validOrders, netRevenue, locale]);

  const productValuations = useMemo(
    () =>
      [...products]
        .map((p) => ({
          ...p,
          displayName: resolveLocalized(p.name, locale, defaultContentLocale),
          valuation: p.stock * p.price,
        }))
        .sort((a, b) => b.valuation - a.valuation),
    [products, locale, defaultContentLocale]
  );

  const exportSummaryCsv = () => {
    downloadCsv(
      'tm-admin-executive-summary.csv',
      ['Metric', 'Value'],
      [
        [t('reportsKpiNetRevenue'), netRevenue],
        [t('reportsPnlDiscounts'), totalDiscounts],
        [t('reportsPnlIncome'), totalIncome],
        [t('reportsPnlExpense'), totalExpense],
        [t('reportsKpiNetCashflow'), netCashflow],
        [t('reportsPnlPayroll'), monthlyPayroll],
        [t('reportsKpiInventoryValue'), inventoryValuation],
        [t('reportsKpiUnpaidOrders'), unpaidTotal],
      ]
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportOrdersCsv = () => {
    downloadCsv(
      'tm-admin-orders-report.csv',
      [
        t('colOrderCode'),
        t('colCustomer'),
        t('fieldChannel'),
        t('colTotal'),
        t('colPayment'),
        t('colStatus'),
        t('colUpdated'),
      ],
      orders.map((o) => [
        o.orderCode,
        o.customerName,
        o.channel,
        o.total,
        o.paymentStatus,
        o.status,
        o.createdAt,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportProductsCsv = () => {
    downloadCsv(
      'tm-admin-inventory-valuation.csv',
      ['SKU', t('colProduct'), t('colCategory'), t('colPrice'), t('colStock'), t('reportsKpiInventoryValue')],
      productValuations.map((p) => [
        p.sku,
        p.displayName,
        p.categoryName,
        p.price,
        p.stock,
        p.valuation,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportFinanceCsv = () => {
    downloadCsv(
      'tm-admin-finance-cashbook.csv',
      [t('colTxCode'), t('colTxType'), t('colCategory'), t('colAmount'), t('colPaymentMethod'), t('colStatus'), t('colUpdated')],
      financeTxs.map((tx) => [
        tx.txCode,
        tx.type,
        tx.category,
        tx.amount,
        tx.paymentMethod,
        tx.status,
        tx.txDate,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportCustomersCsv = () => {
    downloadCsv(
      'tm-admin-customers.csv',
      [t('colCustomerCode'), t('colCustomer'), t('fieldPhone'), t('fieldEmail'), t('colTotalOrders'), t('colTotalSpent')],
      customers.map((c) => [
        c.customerCode,
        c.name,
        c.phone,
        c.email,
        c.totalOrders,
        c.totalSpent,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportPayrollCsv = () => {
    downloadCsv(
      'tm-admin-payroll.csv',
      [t('colStaff'), t('colDepartment'), t('fieldPosition'), t('fieldBaseSalary'), t('fieldAllowance'), t('fieldWorkDays'), t('colEstPayroll')],
      staff.map((s) => [
        s.fullName,
        s.department,
        s.position,
        s.baseSalary,
        s.allowance,
        s.workDays,
        computeMonthlyPayroll(s),
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportLedgerCsv = () => {
    downloadCsv(
      'tm-admin-stock-ledger.csv',
      [t('invColCode'), t('invColType'), 'SKU', t('invColProduct'), t('invColWarehouse'), t('invColDelta'), t('invColBalance'), t('invColTime')],
      stockMovements.map((m) => [
        m.movementCode,
        m.type,
        m.productSku,
        m.productName,
        m.toWarehouseName ? `${m.warehouseName} → ${m.toWarehouseName}` : m.warehouseName,
        m.quantityDelta,
        m.balanceAfter,
        m.createdAt,
      ])
    );
    showToast(t('toastCsvDownloaded'));
  };

  const exportSummaryJson = () => {
    downloadJson('tm-admin-executive-summary.json', {
      exportedAt: new Date().toISOString(),
      currency: configForm.finance.baseCurrency,
      kpis: {
        netRevenue,
        totalDiscounts,
        totalIncome,
        totalExpense,
        netCashflow,
        monthlyPayroll,
        inventoryValuation,
        unpaidTotal,
        ordersCount: orders.length,
        productsCount: products.length,
        customersCount: customers.length,
      },
      channelStats: channelStats.map(({ key, label, count, amount, pct }) => ({
        channel: key,
        label,
        count,
        amount,
        sharePct: pct,
      })),
    });
    showToast(t('toastJsonDownloaded'));
  };

  const exportOrdersJson = () => {
    downloadJson('tm-admin-orders-report.json', {
      exportedAt: new Date().toISOString(),
      total: orders.length,
      items: orders,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const exportProductsJson = () => {
    downloadJson('tm-admin-inventory-valuation.json', {
      format: 'tm-admin-products',
      exportedAt: new Date().toISOString(),
      total: products.length,
      totalValuation: inventoryValuation,
      items: products,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const exportFinanceJson = () => {
    downloadJson('tm-admin-finance-cashbook.json', {
      exportedAt: new Date().toISOString(),
      totalIncome,
      totalExpense,
      netCashflow,
      items: financeTxs,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const exportCustomersJson = () => {
    downloadJson('tm-admin-customers.json', {
      exportedAt: new Date().toISOString(),
      total: customers.length,
      items: customers,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const exportPayrollJson = () => {
    downloadJson('tm-admin-payroll.json', {
      exportedAt: new Date().toISOString(),
      estimatedMonthlyPayroll: monthlyPayroll,
      items: staff.map((s) => ({
        ...s,
        estimatedMonthlyPayroll: computeMonthlyPayroll(s),
      })),
    });
    showToast(t('toastJsonDownloaded'));
  };

  const exportLedgerJson = () => {
    downloadJson('tm-admin-stock-ledger.json', {
      exportedAt: new Date().toISOString(),
      total: stockMovements.length,
      items: stockMovements,
    });
    showToast(t('toastJsonDownloaded'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'export-summary',
        label: t('reportsActionExportAll'),
        icon: Download,
        primary: true,
        onSelect: exportSummaryCsv,
      },
      {
        id: 'export-summary-json',
        label: t('reportsActionExportJson'),
        icon: FileJson,
        primary: true,
        tone: 'neutral',
        onSelect: exportSummaryJson,
      },
      {
        id: 'print-report',
        label: t('reportsActionPrint'),
        icon: Printer,
        tone: 'neutral',
        onSelect: () => window.print(),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, netRevenue, netCashflow, inventoryValuation]
  );

  const exportCatalog = [
    {
      id: 'orders',
      label: t('reportsExportOrders'),
      count: `${orders.length} ${t('reportsOrdersUnit')}`,
      onExportCsv: exportOrdersCsv,
      onExportJson: exportOrdersJson,
    },
    {
      id: 'products',
      label: t('reportsExportProducts'),
      count: `${products.length} SKU`,
      onExportCsv: exportProductsCsv,
      onExportJson: exportProductsJson,
    },
    {
      id: 'finance',
      label: t('reportsExportFinance'),
      count: `${financeTxs.length} ${t('reportsItemsUnit')}`,
      onExportCsv: exportFinanceCsv,
      onExportJson: exportFinanceJson,
    },
    {
      id: 'customers',
      label: t('reportsExportCustomers'),
      count: `${customers.length} ${t('reportsItemsUnit')}`,
      onExportCsv: exportCustomersCsv,
      onExportJson: exportCustomersJson,
    },
    {
      id: 'payroll',
      label: t('reportsExportPayroll'),
      count: `${staff.length} ${t('reportsItemsUnit')}`,
      onExportCsv: exportPayrollCsv,
      onExportJson: exportPayrollJson,
    },
    {
      id: 'ledger',
      label: t('reportsExportLedger'),
      count: `${stockMovements.length} ${t('reportsItemsUnit')}`,
      onExportCsv: exportLedgerCsv,
      onExportJson: exportLedgerJson,
    },
  ];

  return (
    <Page
      title={t('reportsTitle')}
      subtitle={t('reportsSubtitle')}
      actions={pageActions}
    >
      <div className="space-y-4">
        {/* Executive KPI Bento Strip */}
        <BentoGrid>
          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('reportsKpiNetRevenue')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatMoneyWithConfig(netRevenue, configForm)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
              {validOrders.length} {t('reportsOrdersUnit')}
            </p>
          </BentoCard>

          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('reportsKpiNetCashflow')}
            </p>
            <p
              className={cn(
                'font-display mt-2 text-2xl font-semibold tabular-nums',
                netCashflow >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              )}
            >
              {formatMoneyWithConfig(netCashflow, configForm)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
              {financeTxs.length} {t('reportsItemsUnit')}
            </p>
          </BentoCard>

          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('reportsKpiInventoryValue')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
              {formatMoneyWithConfig(inventoryValuation, configForm)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
              {products.length} SKU
            </p>
          </BentoCard>

          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('reportsKpiUnpaidOrders')}
            </p>
            <p
              className={cn(
                'font-display mt-2 text-2xl font-semibold tabular-nums',
                unpaidTotal > 0
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              {formatMoneyWithConfig(unpaidTotal, configForm)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
              {unpaidOrders.length} {t('reportsOrdersUnit')}
            </p>
          </BentoCard>
        </BentoGrid>

        {/* Channel Mix & P&L Breakdown */}
        <BentoGrid>
          <BentoCard
            span={6}
            spanSm={6}
            solid
            title={t('reportsChannelTitle')}
            subtitle={t('reportsChannelSubtitle')}
          >
            <div className="space-y-4">
              {channelStats.map((ch) => (
                <div key={ch.key} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {ch.label}{' '}
                      <span className="font-mono text-[11px] font-normal text-slate-400">
                        ({ch.count} {t('reportsOrdersUnit')})
                      </span>
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyWithConfig(ch.amount, configForm)} ({ch.pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[0.06]">
                    <div
                      className={cn('h-full rounded-full transition-all duration-300', ch.color)}
                      style={{ width: `${Math.max(ch.pct, ch.amount > 0 ? 4 : 0)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </BentoCard>

          <BentoCard
            span={6}
            spanSm={6}
            solid
            title={t('reportsPnlTitle')}
            subtitle={t('reportsPnlSubtitle')}
          >
            <dl className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-600 dark:text-slate-300">{t('reportsPnlIncome')}</dt>
                <dd className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{formatMoneyWithConfig(totalIncome, configForm)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-600 dark:text-slate-300">{t('reportsPnlExpense')}</dt>
                <dd className="font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  -{formatMoneyWithConfig(totalExpense, configForm)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-600 dark:text-slate-300">{t('reportsPnlPayroll')}</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                  {formatMoneyWithConfig(monthlyPayroll, configForm)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-600 dark:text-slate-300">{t('reportsPnlDiscounts')}</dt>
                <dd className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {formatMoneyWithConfig(totalDiscounts, configForm)}
                </dd>
              </div>
            </dl>
          </BentoCard>
        </BentoGrid>

        {/* Receivables & Top Inventory Valuation */}
        <BentoGrid>
          <BentoCard
            span={6}
            spanSm={6}
            solid
            flush
            title={t('reportsReceivablesTitle')}
            subtitle={t('reportsReceivablesSubtitle')}
          >
            {unpaidOrders.length === 0 && pendingExpenses.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('reportsReceivablesEmpty')}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {unpaidOrders.map((o) => (
                  <div key={o.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-indigo-600 dark:text-indigo-400">
                          {o.orderCode}
                        </span>{' '}
                        · {o.customerName}
                      </p>
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {t('paymentUnpaid')} · {o.createdAt}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                      {formatMoneyWithConfig(o.total, configForm)}
                    </span>
                  </div>
                ))}
                {pendingExpenses.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        <span className="font-mono text-rose-600 dark:text-rose-400">
                          {tx.txCode}
                        </span>{' '}
                        · {tx.category}
                      </p>
                      <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                        {tx.counterparty || '—'} · {tx.txDate}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                      {formatMoneyWithConfig(tx.amount, configForm)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </BentoCard>

          <BentoCard
            span={6}
            spanSm={6}
            solid
            flush
            title={t('reportsTopStockTitle')}
            subtitle={t('reportsTopStockSubtitle')}
          >
            <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
              {productValuations.slice(0, 5).map((p) => {
                const low = p.stock <= p.lowStockThreshold;
                return (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate font-medium text-slate-900 dark:text-slate-100">
                        {low && (
                          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                        )}
                        <span className="truncate">{p.displayName}</span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {p.sku} · {t('colStock')}: {p.stock} ×{' '}
                        {formatMoneyWithConfig(p.price, configForm)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyWithConfig(p.valuation, configForm)}
                    </span>
                  </div>
                );
              })}
            </div>
          </BentoCard>
        </BentoGrid>

        {/* One-click CSV Export Center */}
        <BentoGrid>
          <BentoCard
            span={12}
            spanSm={6}
            solid
            title={t('reportsExportCenterTitle')}
            subtitle={t('reportsExportCenterSubtitle')}
          >
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {exportCatalog.map((item) => (
                <div
                  key={item.id}
                  className="flex min-h-[58px] items-center justify-between gap-3 rounded-md border border-slate-200/80 bg-white/80 px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[0.025]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {item.label}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {item.count}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={item.onExportCsv}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2.5 font-mono text-[11px] font-normal text-slate-700 transition-colors hover:border-indigo-500/40 hover:bg-indigo-50/60 hover:text-indigo-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      <Download className="h-3 w-3" />
                      <span>CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={item.onExportJson}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200/90 bg-white px-2.5 font-mono text-[11px] font-normal text-slate-700 transition-colors hover:border-indigo-500/40 hover:bg-indigo-50/60 hover:text-indigo-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/10"
                    >
                      <FileJson className="h-3 w-3" />
                      <span>JSON</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </BentoCard>
        </BentoGrid>
      </div>
    </Page>
  );
}
