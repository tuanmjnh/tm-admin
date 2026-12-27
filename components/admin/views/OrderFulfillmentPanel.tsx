'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Loader2,
  MapPin,
  Package,
  PackagePlus,
  Plus,
  RefreshCw,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { SHIPPING_CARRIER_PRESETS } from '@/lib/shippingCarriers';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import {
  formatVnd,
  type DeliveryDispatchItem,
  type OrderFulfillmentReport,
  type OrderItem,
  type OrderType,
  type ProductItem,
  type PurchaseOrderItem,
  type ShipmentItem,
  type SupplierItem,
  type WarehouseItem,
} from '../types';
import { PurchaseOrderReceiveModal } from './purchasing/PurchaseOrderReceiveModal';

interface OrderFulfillmentPanelProps {
  order: OrderItem;
  dbConnected: boolean;
  suppliers?: SupplierItem[];
  products?: ProductItem[];
  warehouses?: WarehouseItem[];
  onProductsUpdated?: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  onOrderUpdated: (updated: OrderItem) => void;
  onOpenShipping?: () => void;
  showToast: (msg: string) => void;
}

function ProgressRow({
  label,
  pct,
  meta,
  tone,
}: {
  label: string;
  pct: number;
  meta: string;
  tone: 'indigo' | 'sky' | 'emerald';
}) {
  const safePct = Math.min(100, Math.max(0, pct));
  const barClass =
    tone === 'emerald'
      ? 'bg-emerald-500'
      : tone === 'sky'
        ? 'bg-sky-500'
        : 'bg-indigo-500';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-300">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200">
          {meta} · <span className="font-medium">{safePct}%</span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-white/10">
        <div
          className={cn('h-full rounded-full transition-all duration-300', barClass)}
          style={{ width: `${safePct}%` }}
        />
      </div>
    </div>
  );
}

