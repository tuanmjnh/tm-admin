'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileJson,
  FileSpreadsheet,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { downloadCsv, downloadJson } from '@/lib/csvExport';
import { resolveLocalized } from '@/lib/i18n/messages';
import { formatMoneyWithConfig, type SystemConfigData } from '@/lib/systemConfig';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import type { PageAction } from '@/components/tm-ui/types';
import { Button } from '@/components/ui/button';
import { AppSelect } from '@/components/ui/select';
import {
  computeMonthlyPayroll,
  type CustomerItem,
  type FinanceTxItem,
  type OrderItem,
  type ProductItem,
  type ReportsAnalyticsData,
  type ReportsRangeKey,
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
  dbConnected?: boolean;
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
  dbConnected = false,
  showToast,
}: ReportsViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [range, setRange] = useState<ReportsRangeKey>('30d');
  const [reportData, setReportData] = useState<ReportsAnalyticsData | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  const fetchReports = useCallback(
    async (targetRange: ReportsRangeKey) => {
      if (!dbConnected) return;
      setLoadingReport(true);
      try {
        const res = await apiFetch(
          `/api/analytics/reports?range=${encodeURIComponent(targetRange)}`
        );
        if (res.ok) {
          const json = (await res.json()) as {
            connected?: boolean;
            data?: ReportsAnalyticsData | null;
          };
          if (json.connected && json.data) {
            setReportData(json.data);
          } else {
            setReportData(null);
          }
        }
      } catch {
        // Keep local fallback
      } finally {
        setLoadingReport(false);
      }
    },
    [dbConnected]
  );

  useEffect(() => {
    if (!dbConnected) {
      setReportData(null);
      return;
    }
    void fetchReports(range);
  }, [dbConnected, range, fetchReports]);

  // Local fallbacks when offline or while initial server analytics loads
  const validOrders = useMemo(
    () => orders.filter((o) => o.status !== 'cancelled'),
    [orders]
  );

  const localNetRevenue = useMemo(
    () => validOrders.reduce((sum, o) => sum + o.total, 0),
    [validOrders]
  );

  const localTotalDiscounts = useMemo(
    () => validOrders.reduce((sum, o) => sum + o.discount, 0),
    [validOrders]
  );

  const localEstimatedCogs = useMemo(() => {
    const prodCostMap = new Map(products.map((p) => [p.id, p]));
    let cogs = 0;
    for (const o of validOrders) {
      for (const item of o.items) {
        const prod = prodCostMap.get(item.productId);
        if (!prod) continue;
        const vSku = (item.variantSku ?? '').trim().toUpperCase();
        const variant = vSku
          ? prod.variants?.find((v) => v.sku.trim().toUpperCase() === vSku)
          : undefined;
        const unitCost =
          (variant?.costPrice && variant.costPrice > 0 ? variant.costPrice : 0) ||
          prod.costPrice ||
          prod.lastImportPrice ||
          0;
        cogs += (item.quantity || 0) * unitCost;
      }
    }
    return cogs;
  }, [validOrders, products]);

  const localTotalIncome = useMemo(
    () =>
      financeTxs
        .filter((tx) => tx.type === 'income' && tx.status === 'completed')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [financeTxs]
  );

  const localTotalExpense = useMemo(
    () =>
      financeTxs
        .filter((tx) => tx.type === 'expense' && tx.status === 'completed')
        .reduce((sum, tx) => sum + tx.amount, 0),
    [financeTxs]
  );

  const localMonthlyPayroll = useMemo(
    () =>
      staff
        .filter((s) => s.status !== 'inactive')
        .reduce((sum, s) => sum + computeMonthlyPayroll(s), 0),
    [staff]
  );

  const localInventoryValuation = useMemo(
    () => products.reduce((sum, p) => sum + p.stock * p.price, 0),
    [products]
  );

  const localCostValuation = useMemo(
    () =>
      products.reduce(
        (sum, p) => sum + p.stock * (p.costPrice || p.lastImportPrice || 0),
        0
      ),
    [products]
  );

  const localUnpaidOrders = useMemo(
    () =>
      validOrders.filter(
        (o) => o.paymentStatus === 'unpaid' || o.paymentStatus === 'partial'
      ),
    [validOrders]
  );

  const localUnpaidTotal = useMemo(
    () =>
      localUnpaidOrders.reduce(
        (sum, o) => sum + Math.max(0, o.total - (o.paidAmount ?? 0)),
        0
      ),
    [localUnpaidOrders]
  );

  const localPendingExpenses = useMemo(
    () => financeTxs.filter((tx) => tx.status === 'pending' && tx.type === 'expense'),
    [financeTxs]
  );

  const useServer = Boolean(dbConnected && reportData);

  const netRevenue = useServer ? reportData!.sales.netRevenue : localNetRevenue;
  const totalDiscounts = useServer ? reportData!.sales.discounts : localTotalDiscounts;
  const ordersCount = useServer ? reportData!.sales.ordersCount : validOrders.length;
  const estimatedCogs = useServer ? reportData!.sales.estimatedCogs : localEstimatedCogs;
  const estimatedGrossProfit = useServer
    ? reportData!.sales.estimatedGrossProfit
    : localNetRevenue - localEstimatedCogs;
  const grossMarginPct = useServer
    ? reportData!.sales.grossMarginPct
    : localNetRevenue > 0
      ? Math.round(((localNetRevenue - localEstimatedCogs) / localNetRevenue) * 1000) / 10
      : 0;

  const totalIncome = useServer ? reportData!.cashflow.totalIncome : localTotalIncome;
  const totalExpense = useServer ? reportData!.cashflow.totalExpense : localTotalExpense;
  const netCashflow = useServer ? reportData!.cashflow.netCashflow : localTotalIncome - localTotalExpense;
  const txCount = useServer ? reportData!.cashflow.txCount : financeTxs.length;

  const monthlyPayroll = useServer
    ? reportData!.payroll.estimatedMonthlyPayroll
    : localMonthlyPayroll;

  const inventoryValuation = useServer
    ? reportData!.inventory.retailValuation
    : localInventoryValuation;
  const costValuation = useServer
    ? reportData!.inventory.costValuation
    : localCostValuation;
  const inventorySkuCount = useServer
    ? reportData!.inventory.totalSkus
    : products.length;

  const receivablesTotal = useServer
    ? reportData!.debts.receivablesTotal
    : localUnpaidTotal;
  const receivablesCount = useServer
    ? reportData!.debts.receivablesCount
    : localUnpaidOrders.length;
  const payablesTotal = useServer ? reportData!.debts.payablesTotal : 0;

  const channelStats = useMemo(() => {
    const meta: Record<OrderItem['channel'], { label: string; color: string }> = {
      pos: { label: t('orderChannelPos'), color: 'bg-indigo-500' },
      website: { label: t('orderChannelWebsite'), color: 'bg-emerald-500' },
      wholesale: { label: t('orderChannelWholesale'), color: 'bg-amber-500' },
    };
    if (useServer) {
      return reportData!.sales.byChannel.map((row) => ({
        key: row.channel,
        label: meta[row.channel].label,
        color: meta[row.channel].color,
        count: row.count,
        amount: row.amount,
        pct: row.pct,
      }));
    }
    return (['pos', 'website', 'wholesale'] as const).map((key) => {
      const list = validOrders.filter((o) => o.channel === key);
      const amount = list.reduce((sum, o) => sum + o.total, 0);
      const pct = localNetRevenue > 0 ? Math.round((amount / localNetRevenue) * 100) : 0;
      return {
        key,
        label: meta[key].label,
        color: meta[key].color,
        count: list.length,
        amount,
        pct,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useServer, reportData, validOrders, localNetRevenue, locale]);

  const orderTypeStats = useMemo(() => {
    const labels: Record<'retail' | 'wholesale' | 'project_tender', string> = {
      retail: t('orderTypeRetail'),
      wholesale: t('orderTypeWholesale'),
      project_tender: t('orderTypeProjectTender'),
    };
    if (useServer) {
      return reportData!.sales.byOrderType.map((row) => ({
        ...row,
        label: labels[row.orderType],
      }));
    }
    return (['retail', 'wholesale', 'project_tender'] as const).map((orderType) => {
      const list = validOrders.filter((o) => (o.orderType ?? 'retail') === orderType);
      const amount = list.reduce((sum, o) => sum + o.total, 0);
      const pct = localNetRevenue > 0 ? Math.round((amount / localNetRevenue) * 100) : 0;
      return { orderType, label: labels[orderType], count: list.length, amount, pct };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useServer, reportData, validOrders, localNetRevenue, locale]);

  const paymentMethodStats = useMemo(() => {
    const labels: Record<'cash' | 'bank_transfer' | 'card', string> = {
      cash: t('payMethodCash'),
      bank_transfer: t('payMethodBank'),
      card: t('payMethodCard'),
    };
    if (useServer) {
      return reportData!.cashflow.byMethod.map((row) => ({
        ...row,
        label: labels[row.method],
      }));
    }
    return (['cash', 'bank_transfer', 'card'] as const).map((method) => {
      const list = financeTxs.filter(
        (tx) => tx.status === 'completed' && tx.paymentMethod === method
      );
      const income = list
        .filter((tx) => tx.type === 'income')
        .reduce((s, tx) => s + tx.amount, 0);
      const expense = list
        .filter((tx) => tx.type === 'expense')
        .reduce((s, tx) => s + tx.amount, 0);
      return { method, label: labels[method], income, expense, count: list.length };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useServer, reportData, financeTxs, locale]);

  const topReceivablesList = useMemo(() => {
    if (useServer) return reportData!.debts.topReceivables;
    return localUnpaidOrders.slice(0, 8).map((o) => ({
      id: o.id,
      orderCode: o.orderCode,
      customerName: o.customerName,
      remaining: Math.max(0, o.total - (o.paidAmount ?? 0)),
      createdAt: o.createdAt,
    }));
  }, [useServer, reportData, localUnpaidOrders]);

  const pendingExpensesList = useMemo(() => {
    if (useServer) return reportData!.debts.pendingExpenses;
    return localPendingExpenses.slice(0, 8).map((tx) => ({
      id: tx.id,
      txCode: tx.txCode,
      category: tx.category,
      counterparty: tx.counterparty,
      amount: tx.amount,
      txDate: tx.txDate,
    }));
  }, [useServer, reportData, localPendingExpenses]);

  const productValuations = useMemo(() => {
    if (useServer) {
      return reportData!.inventory.topValuationProducts.map((p) => ({
        id: p.productId,
        sku: p.sku,
        displayName: p.name,
        categoryName: '',
        price: p.price,
        costPrice: p.costPrice,
        stock: p.stock,
        lowStockThreshold: p.lowStockThreshold,
        valuation: p.retailValuation,
        costValuation: p.costValuation,
      }));
    }
    return [...products]
      .map((p) => {
        const costPrice = p.costPrice || p.lastImportPrice || 0;
        return {
          id: p.id,
          sku: p.sku,
          displayName: resolveLocalized(p.name, locale, defaultContentLocale),
          categoryName: p.categoryName,
          price: p.price,
          costPrice,
          stock: p.stock,
          lowStockThreshold: p.lowStockThreshold,
          valuation: p.stock * p.price,
          costValuation: p.stock * costPrice,
        };
      })
      .sort((a, b) => b.valuation - a.valuation);
  }, [useServer, reportData, products, locale, defaultContentLocale]);

  const exportSummaryCsv = () => {
    downloadCsv(
      'tm-admin-executive-summary.csv',
      ['Metric', 'Value'],
      [
        [t('reportsKpiNetRevenue'), netRevenue],
        [t('reportsPnlCogs'), estimatedCogs],
        [t('reportsPnlGrossProfit'), estimatedGrossProfit],
        [t('reportsPnlDiscounts'), totalDiscounts],
        [t('reportsPnlIncome'), totalIncome],
        [t('reportsPnlExpense'), totalExpense],
        [t('reportsKpiNetCashflow'), netCashflow],
        [t('reportsPnlPayroll'), monthlyPayroll],
        [t('reportsKpiInventoryValue'), inventoryValuation],
        [t('reportsPnlCostValuation'), costValuation],
        [t('reportsKpiUnpaidOrders'), receivablesTotal],
        [t('reportsPayableNetLabel'), payablesTotal],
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
      products
        .map((p) => ({
          sku: p.sku,
          displayName: resolveLocalized(p.name, locale, defaultContentLocale),
          categoryName: p.categoryName,
          price: p.price,
          stock: p.stock,
          valuation: p.stock * p.price,
        }))
        .sort((a, b) => b.valuation - a.valuation)
        .map((p) => [p.sku, p.displayName, p.categoryName, p.price, p.stock, p.valuation])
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
        m.variantSku || m.productSku,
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
      range,
      source: useServer ? 'mongodb-analytics' : 'client-state',
      currency: configForm.finance.baseCurrency,
      kpis: {
        netRevenue,
        estimatedCogs,
        estimatedGrossProfit,
        grossMarginPct,
        totalDiscounts,
        totalIncome,
        totalExpense,
        netCashflow,
        monthlyPayroll,
        inventoryValuation,
        costValuation,
        receivablesTotal,
        payablesTotal,
        ordersCount,
        productsCount: inventorySkuCount,
        customersCount: reportData?.counts.customersTotal ?? customers.length,
      },
      channelStats: channelStats.map(({ key, label, count, amount, pct }) => ({
        channel: key,
        label,
        count,
        amount,
        sharePct: pct,
      })),
      byWarehouse: reportData?.inventory.byWarehouse ?? [],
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
      costValuation,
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
    [locale, netRevenue, netCashflow, inventoryValuation, range, useServer]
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
      count: `${inventorySkuCount} SKU`,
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
      count: `${reportData?.counts.customersTotal ?? customers.length} ${t('reportsItemsUnit')}`,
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
      count: `${reportData?.counts.stockMovementsInRange ?? stockMovements.length} ${t('reportsItemsUnit')}`,
      onExportCsv: exportLedgerCsv,
      onExportJson: exportLedgerJson,
    },
  ];

  return (
    <Page
      title={t('reportsTitle')}
      subtitle={t('reportsSubtitle')}
      actions={pageActions}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          {useServer && (
            <span className="inline-flex items-center rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              {t('reportsServerLiveBadge')}
            </span>
          )}
          <AppSelect
            value={range}
            onChange={(e) => setRange(e.target.value as ReportsRangeKey)}
            className="h-8 w-40 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 dark:border-white/10 dark:bg-[#0d1017] dark:text-slate-100"
          >
            <option value="7d">{t('reportsRange7d')}</option>
            <option value="30d">{t('reportsRange30d')}</option>
            <option value="90d">{t('reportsRange90d')}</option>
            <option value="this_month">{t('reportsRangeThisMonth')}</option>
            <option value="all">{t('reportsRangeAll')}</option>
          </AppSelect>
          {dbConnected && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loadingReport}
              onClick={() => void fetchReports(range)}
              className="gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', loadingReport && 'animate-spin')} />
              <span>{t('actionRefresh')}</span>
            </Button>
          )}
        </div>
      }
      loading={loadingReport}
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
              {ordersCount} {t('reportsOrdersUnit')}
            </p>
          </BentoCard>

          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('reportsKpiGrossProfit')}
            </p>
            <p
              className={cn(
                'font-display mt-2 text-2xl font-semibold tabular-nums',
                estimatedGrossProfit >= 0
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-rose-600 dark:text-rose-400'
              )}
            >
              {formatMoneyWithConfig(estimatedGrossProfit, configForm)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
              {t('reportsKpiMarginPrefix')}: {grossMarginPct}%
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
              {txCount} {t('reportsItemsUnit')}
            </p>
          </BentoCard>

          <BentoCard span={3} spanSm={3}>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {t('reportsKpiInventoryValue')}
            </p>
            <p className="font-display mt-2 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatMoneyWithConfig(inventoryValuation, configForm)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-400">
              {t('reportsPnlCostValuation')}: {formatMoneyWithConfig(costValuation, configForm)} · {inventorySkuCount} SKU
            </p>
          </BentoCard>
        </BentoGrid>

        {/* Channel & OrderType Mix + P&L Breakdown */}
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

              <div className="border-t border-[var(--tm-hairline)] pt-3">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('reportsOrderTypeTitle')}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {orderTypeStats.map((ot) => (
                    <div
                      key={ot.orderType}
                      className="rounded-md border border-[var(--tm-hairline)] px-2.5 py-2 text-xs"
                    >
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {ot.label}
                      </div>
                      <div className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatMoneyWithConfig(ot.amount, configForm)}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-slate-400">
                        {ot.count} {t('reportsOrdersUnit')} · {ot.pct}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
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
                <dt className="text-slate-600 dark:text-slate-300">{t('reportsPnlCogs')}</dt>
                <dd className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                  {formatMoneyWithConfig(estimatedCogs, configForm)}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-slate-600 dark:text-slate-300">{t('reportsPnlGrossProfit')}</dt>
                <dd className="font-mono font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {formatMoneyWithConfig(estimatedGrossProfit, configForm)} ({grossMarginPct}%)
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

        {/* Payment Methods + Warehouse Valuation */}
        <BentoGrid>
          <BentoCard
            span={6}
            spanSm={6}
            solid
            title={t('reportsPayMethodTitle')}
            subtitle={useServer ? `${t('reportsPoSummaryTitle')}: ${reportData!.purchasing.poCount}` : undefined}
          >
            <div className="space-y-3">
              <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
                {paymentMethodStats.map((pm) => (
                  <div key={pm.method} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {pm.label}
                      </span>
                      <span className="ml-1.5 font-mono text-[11px] text-slate-400">
                        ({pm.count})
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono tabular-nums">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{formatMoneyWithConfig(pm.income, configForm)}
                      </span>
                      <span className="text-rose-600 dark:text-rose-400">
                        -{formatMoneyWithConfig(pm.expense, configForm)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {useServer && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--tm-hairline)] bg-slate-50/70 px-3 py-2 text-xs dark:bg-white/[0.02]">
                  <span className="text-slate-600 dark:text-slate-300">
                    {t('reportsPoSummaryTitle')} ({reportData!.purchasing.poCount})
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMoneyWithConfig(reportData!.purchasing.totalOrderedValue, configForm)} ·{' '}
                    <span className="text-amber-600 dark:text-amber-400">
                      {reportData!.purchasing.openPoCount} {t('reportsOpenPoLabel')}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </BentoCard>

          <BentoCard
            span={6}
            spanSm={6}
            solid
            title={t('reportsWarehouseValTitle')}
            subtitle={t('reportsWarehouseValSubtitle')}
          >
            {useServer && reportData!.inventory.byWarehouse.length > 0 ? (
              <div className="divide-y divide-slate-200/70 text-xs dark:divide-white/[0.06]">
                {reportData!.inventory.byWarehouse.map((wh) => (
                  <div key={wh.warehouseId} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {wh.warehouseName}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {wh.warehouseCode} · {wh.skuCount} SKU · {wh.totalUnits} {t('colStock')}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {formatMoneyWithConfig(wh.retailValuation, configForm)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t('reportsPnlCostValuation')}: {formatMoneyWithConfig(wh.costValuation, configForm)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('reportsPnlCostValuation')}: {formatMoneyWithConfig(costValuation, configForm)} /{' '}
                {formatMoneyWithConfig(inventoryValuation, configForm)}
              </p>
            )}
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
            <div className="grid grid-cols-2 gap-2 border-b border-slate-200/70 px-4 py-2.5 text-xs dark:border-white/[0.06]">
              <div>
                <span className="text-slate-500 dark:text-slate-400">{t('reportsReceivableNetLabel')}</span>
                <p className="font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                  {formatMoneyWithConfig(receivablesTotal, configForm)} ({receivablesCount})
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">{t('reportsPayableNetLabel')}</span>
                <p className="font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatMoneyWithConfig(payablesTotal, configForm)}
                </p>
              </div>
            </div>
            {topReceivablesList.length === 0 && pendingExpensesList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('reportsReceivablesEmpty')}
              </div>
            ) : (
              <div className="divide-y divide-slate-200/70 dark:divide-white/[0.06]">
                {topReceivablesList.map((o) => (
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
                      {formatMoneyWithConfig(o.remaining, configForm)}
                    </span>
                  </div>
                ))}
                {pendingExpensesList.map((tx) => (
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
              {productValuations.slice(0, 6).map((p) => {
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
