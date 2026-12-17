import 'server-only';
import type { Connection } from 'mongoose';
import type { ReportsAnalyticsData, ReportsRangeKey } from '@/components/admin/types';
import { extractLocalizedString } from '@/server/db/legacyCompat';
import { getCustomerModel } from '@/server/models/Customer';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel } from '@/server/models/Order';
import { getProductModel } from '@/server/models/Product';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getStaffModel } from '@/server/models/Staff';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getSupplierModel } from '@/server/models/Supplier';
import { getWarehouseModel } from '@/server/models/Warehouse';
import { getWarehouseStockModel } from '@/server/models/WarehouseStock';
import { resolveLegacyCostPrice, resolveLegacyPricePair } from '@/server/products/legacyProductCompat';

export const VALID_REPORTS_RANGES = ['7d', '30d', '90d', 'this_month', 'all'] as const;

export function resolveRangeStartDate(range: ReportsRangeKey, now = new Date()): Date | null {
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  switch (range) {
    case '7d': {
      const d = new Date(startOfToday);
      d.setDate(d.getDate() - 6);
      return d;
    }
    case '30d': {
      const d = new Date(startOfToday);
      d.setDate(d.getDate() - 29);
      return d;
    }
    case '90d': {
      const d = new Date(startOfToday);
      d.setDate(d.getDate() - 89);
      return d;
    }
    case 'this_month':
      return new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    case 'all':
    default:
      return null;
  }
}

function calcStaffMonthlyPayroll(raw: {
  baseSalary?: number;
  allowance?: number;
  workDays?: number;
}): number {
  const base = Math.max(0, Number(raw.baseSalary) || 0);
  const allowance = Math.max(0, Number(raw.allowance) || 0);
  const workDays = Math.min(31, Math.max(0, Number(raw.workDays ?? 26) || 0));
  return Math.round((base * workDays) / 26) + allowance;
}

function formatIsoDate(val: unknown): string {
  if (!val) return '';
  const d = val instanceof Date ? val : new Date(String(val));
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString();
}

