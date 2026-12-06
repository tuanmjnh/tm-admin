import 'server-only';
import type { Connection } from 'mongoose';
import { getAccountModel } from '@/server/models/Account';
import { getCustomerModel } from '@/server/models/Customer';
import { getFinanceTransactionModel } from '@/server/models/FinanceTransaction';
import { getOrderModel } from '@/server/models/Order';
import { getProductModel } from '@/server/models/Product';
import { getPurchaseOrderModel } from '@/server/models/PurchaseOrder';
import { getRoleModel } from '@/server/models/Role';
import { getStockMovementModel } from '@/server/models/StockMovement';
import { getSupplierModel } from '@/server/models/Supplier';

export interface ReconcileCountersSummary {
  rolesDrifted: number;
  rolesUpdated: number;
  customersDrifted: number;
  customersUpdated: number;
  suppliersDrifted: number;
  suppliersUpdated: number;
  productsDrifted: number;
  productsUpdated: number;
  stockLedgerDrifted: number;
  ordersDrifted: number;
  ordersUpdated: number;
}

function normalizePhone(raw?: string): string {
  return String(raw ?? '').replace(/[^0-9]/g, '');
}

/**
 * Reconciles all R-04 denormalized counters & ledger invariants across:
 * 1. `Role.memberCount` (from active `Account` records)
 * 2. `Customer.totalSpent` & `Customer.totalOrders` (from non-cancelled `Order` records)
 * 3. `Supplier.debtBalance` (from received/partial `PurchaseOrder` inflows minus completed supplier debt payments)
 * 4. `Product.stock` (variable variant sum + non-negative clamp) & `Product.status`, plus `StockMovement` ledger drift diagnostic
 * 5. `Order.paidAmount` & `Order.paymentStatus` consistency on non-cancelled orders
 */