export function OrderFulfillmentPanel({
  order,
  dbConnected,
  suppliers = [],
  products = [],
  warehouses = [],
  onProductsUpdated,
  onOrderUpdated,
  onOpenShipping,
  showToast,
}: OrderFulfillmentPanelProps) {
  const { locale, t } = useI18n();
  const [report, setReport] = useState<OrderFulfillmentReport | null>(null);
  const [loading, setLoading] = useState(false);

  // In-place PO batch receiving
  const [receivePoTarget, setReceivePoTarget] = useState<PurchaseOrderItem | null>(null);

  // Inline tender metadata editing
  const [editingTender, setEditingTender] = useState(false);
  const [savingTender, setSavingTender] = useState(false);
  const [draftOrderType, setDraftOrderType] = useState<OrderType>(order.orderType ?? 'retail');
  const [draftPackageCode, setDraftPackageCode] = useState(order.packageCode ?? '');
  const [draftInvestorName, setDraftInvestorName] = useState(order.investorName ?? '');
  const [draftReceivingUnit, setDraftReceivingUnit] = useState(order.receivingUnit ?? '');
  const [draftDueDate, setDraftDueDate] = useState(order.dueDate ?? '');
  const [draftVatRate, setDraftVatRate] = useState<number>(order.vatRate ?? 0);

  // Quick Create Linked PO
  const [showQuickPo, setShowQuickPo] = useState(false);
  const [creatingPo, setCreatingPo] = useState(false);
  const [quickPoSupplierId, setQuickPoSupplierId] = useState(suppliers[0]?.id ?? '');
  const [quickPoSupplierName, setQuickPoSupplierName] = useState(suppliers[0]?.name ?? '');
  const [quickPoExpectedDate, setQuickPoExpectedDate] = useState('');
  const [quickPoNote, setQuickPoNote] = useState('');
  const [quickPoLines, setQuickPoLines] = useState<
    Array<{ checked: boolean; quantity: number; unitCost: number }>
  >([]);

  // Quick Create Delivery Stop
  const [showQuickStop, setShowQuickStop] = useState(false);
  const [creatingStop, setCreatingStop] = useState(false);
  const [stopDestName, setStopDestName] = useState('');
  const [stopArea, setStopArea] = useState('');
  const [stopRecipient, setStopRecipient] = useState('');
  const [stopPhone, setStopPhone] = useState('');
  const [stopScheduledDate, setStopScheduledDate] = useState('');
  const [stopDeliveryMode, setStopDeliveryMode] = useState<'internal' | 'hired_vehicle' | 'carrier'>('internal');
  const [stopCarrierCode, setStopCarrierCode] = useState('ghn');
  const [stopTrackingNumber, setStopTrackingNumber] = useState('');
  const [stopShippingFee, setStopShippingFee] = useState('0');
  const [stopFeePayer, setStopFeePayer] = useState<'shop' | 'customer'>('shop');
  const [stopFeeNote, setStopFeeNote] = useState('');
  const [quickStopLines, setQuickStopLines] = useState<
    Array<{
      key: string;
      productId: string;
      sku: string;
      variantSku: string;
      productName: string;
      maxQty: number;
      checked: boolean;
      quantity: number;
    }>
  >([]);

  useEffect(() => {
    setDraftOrderType(order.orderType ?? 'retail');
    setDraftPackageCode(order.packageCode ?? '');
    setDraftInvestorName(order.investorName ?? '');
    setDraftReceivingUnit(order.receivingUnit ?? '');
    setDraftDueDate(order.dueDate ?? '');
    setDraftVatRate(order.vatRate ?? 0);
    setEditingTender(false);
    setShowQuickPo(false);
    setShowQuickStop(false);
    setStopDestName(order.receivingUnit || order.customerName || '');
    setStopRecipient(order.customerName || '');
    setStopPhone(order.customerPhone || '');
    setStopScheduledDate(order.dueDate || '');
    setStopDeliveryMode('internal');
    setStopCarrierCode('ghn');
    setStopTrackingNumber('');
    setStopShippingFee('0');
    setStopFeePayer('shop');
    setStopFeeNote('');
    setQuickPoLines([]);
    setQuickStopLines([]);
  }, [order]);

  const initQuickPoLines = () => {
    setQuickPoLines(
      order.items.map((line) => {
        const prod = line.productId
          ? products.find((p) => p.id === line.productId)
          : undefined;
        const unitCost =
          prod && typeof prod.costPrice === 'number' && prod.costPrice > 0
            ? Math.round(prod.costPrice)
            : Math.round(line.unitPrice * 0.7);
        return {
          checked: true,
          quantity: line.quantity,
          unitCost,
        };
      })
    );
  };

  const initQuickStopLines = () => {
    const allocationList = report?.allocation ?? [];
    if (allocationList.length > 0) {
      setQuickStopLines(
        allocationList
          .filter((a) => a.remainingQty > 0)
          .map((a) => ({
            key: a.key,
            productId: a.productId,
            sku: a.sku,
            variantSku: a.variantSku ?? '',
            productName: a.productName,
            maxQty: a.remainingQty,
            checked: true,
            quantity: a.remainingQty,
          }))
      );
      return;
    }
    setQuickStopLines(
      order.items.map((l, idx) => ({
        key: `${l.productId || l.sku}|${l.variantSku || ''}|${idx}`,
        productId: l.productId,
        sku: l.sku,
        variantSku: l.variantSku ?? '',
        productName: l.productName,
        maxQty: l.quantity,
        checked: true,
        quantity: l.quantity,
      }))
    );
  };

  useEffect(() => {
    if (!quickPoSupplierId && suppliers.length > 0) {
      setQuickPoSupplierId(suppliers[0].id);
      setQuickPoSupplierName(suppliers[0].name);
    }
  }, [suppliers, quickPoSupplierId]);

  const loadFulfillment = useCallback(async () => {
    if (!dbConnected || !order.id) return;
    setLoading(true);
    try {
      const res = await apiFetch(`/api/orders/${encodeURIComponent(order.id)}/fulfillment`);
      if (!res.ok) {
        setReport(null);
        return;
      }
      const data = (await res.json()) as OrderFulfillmentReport;
      if (data?.connected) {
        setReport(data);
      }
    } catch {
      showToast(t('orderFulfillmentToastLoadFailed'));
    } finally {
      setLoading(false);
    }
  }, [dbConnected, order.id, showToast, t]);

  useEffect(() => {
    void loadFulfillment();
  }, [loadFulfillment]);

  const orderTypeLabel: Record<OrderType, string> = {
    retail: t('orderTypeRetail'),
    wholesale: t('orderTypeWholesale'),
    project_tender: t('orderTypeProjectTender'),
  };

  const poStatusLabel: Record<PurchaseOrderItem['status'], { text: string; cls: string }> = {
    draft: { text: t('poStatusDraft'), cls: 'text-slate-500 dark:text-slate-400' },
    ordered: { text: t('poStatusOrdered'), cls: 'text-amber-600 dark:text-amber-400' },
    partial: { text: t('poStatusPartial'), cls: 'text-indigo-600 dark:text-indigo-400' },
    received: { text: t('poStatusReceived'), cls: 'text-emerald-600 dark:text-emerald-400' },
    cancelled: { text: t('poStatusCancelled'), cls: 'text-slate-400' },
  };

  const stopStatusLabel: Record<DeliveryDispatchItem['status'], { text: string; cls: string }> = {
    unscheduled: { text: t('dispatchStatusUnscheduled'), cls: 'text-slate-500 dark:text-slate-400' },
    scheduled: { text: t('dispatchStatusScheduled'), cls: 'text-indigo-600 dark:text-indigo-400' },
    in_transit: { text: t('dispatchStatusInTransit'), cls: 'text-sky-600 dark:text-sky-400' },
    delivered: { text: t('dispatchStatusDelivered'), cls: 'text-emerald-600 dark:text-emerald-400' },
    rescheduled: { text: t('dispatchStatusRescheduled'), cls: 'text-amber-600 dark:text-amber-400' },
    accepted: { text: t('dispatchStatusAccepted'), cls: 'text-emerald-600 dark:text-emerald-400' },
    cancelled: { text: t('dispatchStatusCancelled'), cls: 'text-slate-400' },
  };

  const shipmentStatusLabel: Record<ShipmentItem['status'], { text: string; cls: string }> = {
    draft: { text: t('shippingStatusDraft'), cls: 'text-slate-500 dark:text-slate-400' },
    ready_to_pick: { text: t('shippingStatusReady'), cls: 'text-slate-600 dark:text-slate-300' },
    picking: { text: t('shippingStatusPicking'), cls: 'text-indigo-600 dark:text-indigo-400' },
    picked: { text: t('shippingStatusPicked'), cls: 'text-sky-600 dark:text-sky-400' },
    delivering: { text: t('shippingStatusDelivering'), cls: 'text-sky-600 dark:text-sky-400' },
    delivered: { text: t('shippingStatusDelivered'), cls: 'text-emerald-600 dark:text-emerald-400' },
    delivery_failed: { text: t('shippingStatusFailed'), cls: 'text-rose-600 dark:text-rose-400' },
    returning: { text: t('shippingStatusReturning'), cls: 'text-amber-600 dark:text-amber-400' },
    returned: { text: t('shippingStatusReturned'), cls: 'text-slate-500 dark:text-slate-400' },
    cancelled: { text: t('shippingStatusCancelled'), cls: 'text-slate-400' },
  };

  const handleSaveTender = async () => {
    if (!dbConnected || savingTender) return;
    setSavingTender(true);
    try {
      const payload = {
        orderType: draftOrderType,
        packageCode: draftPackageCode.trim(),
        investorName: draftInvestorName.trim(),
        receivingUnit: draftReceivingUnit.trim(),
        dueDate: draftDueDate.trim(),
        vatRate: Math.max(0, Math.min(100, Number(draftVatRate) || 0)),
      };
      const res = await apiFetch(`/api/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        showToast(t('orderFulfillmentToastLoadFailed'));
        return;
      }
      const data = await res.json();
      if (data?.item) {
        onOrderUpdated(data.item as OrderItem);
      } else {
        onOrderUpdated({ ...order, ...payload });
      }
      setEditingTender(false);
      showToast(t('orderFulfillmentToastTenderSaved'));
      void loadFulfillment();
    } finally {
      setSavingTender(false);
    }
  };

  const handleQuickCreatePo = async () => {
    if (!dbConnected || creatingPo || order.items.length === 0) return;
    const matched = suppliers.find((s) => s.id === quickPoSupplierId);
    const supName = (matched?.name ?? quickPoSupplierName).trim();
    if (!supName) return;

    const selectedPoItems = order.items
      .map((line, idx) => {
        const draft = quickPoLines[idx];
        const checked = draft ? draft.checked : true;
        const quantity = Math.max(0, Math.round(draft?.quantity ?? line.quantity));
        const unitCost = Math.max(0, Math.round(draft?.unitCost ?? line.unitPrice * 0.7));
        if (!checked || quantity <= 0) return null;
        return {
          productId: line.productId,
          sku: line.sku,
          variantSku: line.variantSku ?? '',
          productName: line.productName,
          quantity,
          unitCost,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (selectedPoItems.length === 0) {
      showToast(t('orderFulfillmentPickAtLeastOne'));
      return;
    }

    setCreatingPo(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const res = await apiFetch('/api/purchasing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supplierId: matched?.id ?? '',
          supplierName: supName,
          linkedOrderId: order.id,
          linkedOrderCode: order.orderCode,
          packageCode: order.packageCode ?? '',
          orderedDate: todayIso,
          expectedDeliveryDate: quickPoExpectedDate.trim(),
          status: 'ordered',
          note:
            quickPoNote.trim() ||
            `${order.orderCode}${order.packageCode ? ` · ${order.packageCode}` : ''}`,
          items: selectedPoItems,
        }),
      });
      if (res.ok) {
        showToast(t('orderFulfillmentToastPoCreated'));
        setShowQuickPo(false);
        setQuickPoNote('');
        setQuickPoExpectedDate('');
        setQuickPoLines([]);
        void loadFulfillment();
      }
    } finally {
      setCreatingPo(false);
    }
  };

  const handleQuickCreateStop = async () => {
    if (!dbConnected || creatingStop || !stopDestName.trim()) return;
    const itemsToDispatch = quickStopLines
      .filter((row) => row.checked && row.quantity > 0)
      .map((row) => ({
        productId: row.productId,
        sku: row.sku,
        variantSku: row.variantSku,
        productName: row.productName,
        quantity: Math.min(Math.max(1, Math.round(row.quantity)), Math.max(1, row.maxQty)),
      }));

    if (itemsToDispatch.length === 0) {
      showToast(t('orderFulfillmentPickAtLeastOne'));
      return;
    }

    setCreatingStop(true);
    try {
      const res = await apiFetch('/api/shipping/dispatches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          orderCode: order.orderCode,
          packageCode: order.packageCode ?? '',
          investorName: order.investorName ?? '',
          area: stopArea.trim(),
          destinationName: stopDestName.trim(),
          recipientName: stopRecipient.trim(),
          recipientPhone: stopPhone.trim(),
          scheduledDate: stopScheduledDate.trim(),
          deliveryMode: stopDeliveryMode,
          carrierCode: stopDeliveryMode === 'carrier' ? stopCarrierCode : 'internal',
          carrierName:
            stopDeliveryMode === 'carrier'
              ? SHIPPING_CARRIER_PRESETS.find((c) => c.code === stopCarrierCode)?.shortLabel ||
                stopCarrierCode.toUpperCase()
              : stopDeliveryMode === 'hired_vehicle'
                ? t('dispatchModeHired')
                : t('dispatchModeInternal'),
          trackingNumber: stopDeliveryMode === 'carrier' ? stopTrackingNumber.trim() : '',
          shippingFee: Math.max(0, Math.round(Number(stopShippingFee) || 0)),
          feePayer: stopFeePayer,
          feeNote: stopFeeNote.trim(),
          items: itemsToDispatch,
        }),
      });
      if (res.ok) {
        showToast(t('orderFulfillmentToastStopCreated'));
        setShowQuickStop(false);
        setStopDeliveryMode('internal');
        setStopTrackingNumber('');
        setStopShippingFee('0');
        setStopFeeNote('');
        setQuickStopLines([]);
        void loadFulfillment();
      }
    } finally {
      setCreatingStop(false);
    }
  };

  const hasTenderMetadata =
    order.orderType === 'project_tender' ||
    Boolean(order.packageCode || order.investorName || order.receivingUnit || order.dueDate) ||
    (order.vatRate ?? 0) > 0;

  return (
    <div className="space-y-4">
      {/* Tender / Project Metadata Card */}
      <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
            <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
            <span>{t('orderTenderSectionTitle')}</span>
            <span className="rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[11px] font-normal text-indigo-600 dark:text-indigo-300">
              {orderTypeLabel[order.orderType ?? 'retail']}
            </span>
          </div>
          {dbConnected && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditingTender((v) => !v)}
              className="h-7 rounded-md px-2 text-xs font-normal"
            >
              <Edit3 className="h-3 w-3" />
              <span>{t('orderFulfillmentEditTenderBtn')}</span>
            </Button>
          )}
        </div>

        {editingTender ? (
          <div className="mt-3 space-y-2.5 border-t border-[var(--tm-hairline)] pt-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('orderTypeLabel')}
                </span>
                <AppSelect
                  value={draftOrderType}
                  onValueChange={(v) => setDraftOrderType(v as OrderType)}
                  className="mt-1 h-8 text-xs"
                >
                  <option value="retail">{t('orderTypeRetail')}</option>
                  <option value="wholesale">{t('orderTypeWholesale')}</option>
                  <option value="project_tender">{t('orderTypeProjectTender')}</option>
                </AppSelect>
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('orderFieldPackageCode')}
                </span>
                <AppInput
                  value={draftPackageCode}
                  onChange={(e) => setDraftPackageCode(e.target.value)}
                  placeholder={t('orderFieldPackageCodePlaceholder')}
                  className="mt-1 h-8 font-mono text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('orderFieldInvestor')}
                </span>
                <AppInput
                  value={draftInvestorName}
                  onChange={(e) => setDraftInvestorName(e.target.value)}
                  placeholder={t('orderFieldInvestorPlaceholder')}
                  className="mt-1 h-8 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('orderFieldReceivingUnit')}
                </span>
                <AppInput
                  value={draftReceivingUnit}
                  onChange={(e) => setDraftReceivingUnit(e.target.value)}
                  placeholder={t('orderFieldReceivingUnitPlaceholder')}
                  className="mt-1 h-8 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('orderFieldDueDate')}
                </span>
                <AppInput
                  type="date"
                  value={draftDueDate}
                  onChange={(e) => setDraftDueDate(e.target.value)}
                  className="mt-1 h-8 font-mono text-xs"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('orderFieldVatRate')}
                </span>
                <AppInput
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={draftVatRate}
                  onChange={(e) => setDraftVatRate(Number(e.target.value) || 0)}
                  className="mt-1 h-8 font-mono text-xs tabular-nums"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingTender(false)}
                className="h-8 rounded-md font-normal"
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={savingTender}
                onClick={() => void handleSaveTender()}
                className="h-8 rounded-md font-normal"
              >
                {savingTender && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{t('orderFulfillmentSaveTenderBtn')}</span>
              </Button>
            </div>
          </div>
        ) : hasTenderMetadata ? (
          <div className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-1.5 border-t border-[var(--tm-hairline)] pt-2.5 sm:grid-cols-2">
            {order.packageCode && (
              <div>
                <span className="text-slate-500 dark:text-slate-400">
                  {t('orderFieldPackageCode')}:{' '}
                </span>
                <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                  {order.packageCode}
                </span>
              </div>
            )}
            {order.dueDate && (
              <div className="flex items-center gap-1">
                <Calendar className="h-3 w-3 text-slate-400" />
                <span className="text-slate-500 dark:text-slate-400">
                  {t('orderFieldDueDate')}:{' '}
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {order.dueDate}
                </span>
              </div>
            )}
            {order.investorName && (
              <div className="sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('orderFieldInvestor')}:{' '}
                </span>
                <span className="text-slate-900 dark:text-slate-100">{order.investorName}</span>
              </div>
            )}
            {order.receivingUnit && (
              <div className="sm:col-span-2">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('orderFieldReceivingUnit')}:{' '}
                </span>
                <span className="text-slate-900 dark:text-slate-100">{order.receivingUnit}</span>
              </div>
            )}
            {(order.vatRate ?? 0) > 0 && (
              <div>
                <span className="text-slate-500 dark:text-slate-400">
                  {t('orderFieldVatRate')}:{' '}
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {order.vatRate}%
                </span>
              </div>
            )}
          </div>
        ) : null}
      </div>

      {/* Unified Procurement & Delivery Progress */}
      {dbConnected && (
        <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-100">
              <Truck className="h-3.5 w-3.5 text-sky-500" />
              <span>{t('orderFulfillmentTitle')}</span>
            </div>
            <div className="flex items-center gap-1">
              {onOpenShipping && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onOpenShipping}
                  className="h-7 rounded-md px-2 text-xs font-normal text-indigo-600 dark:text-indigo-400"
                >
                  <span>{t('orderFulfillmentOpenDispatchBtn')}</span>
                  <ExternalLink className="h-3 w-3" />
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={loading}
                onClick={() => void loadFulfillment()}
                aria-label={t('orderFulfillmentRefresh')}
                className="h-7 w-7 rounded-md p-0 font-normal"
              >
                <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              </Button>
            </div>
          </div>

          {loading && !report ? (
            <div className="flex items-center justify-center py-6 text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
          ) : report ? (
            <div className="space-y-4">
              {/* 3-Stage Progress Bars */}
              <div className="space-y-2.5">
                <ProgressRow
                  label={t('orderFulfillmentProcurement')}
                  pct={report.totals.procurementPct}
                  meta={`${report.totals.totalReceivedQty}/${report.totals.totalOrderedQty} (${report.totals.poCount} PO)`}
                  tone="indigo"
                />
                <ProgressRow
                  label={t('orderFulfillmentDispatch')}
                  pct={report.totals.dispatchPct}
                  meta={`${report.totals.totalAllocatedQty}/${report.totals.totalOrderedQty} (${report.totals.stopCount} ${t('dispatchStopsUnit')})`}
                  tone="sky"
                />
                <ProgressRow
                  label={t('orderFulfillmentDelivery')}
                  pct={report.totals.deliveryPct}
                  meta={`${report.totals.totalDeliveredQty}/${report.totals.totalOrderedQty} (${report.totals.completedStopCount}/${report.totals.stopCount})`}
                  tone="emerald"
                />
              </div>

              {/* Estimated Cost, Gross Margin & Total Shipping Cost */}
              {(report.totals.poCount > 0 || (report.totals.totalShippingCost ?? 0) > 0) && (
                <div className="grid grid-cols-2 gap-2.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5 sm:grid-cols-3">
                  {report.totals.poCount > 0 && (
                    <>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('orderFulfillmentCost')}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                          {formatVnd(report.totals.estimatedCost, locale)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('orderFulfillmentMargin')}
                        </p>
                        <p
                          className={cn(
                            'mt-0.5 font-mono text-xs font-medium tabular-nums',
                            report.totals.estimatedGrossMargin >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          )}
                        >
                          {formatVnd(report.totals.estimatedGrossMargin, locale)}
                        </p>
                      </div>
                    </>
                  )}
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t('orderFulfillmentShippingCost')}
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(report.totals.totalShippingCost ?? 0, locale)}
                    </p>
                  </div>
                </div>
              )}

              {/* Per-Item Allocation Breakdown */}
              {report.allocation.length > 0 && (
                <div className="space-y-1.5">
                  <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <Package className="h-3 w-3" />
                    <span>{t('orderFulfillmentAllocationTitle')}</span>
                  </p>
                  <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                    {report.allocation.map((item) => (
                      <div
                        key={item.key}
                        className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 text-[11px]"
                      >
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                            {item.productName}
                          </span>
                          {item.variantSku && (
                            <span className="rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                              {item.variantSku}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <span>
                            {t('orderFulfillmentAllocatedShort')}: {item.allocatedQty}/{item.orderedQty}
                          </span>
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {t('orderFulfillmentDeliveredShort')}: {item.deliveredQty}
                          </span>
                          {item.remainingQty > 0 && (
                            <span className="text-amber-600 dark:text-amber-400">
                              {t('orderFulfillmentRemainingShort')}: {item.remainingQty}
                            </span>
                          )}
                          {(item.undeliveredQty ?? 0) > 0 &&
                            item.undeliveredQty !== item.remainingQty && (
                              <span className="text-slate-500 dark:text-slate-400">
                                {t('orderFulfillmentUndeliveredShort')}: {item.undeliveredQty}
                              </span>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Linked Purchase Orders */}
              <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <ShoppingCart className="h-3.5 w-3.5 text-indigo-500" />
                    <span>
                      {t('orderFulfillmentLinkedPos')} ({report.purchaseOrders.length})
                    </span>
                  </span>
                  {order.status !== 'cancelled' && order.items.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowQuickPo((prev) => {
                          if (!prev) initQuickPoLines();
                          return !prev;
                        });
                      }}
                      className="h-7 rounded-md px-2 text-xs font-normal"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t('orderFulfillmentQuickCreatePo')}</span>
                    </Button>
                  )}
                </div>

                {showQuickPo && (
                  <div className="space-y-2 rounded-md border border-indigo-500/25 bg-indigo-500/[0.04] p-2.5 dark:bg-indigo-500/[0.08]">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {suppliers.length > 0 ? (
                        <label className="block">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t('fieldSupplier')}
                          </span>
                          <AppSelect
                            value={quickPoSupplierId}
                            onValueChange={(v) => {
                              setQuickPoSupplierId(v);
                              const found = suppliers.find((s) => s.id === v);
                              if (found) setQuickPoSupplierName(found.name);
                            }}
                            className="mt-1 h-8 text-xs"
                          >
                            {suppliers.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </AppSelect>
                        </label>
                      ) : (
                        <label className="block">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {t('fieldSupplier')}
                          </span>
                          <AppInput
                            value={quickPoSupplierName}
                            onChange={(e) => setQuickPoSupplierName(e.target.value)}
                            className="mt-1 h-8 text-xs"
                          />
                        </label>
                      )}
                      <label className="block">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {t('poFieldExpectedDelivery')}
                        </span>
                        <AppInput
                          type="date"
                          value={quickPoExpectedDate}
                          onChange={(e) => setQuickPoExpectedDate(e.target.value)}
                          className="mt-1 h-8 font-mono text-xs"
                        />
                      </label>
                    </div>
                    <AppInput
                      value={quickPoNote}
                      onChange={(e) => setQuickPoNote(e.target.value)}
                      placeholder={t('fieldOrderNote')}
                      className="h-8 text-xs"
                    />
                    <div className="space-y-1.5 rounded-md border border-[var(--tm-hairline)] bg-white/80 p-2 dark:bg-black/20">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                        <span>{t('orderFulfillmentPickLinesHint')}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setQuickPoLines((prev) => prev.map((r) => ({ ...r, checked: true })))
                            }
                            className="text-indigo-600 hover:underline dark:text-indigo-400"
                          >
                            {t('orderFulfillmentSelectAll')}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setQuickPoLines((prev) => prev.map((r) => ({ ...r, checked: false })))
                            }
                            className="text-slate-500 hover:underline dark:text-slate-400"
                          >
                            {t('orderFulfillmentClearAll')}
                          </button>
                        </div>
                      </div>
                      <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                        {order.items.map((line, idx) => {
                          const draft = quickPoLines[idx] ?? {
                            checked: true,
                            quantity: line.quantity,
                            unitCost: Math.round(line.unitPrice * 0.7),
                          };
                          return (
                            <div
                              key={`${line.productId || line.sku}-${line.variantSku || ''}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--tm-surface-subtle)] px-2 py-1.5 text-[11px]"
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={draft.checked}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setQuickPoLines((prev) => {
                                      const next = prev.length
                                        ? [...prev]
                                        : order.items.map((l) => ({
                                            checked: true,
                                            quantity: l.quantity,
                                            unitCost: Math.round(l.unitPrice * 0.7),
                                          }));
                                      next[idx] = { ...next[idx], checked };
                                      return next;
                                    });
                                  }}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                                />
                                <div className="min-w-0">
                                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                                    {line.productName}
                                  </span>
                                  {line.variantSku && (
                                    <span className="ml-1.5 rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                                      {line.variantSku}
                                    </span>
                                  )}
                                </div>
                              </label>
                              <div className="flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
                                <AppInput
                                  type="number"
                                  min={1}
                                  disabled={!draft.checked}
                                  value={draft.quantity}
                                  onChange={(e) => {
                                    const quantity = Math.max(
                                      1,
                                      Math.round(Number(e.target.value) || 1)
                                    );
                                    setQuickPoLines((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, quantity } : r))
                                    );
                                  }}
                                  className="h-6 w-14 px-1.5 text-right text-[11px]"
                                />
                                <AppInput
                                  type="number"
                                  min={0}
                                  disabled={!draft.checked}
                                  value={draft.unitCost}
                                  onChange={(e) => {
                                    const unitCost = Math.max(
                                      0,
                                      Math.round(Number(e.target.value) || 0)
                                    );
                                    setQuickPoLines((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, unitCost } : r))
                                    );
                                  }}
                                  placeholder={t('orderFulfillmentUnitCostShort')}
                                  className="h-6 w-24 px-1.5 text-right text-[11px]"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowQuickPo(false)}
                        className="h-7 rounded-md font-normal"
                      >
                        {t('cancel')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={creatingPo || (!quickPoSupplierId && !quickPoSupplierName.trim())}
                        onClick={() => void handleQuickCreatePo()}
                        className="h-7 rounded-md font-normal"
                      >
                        {creatingPo && <Loader2 className="h-3 w-3 animate-spin" />}
                        <span>{t('actionCreatePO')}</span>
                      </Button>
                    </div>
                  </div>
                )}

                {report.purchaseOrders.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('orderFulfillmentEmptyPos')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                    {report.purchaseOrders.map((po) => {
                      const st = poStatusLabel[po.status] ?? poStatusLabel.draft;
                      const canReceiveBatch =
                        po.status === 'draft' || po.status === 'ordered' || po.status === 'partial';
                      const orderedQty = po.items.reduce((s, l) => s + l.quantity, 0);
                      const receivedQty = po.items.reduce(
                        (s, l) =>
                          s + (po.status === 'received' ? l.quantity : (l.receivedQuantity ?? 0)),
                        0
                      );
                      return (
                        <div
                          key={po.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                                {po.poCode}
                              </span>
                              <span className={cn('font-medium', st.cls)}>{st.text}</span>
                              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                {receivedQty}/{orderedQty}
                              </span>
                            </div>
                            <p className="truncate text-slate-600 dark:text-slate-300">
                              {po.supplierName}
                              {po.expectedDeliveryDate ? ` · ${po.expectedDeliveryDate}` : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                              {formatVnd(po.total, locale)}
                            </span>
                            {canReceiveBatch && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setReceivePoTarget(po)}
                                className="h-7 gap-1 rounded-md px-2 text-[11px] font-normal"
                              >
                                <PackagePlus className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                <span>{t('orderFulfillmentReceiveBatchBtn')}</span>
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* In-House Multi-Stop Dispatches */}
              <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                    <span>
                      {t('orderFulfillmentStops')} ({report.dispatches.length})
                    </span>
                  </span>
                  {order.status !== 'cancelled' && order.items.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setShowQuickStop((prev) => {
                          if (!prev) initQuickStopLines();
                          return !prev;
                        });
                      }}
                      className="h-7 rounded-md px-2 text-xs font-normal"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t('orderFulfillmentQuickCreateStop')}</span>
                    </Button>
                  )}
                </div>

                {showQuickStop && (
                  <div className="space-y-2 rounded-md border border-emerald-500/25 bg-emerald-500/[0.04] p-2.5 dark:bg-emerald-500/[0.08]">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <AppInput
                        value={stopDestName}
                        onChange={(e) => setStopDestName(e.target.value)}
                        placeholder={t('dispatchFieldDestination')}
                        className="h-8 text-xs"
                      />
                      <AppInput
                        value={stopArea}
                        onChange={(e) => setStopArea(e.target.value)}
                        placeholder={t('dispatchFieldArea')}
                        className="h-8 text-xs"
                      />
                      <AppInput
                        value={stopRecipient}
                        onChange={(e) => setStopRecipient(e.target.value)}
                        placeholder={t('dispatchFieldRecipient')}
                        className="h-8 text-xs"
                      />
                      <AppInput
                        value={stopPhone}
                        onChange={(e) => setStopPhone(e.target.value)}
                        placeholder={t('dispatchFieldRecipientPhone')}
                        className="h-8 font-mono text-xs"
                      />
                    </div>
                    <div className="space-y-2 rounded-md border border-[var(--tm-hairline)] bg-white/75 p-2 dark:bg-black/20">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { key: 'internal', label: t('dispatchModeInternal') },
                            { key: 'hired_vehicle', label: t('dispatchModeHired') },
                            { key: 'carrier', label: t('dispatchModeCarrier') },
                          ] as const
                        ).map((opt) => (
                          <Button
                            key={opt.key}
                            type="button"
                            size="sm"
                            variant={stopDeliveryMode === opt.key ? 'default' : 'outline'}
                            onClick={() => setStopDeliveryMode(opt.key)}
                            className="h-6 rounded-md px-2 text-[11px] font-normal"
                          >
                            {opt.label}
                          </Button>
                        ))}
                      </div>
                      {stopDeliveryMode === 'carrier' && (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <AppSelect
                            value={stopCarrierCode}
                            onValueChange={(val) => {
                              setStopCarrierCode(val);
                              const preset = SHIPPING_CARRIER_PRESETS.find((c) => c.code === val);
                              if (preset && Number(stopShippingFee) === 0 && preset.rateCard.baseFee > 0) {
                                setStopShippingFee(String(preset.rateCard.baseFee));
                              }
                            }}
                            className="h-7 text-xs"
                          >
                            {SHIPPING_CARRIER_PRESETS.filter((c) => !c.isInternal).map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.title}
                              </option>
                            ))}
                          </AppSelect>
                          <AppInput
                            value={stopTrackingNumber}
                            onChange={(e) => setStopTrackingNumber(e.target.value)}
                            placeholder={t('dispatchTrackingNumber')}
                            className="h-7 font-mono text-xs"
                          />
                        </div>
                      )}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <div className="flex items-center gap-1">
                          <AppInput
                            type="number"
                            min={0}
                            step={1000}
                            value={stopShippingFee}
                            onChange={(e) => setStopShippingFee(e.target.value)}
                            placeholder={t('dispatchShippingFee')}
                            className="h-7 flex-1 font-mono text-xs tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => setStopShippingFee('0')}
                            className="shrink-0 text-[10px] text-emerald-600 hover:underline dark:text-emerald-400"
                          >
                            0đ
                          </button>
                        </div>
                        <AppSelect
                          value={stopFeePayer}
                          onValueChange={(v) => setStopFeePayer(v as 'shop' | 'customer')}
                          className="h-7 text-xs"
                        >
                          <option value="shop">{t('dispatchFeePayerShop')}</option>
                          <option value="customer">{t('dispatchFeePayerCustomer')}</option>
                        </AppSelect>
                        <AppInput
                          value={stopFeeNote}
                          onChange={(e) => setStopFeeNote(e.target.value)}
                          placeholder={t('dispatchFeeNote')}
                          className="h-7 text-xs"
                        />
                      </div>
                    </div>
                    {quickStopLines.length > 0 && (
                      <div className="space-y-1.5 rounded-md border border-[var(--tm-hairline)] bg-white/80 p-2 dark:bg-black/20">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                          <span>{t('orderFulfillmentPickLinesHint')}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setQuickStopLines((prev) =>
                                  prev.map((r) => ({ ...r, checked: true }))
                                )
                              }
                              className="text-emerald-600 hover:underline dark:text-emerald-400"
                            >
                              {t('orderFulfillmentSelectAll')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setQuickStopLines((prev) =>
                                  prev.map((r) => ({ ...r, checked: false }))
                                )
                              }
                              className="text-slate-500 hover:underline dark:text-slate-400"
                            >
                              {t('orderFulfillmentClearAll')}
                            </button>
                          </div>
                        </div>
                        <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                          {quickStopLines.map((row, idx) => (
                            <div
                              key={row.key}
                              className="flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--tm-surface-subtle)] px-2 py-1.5 text-[11px]"
                            >
                              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={row.checked}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setQuickStopLines((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, checked } : r))
                                    );
                                  }}
                                  className="h-3.5 w-3.5 shrink-0 rounded border-slate-300 accent-emerald-600 dark:border-white/20"
                                />
                                <div className="min-w-0">
                                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                                    {row.productName}
                                  </span>
                                  {row.variantSku && (
                                    <span className="ml-1.5 rounded bg-indigo-500/10 px-1 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                                      {row.variantSku}
                                    </span>
                                  )}
                                </div>
                              </label>
                              <div className="flex shrink-0 items-center gap-1.5 font-mono tabular-nums">
                                <AppInput
                                  type="number"
                                  min={1}
                                  max={row.maxQty}
                                  disabled={!row.checked}
                                  value={row.quantity}
                                  onChange={(e) => {
                                    const quantity = Math.min(
                                      row.maxQty,
                                      Math.max(1, Math.round(Number(e.target.value) || 1))
                                    );
                                    setQuickStopLines((prev) =>
                                      prev.map((r, i) => (i === idx ? { ...r, quantity } : r))
                                    );
                                  }}
                                  className="h-6 w-14 px-1.5 text-right text-[11px]"
                                />
                                <span className="text-[10px] text-slate-500">/ {row.maxQty}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <AppInput
                        type="date"
                        value={stopScheduledDate}
                        onChange={(e) => setStopScheduledDate(e.target.value)}
                        className="h-8 w-44 font-mono text-xs"
                      />
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowQuickStop(false)}
                          className="h-7 rounded-md font-normal"
                        >
                          {t('cancel')}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={creatingStop || !stopDestName.trim()}
                          onClick={() => void handleQuickCreateStop()}
                          className="h-7 rounded-md font-normal"
                        >
                          {creatingStop && <Loader2 className="h-3 w-3 animate-spin" />}
                          <span>{t('dispatchCreateStop')}</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {report.dispatches.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('orderFulfillmentEmptyStops')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                    {report.dispatches.map((stop) => {
                      const st = stopStatusLabel[stop.status] ?? stopStatusLabel.unscheduled;
                      return (
                        <div
                          key={stop.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                {stop.dispatchCode}
                              </span>
                              <span className={cn('inline-flex items-center gap-0.5 font-medium', st.cls)}>
                                {(stop.status === 'delivered' || stop.status === 'accepted') && (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                {st.text}
                              </span>
                              <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-white/10 dark:text-slate-300">
                                {stop.deliveryMode === 'carrier'
                                  ? stop.carrierName || stop.carrierCode?.toUpperCase()
                                  : stop.deliveryMode === 'hired_vehicle'
                                    ? t('dispatchModeHired')
                                    : t('dispatchModeInternal')}
                              </span>
                              {stop.trackingNumber && (
                                <span className="font-mono text-[10px] text-indigo-600 dark:text-indigo-400">
                                  #{stop.trackingNumber}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-slate-600 dark:text-slate-300">
                              {stop.destinationName}
                              {stop.area ? ` · ${stop.area}` : ''}
                              {stop.scheduledDate ? ` · ${stop.scheduledDate}` : ''}
                              {stop.driverName ? ` · ${stop.driverName}` : ''}
                              {stop.feeNote ? ` · ${stop.feeNote}` : ''}
                            </p>
                          </div>
                          <div className="shrink-0 text-right font-mono tabular-nums">
                            <div className="text-slate-700 dark:text-slate-200">
                              {stop.totalDelivered}/{stop.totalQuantity} {t('dispatchUnitsLabel')}
                            </div>
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                              {(stop.shippingFee ?? 0) > 0
                                ? formatVnd(stop.shippingFee ?? 0, locale)
                                : t('dispatchFreeLabel')}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              {/* Linked 3PL Shipments */}
              <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                    <Truck className="h-3.5 w-3.5 text-sky-500" />
                    <span>
                      {t('orderFulfillmentShipmentsTitle')} ({report.shipments?.length ?? 0})
                    </span>
                  </span>
                </div>
                {!report.shipments || report.shipments.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('orderFulfillmentEmptyShipments')}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--tm-hairline)] rounded-md border border-[var(--tm-hairline)]">
                    {report.shipments.map((sh) => {
                      const st = shipmentStatusLabel[sh.status] ?? shipmentStatusLabel.ready_to_pick;
                      return (
                        <div key={sh.id} className="space-y-1 px-2.5 py-2 text-[11px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                {sh.trackingNumber || sh.code}
                              </span>
                              <span className={cn('font-medium', st.cls)}>{st.text}</span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {sh.carrierName}
                              </span>
                            </div>
                            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {formatVnd(sh.codAmount, locale)}
                            </span>
                          </div>
                          {sh.items && sh.items.length > 0 && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400">
                              {sh.items
                                .map(
                                  (li) =>
                                    `${li.productName}${li.variantSku ? ` [${li.variantSku}]` : ''} ×${li.quantity}`
                                )
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}

      <PurchaseOrderReceiveModal
        po={receivePoTarget}
        products={products}
        warehouses={warehouses}
        onClose={() => setReceivePoTarget(null)}
        onReceived={({ addedByProduct }) => {
          if (onProductsUpdated && addedByProduct.size > 0) {
            onProductsUpdated((prev) =>
              prev.map((p) => {
                const add = addedByProduct.get(p.id);
                if (!add) return p;
                const nextStock = p.stock + add;
                return {
                  ...p,
                  stock: nextStock,
                  status: nextStock > 0 && p.status === 'out_of_stock' ? 'active' : p.status,
                };
              })
            );
          }
          showToast(t('toastPartialReceivedPO'));
          setReceivePoTarget(null);
          void loadFulfillment();
        }}
      />
    </div>
  );
}