export async function getReportsAnalytics(
  conn: Connection,
  range: ReportsRangeKey = '30d'
): Promise<ReportsAnalyticsData> {
  const now = new Date();
  const fromDate = resolveRangeStartDate(range, now);
  const dateFilter = fromDate ? { $gte: fromDate } : null;

  const Order = getOrderModel(conn);
  const FinanceTx = getFinanceTransactionModel(conn);
  const Supplier = getSupplierModel(conn);
  const Product = getProductModel(conn);
  const Warehouse = getWarehouseModel(conn);
  const WarehouseStock = getWarehouseStockModel(conn);
  const PurchaseOrder = getPurchaseOrderModel(conn);
  const Staff = getStaffModel(conn);
  const Customer = getCustomerModel(conn);
  const StockMovement = getStockMovementModel(conn);

  const orderQuery: Record<string, unknown> = { status: { $ne: 'cancelled' } };
  if (dateFilter) orderQuery.createdAt = dateFilter;

  const txQuery: Record<string, unknown> = {};
  if (dateFilter) txQuery.txDate = dateFilter;

  const poQuery: Record<string, unknown> = { isDeleted: { $ne: true } };
  if (dateFilter) poQuery.createdAt = dateFilter;

  const movementQuery: Record<string, unknown> = {};
  if (dateFilter) movementQuery.createdAt = dateFilter;

  const [
    rangeOrders,
    unpaidOrders,
    rangeTxs,
    pendingExpenses,
    suppliers,
    products,
    warehouses,
    warehouseStocks,
    rangePurchaseOrders,
    activeStaff,
    customersTotal,
    stockMovementsInRange,
  ] = await Promise.all([
    Order.find(orderQuery)
      .select('subtotal discount total status channel orderType items createdAt')
      .lean(),
    Order.find({
      status: { $ne: 'cancelled' },
      paymentStatus: { $in: ['unpaid', 'partial'] },
    })
      .select('orderCode customerName total paidAmount createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    FinanceTx.find(txQuery)
      .select('type amount paymentMethod status txDate')
      .lean(),
    FinanceTx.find({ status: 'pending', type: 'expense' })
      .select('txCode category counterparty amount txDate')
      .sort({ txDate: -1 })
      .limit(8)
      .lean(),
    Supplier.find({ debtBalance: { $gt: 0 } }).select('debtBalance').lean(),
    Product.find({ isDeleted: { $ne: true } })
      .select('sku name price costPrice lastImportPrice stock lowStockThreshold status variants prices')
      .lean(),
    Warehouse.find().sort({ isDefault: -1, createdAt: 1 }).limit(50).lean(),
    WarehouseStock.find().select('productId variantSku warehouseId onHand').lean(),
    PurchaseOrder.find(poQuery).select('total status').lean(),
    Staff.find({ status: { $ne: 'inactive' } })
      .select('baseSalary allowance workDays')
      .lean(),
    Customer.countDocuments({ isDeleted: { $ne: true } }),
    StockMovement.countDocuments(movementQuery),
  ]);

  // Build product & variant unit cost lookup for COGS + inventory valuation
  const productCostById = new Map<
    string,
    { unitCost: number; variantCosts: Map<string, number> }
  >();
  const productCostBySku = new Map<string, number>();

  interface NormalizedProdEntry {
    id: string;
    sku: string;
    name: string;
    stock: number;
    lowStockThreshold: number;
    price: number;
    costPrice: number;
    retailValuation: number;
    costValuation: number;
    variantCosts: Map<string, number>;
  }

  const normalizedProducts: NormalizedProdEntry[] = [];

  let totalUnits = 0;
  let retailValuation = 0;
  let costValuation = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const rawProd of products) {
    const p = rawProd as unknown as Record<string, unknown>;
    const id = String(p._id ?? '');
    const sku = String(p.sku ?? '').trim().toUpperCase();
    const name = extractLocalizedString(p.name, 'vi', sku || 'Sản phẩm');
    const stock = Math.max(0, Number(p.stock ?? 0) || 0);
    const lowStockThreshold = Math.max(0, Number(p.lowStockThreshold ?? 10) || 10);
    const { price } = resolveLegacyPricePair(p, 0, 0);
    const lastImport = Math.max(0, Number(p.lastImportPrice ?? 0) || 0);
    const resolvedCost = resolveLegacyCostPrice(p, 0);
    const costPrice = resolvedCost > 0 ? resolvedCost : lastImport;

    const variantCosts = new Map<string, number>();
    const rawVariants = Array.isArray(p.variants) ? (p.variants as Array<Record<string, unknown>>) : [];
    for (const v of rawVariants) {
      const vSku = String(v?.sku ?? '').trim().toUpperCase();
      if (!vSku) continue;
      const vCost = resolveLegacyCostPrice(v, costPrice);
      variantCosts.set(vSku, vCost);
      productCostBySku.set(vSku, vCost);
    }

    if (id) {
      productCostById.set(id, { unitCost: costPrice, variantCosts });
    }
    if (sku) {
      productCostBySku.set(sku, costPrice);
    }

    const prodRetailVal = stock * price;
    const prodCostVal = stock * costPrice;
    totalUnits += stock;
    retailValuation += prodRetailVal;
    costValuation += prodCostVal;

    if (stock <= 0 || p.status === 'out_of_stock') {
      outOfStockCount += 1;
    } else if (stock <= lowStockThreshold) {
      lowStockCount += 1;
    }

    normalizedProducts.push({
      id,
      sku,
      name,
      stock,
      lowStockThreshold,
      price,
      costPrice,
      retailValuation: prodRetailVal,
      costValuation: prodCostVal,
      variantCosts,
    });
  }

  const prodLookupMap = new Map(normalizedProducts.map((p) => [p.id, p]));

  // Sales & estimated COGS
  let grossRevenue = 0;
  let discounts = 0;
  let netRevenue = 0;
  let completedOrdersCount = 0;
  let estimatedCogs = 0;

  const channelBuckets: Record<'pos' | 'website' | 'wholesale', { count: number; amount: number }> = {
    pos: { count: 0, amount: 0 },
    website: { count: 0, amount: 0 },
    wholesale: { count: 0, amount: 0 },
  };
  const orderTypeBuckets: Record<
    'retail' | 'wholesale' | 'project_tender',
    { count: number; amount: number }
  > = {
    retail: { count: 0, amount: 0 },
    wholesale: { count: 0, amount: 0 },
    project_tender: { count: 0, amount: 0 },
  };

  for (const rawOrder of rangeOrders) {
    const o = rawOrder as unknown as Record<string, unknown>;
    const total = Math.max(0, Number(o.total ?? 0) || 0);
    const discount = Math.max(0, Number(o.discount ?? 0) || 0);
    const subtotal = Math.max(0, Number(o.subtotal ?? total + discount) || 0);

    grossRevenue += subtotal;
    discounts += discount;
    netRevenue += total;
    if (o.status === 'completed') completedOrdersCount += 1;

    const ch =
      o.channel === 'website' || o.channel === 'wholesale' ? o.channel : 'pos';
    channelBuckets[ch].count += 1;
    channelBuckets[ch].amount += total;

    const ot =
      o.orderType === 'wholesale' || o.orderType === 'project_tender'
        ? o.orderType
        : 'retail';
    orderTypeBuckets[ot].count += 1;
    orderTypeBuckets[ot].amount += total;

    const items = Array.isArray(o.items) ? (o.items as Array<Record<string, unknown>>) : [];
    for (const item of items) {
      const qty = Math.max(0, Number(item.quantity ?? 0) || 0);
      if (qty <= 0) continue;
      const pid = String(item.productId ?? '').trim();
      const vSku = String(item.variantSku ?? '').trim().toUpperCase();
      const sku = String(item.sku ?? '').trim().toUpperCase();

      let unitCost = 0;
      const prodEntry = pid ? productCostById.get(pid) : undefined;
      if (prodEntry) {
        unitCost = (vSku ? prodEntry.variantCosts.get(vSku) : undefined) ?? prodEntry.unitCost;
      } else if (vSku && productCostBySku.has(vSku)) {
        unitCost = productCostBySku.get(vSku) ?? 0;
      } else if (sku && productCostBySku.has(sku)) {
        unitCost = productCostBySku.get(sku) ?? 0;
      }
      estimatedCogs += qty * unitCost;
    }
  }

  const ordersCount = rangeOrders.length;
  const avgOrderValue = ordersCount > 0 ? Math.round(netRevenue / ordersCount) : 0;
  const estimatedGrossProfit = netRevenue - estimatedCogs;
  const grossMarginPct =
    netRevenue > 0 ? Math.round((estimatedGrossProfit / netRevenue) * 1000) / 10 : 0;

  const byChannel = (['pos', 'website', 'wholesale'] as const).map((channel) => {
    const bucket = channelBuckets[channel];
    return {
      channel,
      count: bucket.count,
      amount: bucket.amount,
      pct: netRevenue > 0 ? Math.round((bucket.amount / netRevenue) * 100) : 0,
    };
  });

  const byOrderType = (['retail', 'wholesale', 'project_tender'] as const).map((orderType) => {
    const bucket = orderTypeBuckets[orderType];
    return {
      orderType,
      count: bucket.count,
      amount: bucket.amount,
      pct: netRevenue > 0 ? Math.round((bucket.amount / netRevenue) * 100) : 0,
    };
  });

  // Cashflow
  let totalIncome = 0;
  let totalExpense = 0;
  let pendingIncome = 0;
  let pendingExpense = 0;
  const methodMap: Record<
    'cash' | 'bank_transfer' | 'card',
    { income: number; expense: number; count: number }
  > = {
    cash: { income: 0, expense: 0, count: 0 },
    bank_transfer: { income: 0, expense: 0, count: 0 },
    card: { income: 0, expense: 0, count: 0 },
  };

  for (const rawTx of rangeTxs) {
    const tx = rawTx as unknown as Record<string, unknown>;
    const amount = Math.max(0, Number(tx.amount ?? 0) || 0);
    const isIncome = tx.type === 'income';
    const isPending = tx.status === 'pending';
    const method: 'cash' | 'bank_transfer' | 'card' =
      tx.paymentMethod === 'cash' || tx.paymentMethod === 'card'
        ? tx.paymentMethod
        : 'bank_transfer';

    if (isPending) {
      if (isIncome) pendingIncome += amount;
      else pendingExpense += amount;
    } else {
      if (isIncome) {
        totalIncome += amount;
        methodMap[method].income += amount;
      } else {
        totalExpense += amount;
        methodMap[method].expense += amount;
      }
      methodMap[method].count += 1;
    }
  }

  // Debts
  let receivablesTotal = 0;
  let receivablesCount = 0;
  const topReceivables: ReportsAnalyticsData['debts']['topReceivables'] = [];
  for (const rawUnpaid of unpaidOrders) {
    const o = rawUnpaid as unknown as Record<string, unknown>;
    const remaining = Math.max(0, (Number(o.total ?? 0) || 0) - (Number(o.paidAmount ?? 0) || 0));
    if (remaining <= 0) continue;
    receivablesTotal += remaining;
    receivablesCount += 1;
    if (topReceivables.length < 8) {
      topReceivables.push({
        id: String(o._id ?? ''),
        orderCode: String(o.orderCode ?? ''),
        customerName: String(o.customerName ?? ''),
        remaining,
        createdAt: formatIsoDate(o.createdAt),
      });
    }
  }

  let payablesTotal = 0;
  let payablesCount = 0;
  for (const rawSup of suppliers) {
    const bal = Math.max(0, Number((rawSup as { debtBalance?: number }).debtBalance ?? 0) || 0);
    if (bal > 0) {
      payablesTotal += bal;
      payablesCount += 1;
    }
  }

  // Per-warehouse inventory valuation
  const warehouseList = warehouses.map((w) => {
    const rawW = w as unknown as Record<string, unknown>;
    return {
      warehouseId: String(rawW._id ?? ''),
      warehouseCode: String(rawW.code ?? ''),
      warehouseName: String(rawW.name ?? 'Kho'),
      isDefault: Boolean(rawW.isDefault),
    };
  });
  const defaultWarehouse =
    warehouseList.find((w) => w.isDefault) ??
    warehouseList[0] ?? {
      warehouseId: 'wh-main',
      warehouseCode: 'WH-MAIN',
      warehouseName: 'Kho chính',
      isDefault: true,
    };
  if (warehouseList.length === 0) {
    warehouseList.push(defaultWarehouse);
  }
  const validWhIds = new Set(warehouseList.map((w) => w.warehouseId));

  const whStats = new Map<
    string,
    { skuSet: Set<string>; totalUnits: number; costValuation: number; retailValuation: number }
  >();
  for (const w of warehouseList) {
    whStats.set(w.warehouseId, {
      skuSet: new Set<string>(),
      totalUnits: 0,
      costValuation: 0,
      retailValuation: 0,
    });
  }

  const allocatedByProduct = new Map<string, number>();
  for (const rawWs of warehouseStocks) {
    const ws = rawWs as unknown as Record<string, unknown>;
    const pid = String(ws.productId ?? '').trim();
    const prod = prodLookupMap.get(pid);
    if (!prod) continue;
    const rawWhId = String(ws.warehouseId ?? '').trim();
    const whId = validWhIds.has(rawWhId) ? rawWhId : defaultWarehouse.warehouseId;
    const qty = Math.max(0, Math.round(Number(ws.onHand ?? 0) || 0));
    if (qty <= 0) continue;

    allocatedByProduct.set(pid, (allocatedByProduct.get(pid) ?? 0) + qty);
    const vSku = String(ws.variantSku ?? '').trim().toUpperCase();
    const unitCost = (vSku ? prod.variantCosts.get(vSku) : undefined) ?? prod.costPrice;

    const bucket = whStats.get(whId);
    if (bucket) {
      bucket.skuSet.add(pid);
      bucket.totalUnits += qty;
      bucket.costValuation += qty * unitCost;
      bucket.retailValuation += qty * prod.price;
    }
  }

  // Reconcile unallocated catalog stock onto default warehouse
  const defaultBucket = whStats.get(defaultWarehouse.warehouseId);
  if (defaultBucket) {
    for (const prod of normalizedProducts) {
      const allocated = allocatedByProduct.get(prod.id) ?? 0;
      const unallocated = Math.max(0, prod.stock - allocated);
      if (unallocated > 0) {
        defaultBucket.skuSet.add(prod.id);
        defaultBucket.totalUnits += unallocated;
        defaultBucket.costValuation += unallocated * prod.costPrice;
        defaultBucket.retailValuation += unallocated * prod.price;
      }
    }
  }

  const byWarehouse = warehouseList.map((w) => {
    const stat = whStats.get(w.warehouseId);
    return {
      ...w,
      skuCount: stat?.skuSet.size ?? 0,
      totalUnits: stat?.totalUnits ?? 0,
      costValuation: stat?.costValuation ?? 0,
      retailValuation: stat?.retailValuation ?? 0,
    };
  });

  const topValuationProducts = [...normalizedProducts]
    .sort((a, b) => b.retailValuation - a.retailValuation)
    .slice(0, 8)
    .map((p) => ({
      productId: p.id,
      sku: p.sku,
      name: p.name,
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      price: p.price,
      costPrice: p.costPrice,
      retailValuation: p.retailValuation,
      costValuation: p.costValuation,
    }));

  // Purchasing summary
  let poCount = 0;
  let totalOrderedValue = 0;
  let receivedPoCount = 0;
  let partialPoCount = 0;
  let openPoCount = 0;
  for (const rawPo of rangePurchaseOrders) {
    const po = rawPo as { total?: number; status?: string };
    if (po.status === 'cancelled') continue;
    poCount += 1;
    totalOrderedValue += Math.max(0, Number(po.total ?? 0) || 0);
    if (po.status === 'received') receivedPoCount += 1;
    else if (po.status === 'partial') partialPoCount += 1;
    else openPoCount += 1;
  }

  // Payroll summary
  const estimatedMonthlyPayroll = activeStaff.reduce(
    (sum, s) => sum + calcStaffMonthlyPayroll(s as { baseSalary?: number; allowance?: number; workDays?: number }),
    0
  );

  return {
    connected: true,
    range,
    fromIso: fromDate ? fromDate.toISOString() : null,
    toIso: now.toISOString(),
    sales: {
      grossRevenue,
      discounts,
      netRevenue,
      ordersCount,
      completedOrdersCount,
      avgOrderValue,
      estimatedCogs,
      estimatedGrossProfit,
      grossMarginPct,
      byChannel,
      byOrderType,
    },
    cashflow: {
      totalIncome,
      totalExpense,
      netCashflow: totalIncome - totalExpense,
      pendingIncome,
      pendingExpense,
      txCount: rangeTxs.length,
      byMethod: (['cash', 'bank_transfer', 'card'] as const).map((method) => ({
        method,
        ...methodMap[method],
      })),
    },
    debts: {
      receivablesTotal,
      receivablesCount,
      payablesTotal,
      payablesCount,
      netDebtPosition: receivablesTotal - payablesTotal,
      topReceivables,
      pendingExpenses: pendingExpenses.map((tx) => {
        const raw = tx as unknown as Record<string, unknown>;
        return {
          id: String(raw._id ?? ''),
          txCode: String(raw.txCode ?? ''),
          category: String(raw.category ?? ''),
          counterparty: String(raw.counterparty ?? ''),
          amount: Math.max(0, Number(raw.amount ?? 0) || 0),
          txDate: formatIsoDate(raw.txDate),
        };
      }),
    },
    inventory: {
      totalSkus: normalizedProducts.length,
      totalUnits,
      retailValuation,
      costValuation,
      potentialProfit: retailValuation - costValuation,
      lowStockCount,
      outOfStockCount,
      byWarehouse,
      topValuationProducts,
    },
    purchasing: {
      poCount,
      totalOrderedValue,
      receivedPoCount,
      partialPoCount,
      openPoCount,
    },
    payroll: {
      activeStaffCount: activeStaff.length,
      estimatedMonthlyPayroll,
    },
    counts: {
      customersTotal,
      stockMovementsInRange,
    },
  };
}