export async function reconcileAllCounters(
  conn: Connection,
  options: { dryRun?: boolean } = {}
): Promise<ReconcileCountersSummary> {
  const dryRun = Boolean(options.dryRun);
  const Account = getAccountModel(conn);
  const Role = getRoleModel(conn);
  const Customer = getCustomerModel(conn);
  const Order = getOrderModel(conn);
  const Supplier = getSupplierModel(conn);
  const PurchaseOrder = getPurchaseOrderModel(conn);
  const FinanceTransaction = getFinanceTransactionModel(conn);
  const Product = getProductModel(conn);
  const StockMovement = getStockMovementModel(conn);

  const [
    accounts,
    roles,
    customers,
    orders,
    suppliers,
    purchaseOrders,
    supplierPayments,
    products,
    movements,
  ] = await Promise.all([
    Account.find({ active: { $ne: false } }).select('role roleCodes').lean(),
    Role.find({ isDeleted: { $ne: true } }).select('_id code memberCount').lean(),
    Customer.find({ isDeleted: { $ne: true } })
      .select('_id customerCode phone email totalSpent totalOrders')
      .lean(),
    Order.find({ status: { $ne: 'cancelled' } })
      .select('_id customerPhone customerEmail total paidAmount paymentStatus')
      .lean(),
    Supplier.find({}).select('_id supplierCode name debtBalance').lean(),
    PurchaseOrder.find({
      isDeleted: { $ne: true },
      status: { $in: ['partial', 'received'] },
    })
      .select('supplierId status total items')
      .lean(),
    FinanceTransaction.find({
      type: 'expense',
      status: 'completed',
      category: 'Thanh toán công nợ NCC',
    })
      .select('referenceCode counterparty amount')
      .lean(),
    Product.find({ isDeleted: { $ne: true } })
      .select('_id productType variants stock status')
      .lean(),
    StockMovement.find({})
      .select('productId movementCode type warehouseId toWarehouseId quantityDelta')
      .lean(),
  ]);

  // 1. Role.memberCount
  const roleCounts = new Map<string, number>();
  for (const acc of accounts) {
    const codes = new Set<string>();
    if (typeof acc.role === 'string' && acc.role.trim()) {
      codes.add(acc.role.trim().toLowerCase());
    }
    if (Array.isArray(acc.roleCodes)) {
      for (const c of acc.roleCodes) {
        if (typeof c === 'string' && c.trim()) {
          codes.add(c.trim().toLowerCase());
        }
      }
    }
    for (const code of codes) {
      roleCounts.set(code, (roleCounts.get(code) ?? 0) + 1);
    }
  }

  let rolesDrifted = 0;
  let rolesUpdated = 0;
  for (const role of roles) {
    const code = String(role.code ?? '').trim().toLowerCase();
    const computed = roleCounts.get(code) ?? 0;
    const current = typeof role.memberCount === 'number' ? role.memberCount : 0;
    if (computed !== current) {
      rolesDrifted += 1;
      if (!dryRun) {
        await Role.updateOne({ _id: role._id }, { $set: { memberCount: computed } });
        rolesUpdated += 1;
      }
    }
  }

  // 2. Customer.totalSpent & Customer.totalOrders + 5. Order payment consistency
  const statsByPhone = new Map<string, { spent: number; count: number }>();
  const statsByEmail = new Map<string, { spent: number; count: number }>();
  let ordersDrifted = 0;
  let ordersUpdated = 0;

  for (const ord of orders) {
    const total =
      typeof ord.total === 'number' && Number.isFinite(ord.total)
        ? Math.max(0, Math.round(ord.total))
        : 0;
    const rawPaid =
      typeof ord.paidAmount === 'number' && Number.isFinite(ord.paidAmount)
        ? Math.max(0, Math.round(ord.paidAmount))
        : 0;

    let expectedPaymentStatus = ord.paymentStatus;
    let expectedPaid = rawPaid;
    if (ord.paymentStatus === 'paid') {
      expectedPaid = total;
    } else if (ord.paymentStatus === 'unpaid' || ord.paymentStatus === 'refunded') {
      expectedPaid = 0;
    } else if (ord.paymentStatus === 'partial') {
      if (total > 0 && rawPaid >= total) {
        expectedPaymentStatus = 'paid';
        expectedPaid = total;
      }
    }

    if (expectedPaid !== rawPaid || expectedPaymentStatus !== ord.paymentStatus) {
      ordersDrifted += 1;
      if (!dryRun) {
        await Order.updateOne(
          { _id: ord._id },
          { $set: { paidAmount: expectedPaid, paymentStatus: expectedPaymentStatus } }
        );
        ordersUpdated += 1;
      }
    }

    const phone = normalizePhone(ord.customerPhone);
    const email = String(ord.customerEmail ?? '').trim().toLowerCase();
    if (phone) {
      const prev = statsByPhone.get(phone) ?? { spent: 0, count: 0 };
      statsByPhone.set(phone, { spent: prev.spent + total, count: prev.count + 1 });
    }
    if (email) {
      const prev = statsByEmail.get(email) ?? { spent: 0, count: 0 };
      statsByEmail.set(email, { spent: prev.spent + total, count: prev.count + 1 });
    }
  }

  let customersDrifted = 0;
  let customersUpdated = 0;
  for (const cust of customers) {
    const phone = normalizePhone(cust.phone);
    const email = String(cust.email ?? '').trim().toLowerCase();
    const matchedStats =
      (phone && statsByPhone.has(phone) ? statsByPhone.get(phone)! : null) ??
      (email && statsByEmail.has(email) ? statsByEmail.get(email)! : { spent: 0, count: 0 });
    const currentSpent = typeof cust.totalSpent === 'number' ? Math.round(cust.totalSpent) : 0;
    const currentOrders = typeof cust.totalOrders === 'number' ? Math.round(cust.totalOrders) : 0;
    if (matchedStats.spent !== currentSpent || matchedStats.count !== currentOrders) {
      customersDrifted += 1;
      if (!dryRun) {
        await Customer.updateOne(
          { _id: cust._id },
          { $set: { totalSpent: matchedStats.spent, totalOrders: matchedStats.count } }
        );
        customersUpdated += 1;
      }
    }
  }

  // 3. Supplier.debtBalance reconciliation (only for suppliers with PO/payment ledger activity)
  const receivedBySupplier = new Map<string, number>();
  for (const po of purchaseOrders) {
    const sid = String(po.supplierId ?? '').trim();
    if (!sid) continue;
    const items = Array.isArray(po.items) ? po.items : [];
    let poValue = 0;
    for (const line of items) {
      const qty = Math.max(0, Number(line.receivedQuantity ?? 0) || 0);
      const cost = Math.max(0, Number(line.unitCost ?? 0) || 0);
      poValue += Math.round(qty * cost);
    }
    if (poValue === 0 && po.status === 'received') {
      poValue = Math.max(0, Math.round(Number(po.total ?? 0) || 0));
    }
    receivedBySupplier.set(sid, (receivedBySupplier.get(sid) ?? 0) + poValue);
  }

  const paidByCode = new Map<string, number>();
  const paidByName = new Map<string, number>();
  for (const tx of supplierPayments) {
    const amt = Math.max(0, Math.round(Number(tx.amount ?? 0) || 0));
    const code = String(tx.referenceCode ?? '').trim().toUpperCase();
    const name = String(tx.counterparty ?? '').trim().toLowerCase();
    if (code) paidByCode.set(code, (paidByCode.get(code) ?? 0) + amt);
    if (name) paidByName.set(name, (paidByName.get(name) ?? 0) + amt);
  }

  let suppliersDrifted = 0;
  let suppliersUpdated = 0;
  for (const sup of suppliers) {
    const supId = String(sup._id);
    const code = String(sup.supplierCode ?? '').trim().toUpperCase();
    const name = String(sup.name ?? '').trim().toLowerCase();
    const hasPo = receivedBySupplier.has(supId);
    const hasPayment = (code && paidByCode.has(code)) || (name && paidByName.has(name));
    if (!hasPo && !hasPayment) continue;

    const totalIn = receivedBySupplier.get(supId) ?? 0;
    const totalOut =
      (code && paidByCode.has(code) ? paidByCode.get(code)! : 0) ||
      (name && paidByName.has(name) ? paidByName.get(name)! : 0);
    const computedDebt = Math.max(0, totalIn - totalOut);
    const currentDebt = Math.max(0, Math.round(Number(sup.debtBalance ?? 0) || 0));
    if (computedDebt !== currentDebt) {
      suppliersDrifted += 1;
      if (!dryRun) {
        await Supplier.updateOne({ _id: sup._id }, { $set: { debtBalance: computedDebt } });
        suppliersUpdated += 1;
      }
    }
  }

  // 4. Product.stock (variable sum + non-negative clamp), status sync & StockMovement ledger check
  const netLedgerByProduct = new Map<string, number>();
  const productsWithLedger = new Set<string>();
  for (const mv of movements) {
    const pid = String(mv.productId ?? '').trim();
    if (!pid) continue;
    productsWithLedger.add(pid);
    const code = String(mv.movementCode ?? '');
    const toWh = String(mv.toWarehouseId ?? '').trim();
    const delta = Number(mv.quantityDelta ?? 0) || 0;
    // Intra-warehouse transfers do not alter total product stock across warehouses
    if (mv.type === 'transfer' && (code.endsWith('-OUT') || code.endsWith('-IN') || toWh)) {
      continue;
    }
    netLedgerByProduct.set(pid, (netLedgerByProduct.get(pid) ?? 0) + delta);
  }

  let productsDrifted = 0;
  let productsUpdated = 0;
  let stockLedgerDrifted = 0;
  for (const prod of products) {
    const rawStock = typeof prod.stock === 'number' && Number.isFinite(prod.stock) ? Math.round(prod.stock) : 0;
    let targetStock = Math.max(0, rawStock);
    if (prod.productType === 'variable' && Array.isArray(prod.variants) && prod.variants.length > 0) {
      targetStock = prod.variants.reduce(
        (sum, v) => sum + Math.max(0, Math.round(Number(v.stock ?? 0) || 0)),
        0
      );
    }

    let targetStatus = prod.status;
    if (targetStock <= 0 && prod.status === 'active') {
      targetStatus = 'out_of_stock';
    } else if (targetStock > 0 && prod.status === 'out_of_stock') {
      targetStatus = 'active';
    }

    if (targetStock !== rawStock || targetStatus !== prod.status) {
      productsDrifted += 1;
      if (!dryRun) {
        await Product.updateOne(
          { _id: prod._id },
          { $set: { stock: targetStock, status: targetStatus } }
        );
        productsUpdated += 1;
      }
    }

    const pid = String(prod._id);
    if (productsWithLedger.has(pid)) {
      const ledgerNet = netLedgerByProduct.get(pid) ?? 0;
      if (ledgerNet !== targetStock) {
        stockLedgerDrifted += 1;
      }
    }
  }

  return {
    rolesDrifted,
    rolesUpdated,
    customersDrifted,
    customersUpdated,
    suppliersDrifted,
    suppliersUpdated,
    productsDrifted,
    productsUpdated,
    stockLedgerDrifted,
    ordersDrifted,
    ordersUpdated,
  };
}
