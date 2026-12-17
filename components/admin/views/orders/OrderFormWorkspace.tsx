'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CreditCard,
  MapPin,
  Package,
  Plus,
  Receipt,
  Store,
  Trash2,
  Truck,
  User,
  Warehouse,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { resolveLocalized } from '@/lib/i18n/messages';
import { cn } from '@/lib/utils';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import {
  formatVnd,
  type CustomerAddressItem,
  type CustomerItem,
  type OrderDeliveryMode,
  type OrderItem,
  type OrderPaymentMethod,
  type OrderType,
  type ProductItem,
  type WarehouseProductBalanceItem,
  type WarehouseSummaryItem,
} from '../../types';

interface DraftOrderLine {
  productId: string;
  variantSku?: string;
  quantity: number;
  unitPrice: number;
}

interface OrderFormWorkspaceProps {
  products: ProductItem[];
  dbConnected: boolean;
  onBack: () => void;
  onCreated: (
    created: OrderItem,
    deductedLines: Array<{ productId: string; quantity: number }>
  ) => void;
  showToast: (msg: string) => void;
}

export function OrderFormWorkspace({
  products,
  dbConnected,
  onBack,
  onCreated,
  showToast,
}: OrderFormWorkspaceProps) {
  const { locale, t, defaultContentLocale } = useI18n();

  // Reference data from API
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseSummaryItem[]>([]);
  const [balances, setBalances] = useState<WarehouseProductBalanceItem[]>([]);

  // Customer & order metadata
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [channel, setChannel] = useState<OrderItem['channel']>('pos');
  const [orderType, setOrderType] = useState<OrderType>('retail');
  const [orderStatus, setOrderStatus] = useState<OrderItem['status']>('pending');

  // Project tender fields
  const [packageCode, setPackageCode] = useState('');
  const [investorName, setInvestorName] = useState('');
  const [receivingUnit, setReceivingUnit] = useState('');
  const [dueDate, setDueDate] = useState('');

  // Delivery & shipping address
  const [deliveryMode, setDeliveryMode] = useState<OrderDeliveryMode>('at_counter');
  const [shipRecipient, setShipRecipient] = useState('');
  const [shipPhone, setShipPhone] = useState('');
  const [shipStreet, setShipStreet] = useState('');
  const [shipWard, setShipWard] = useState('');
  const [shipDistrict, setShipDistrict] = useState('');
  const [shipCity, setShipCity] = useState('');
  const [shippingFee, setShippingFee] = useState<number>(0);

  // Warehouse & line items
  const [warehouseId, setWarehouseId] = useState('');
  const [draftLines, setDraftLines] = useState<DraftOrderLine[]>(() => {
    const first = products.find((p) => p.stock > 0) ?? products[0];
    return first ? [{ productId: first.id, quantity: 1, unitPrice: first.price }] : [];
  });

  // Pricing & payment
  const [discount, setDiscount] = useState<number>(0);
  const [vatRate, setVatRate] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<'debt' | 'partial' | 'full'>('full');
  const [partialPaidAmount, setPartialPaidAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('cash');
  const [bankInfo, setBankInfo] = useState('');
  const [note, setNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load customers and warehouse balances when DB is connected
  useEffect(() => {
    if (!dbConnected) return;
    let cancelled = false;
    void Promise.all([
      apiFetch('/api/customers?limit=200').then((r) => (r.ok ? r.json() : null)).catch(() => null),
      apiFetch('/api/inventory/balances').then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([custData, balData]) => {
      if (cancelled) return;
      if (Array.isArray(custData?.items)) {
        setCustomers(custData.items as CustomerItem[]);
      }
      if (Array.isArray(balData?.warehouses)) {
        const list = balData.warehouses as WarehouseSummaryItem[];
        setWarehouses(list);
        const def = list.find((w) => w.isDefault) ?? list[0];
        if (def) setWarehouseId(def.warehouseId);
      }
      const balanceRows = Array.isArray(balData?.items)
        ? balData.items
        : Array.isArray(balData?.products)
          ? balData.products
          : [];
      if (balanceRows.length > 0) {
        setBalances(balanceRows as WarehouseProductBalanceItem[]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dbConnected]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? null,
    [customers, selectedCustomerId]
  );

  const selectedWarehouse = useMemo(
    () => warehouses.find((w) => w.warehouseId === warehouseId) ?? null,
    [warehouses, warehouseId]
  );

  const balanceByProductId = useMemo(() => {
    const map = new Map<string, WarehouseProductBalanceItem>();
    for (const b of balances) map.set(b.productId, b);
    return map;
  }, [balances]);

  const getAvailableStock = (
    productId: string,
    fallbackStock: number,
    variantSku?: string
  ): number => {
    const normVar = (variantSku ?? '').trim().toUpperCase();
    if (warehouseId) {
      const entry = balanceByProductId.get(productId);
      if (normVar && entry?.byVariantWarehouse?.[normVar]) {
        const varWh = entry.byVariantWarehouse[normVar];
        if (typeof varWh[warehouseId] === 'number') {
          return varWh[warehouseId];
        }
      }
      if (!normVar && entry?.byWarehouse && typeof entry.byWarehouse[warehouseId] === 'number') {
        return entry.byWarehouse[warehouseId];
      }
    }
    return fallbackStock;
  };

  const applyAddress = (addr: CustomerAddressItem) => {
    setShipRecipient(addr.recipientName || customerName);
    setShipPhone(addr.phone || customerPhone);
    setShipStreet(addr.street || '');
    setShipWard(addr.ward || '');
    setShipDistrict(addr.district || '');
    setShipCity(addr.city || '');
  };

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const cust = customers.find((c) => c.id === custId);
    if (!cust) return;
    setCustomerName(cust.name);
    setCustomerPhone(cust.phone);
    setCustomerEmail(cust.email);
    const addrs = cust.addresses ?? [];
    const primary = addrs.find((a) => a.isDefault) ?? addrs[0];
    if (primary) {
      applyAddress(primary);
    } else if (cust.address) {
      setShipRecipient(cust.name);
      setShipPhone(cust.phone);
      setShipStreet(cust.address);
      setShipWard('');
      setShipDistrict('');
      setShipCity('');
    }
  };

  const resolvedLines = useMemo(() => {
    return draftLines
      .map((line, idx) => {
        const prod = products.find((p) => p.id === line.productId);
        if (!prod) return null;
        const variant = line.variantSku
          ? (prod.variants ?? []).find(
              (v) => v.sku.trim().toUpperCase() === line.variantSku?.trim().toUpperCase()
            )
          : undefined;
        const qty = Math.max(1, Math.round(Number(line.quantity) || 1));
        const unitPrice = Math.max(0, Math.round(Number(line.unitPrice) || 0));
        const fallbackStock = variant ? variant.stock : prod.stock;
        const availableStock = getAvailableStock(prod.id, fallbackStock, variant?.sku);
        const baseName = resolveLocalized(prod.name, locale, defaultContentLocale);
        return {
          index: idx,
          productId: prod.id,
          sku: prod.sku,
          variantSku: variant?.sku ?? '',
          productName: variant?.label ? `${baseName} (${variant.label})` : baseName,
          quantity: qty,
          unitPrice,
          lineTotal: qty * unitPrice,
          availableStock,
          totalStock: fallbackStock,
          insufficient: availableStock < qty,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftLines, products, locale, defaultContentLocale, warehouseId, balanceByProductId]);

  const subtotal = resolvedLines.reduce((sum, l) => sum + l.lineTotal, 0);
  const safeDiscount = Math.min(Math.max(0, Math.round(Number(discount) || 0)), subtotal);
  const taxableBase = Math.max(0, subtotal - safeDiscount);
  const safeVatRate = Math.max(0, Math.min(100, Number(vatRate) || 0));
  const vatAmount = safeVatRate > 0 ? Math.round((taxableBase * safeVatRate) / 100) : 0;
  const safeShippingFee =
    deliveryMode === 'delivery' ? Math.max(0, Math.round(Number(shippingFee) || 0)) : 0;
  const grandTotal = taxableBase + vatAmount + safeShippingFee;

  const initialPaidAmount = useMemo(() => {
    if (paymentMode === 'full') return grandTotal;
    if (paymentMode === 'partial') {
      return Math.min(grandTotal, Math.max(0, Math.round(Number(partialPaidAmount) || 0)));
    }
    return 0;
  }, [paymentMode, grandTotal, partialPaidAmount]);

  const remainingDebt = Math.max(0, grandTotal - initialPaidAmount);
  const hasInsufficientStock = resolvedLines.some((l) => l.insufficient);

  const addLine = () => {
    const unused = products.find(
      (p) => p.stock > 0 && !draftLines.some((l) => l.productId === p.id)
    );
    const pick = unused ?? products[0];
    if (!pick) return;
    const defaultVar = pick.variants?.[0];
    setDraftLines((prev) => [
      ...prev,
      {
        productId: pick.id,
        variantSku: defaultVar?.sku,
        quantity: 1,
        unitPrice: defaultVar?.price ?? pick.price,
      },
    ]);
  };

  const handleSave = async () => {
    if (!customerName.trim() || resolvedLines.length === 0 || saving) return;
    if (hasInsufficientStock) {
      setErrorMsg(t('toastInsufficientStock'));
      showToast(t('toastInsufficientStock'));
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const isProject = orderType === 'project_tender';
    const resolvedChannel = isProject && channel === 'pos' ? 'wholesale' : channel;
    const resolvedPaymentStatus: OrderItem['paymentStatus'] =
      initialPaidAmount >= grandTotal && grandTotal > 0
        ? 'paid'
        : initialPaidAmount > 0
          ? 'partial'
          : 'unpaid';

    const shippingAddressPayload =
      deliveryMode === 'delivery' &&
      (shipRecipient.trim() || shipStreet.trim() || shipCity.trim() || shipDistrict.trim())
        ? {
            recipientName: shipRecipient.trim() || customerName.trim(),
            phone: shipPhone.trim() || customerPhone.trim(),
            street: shipStreet.trim(),
            ward: shipWard.trim(),
            district: shipDistrict.trim(),
            city: shipCity.trim(),
            country: 'Vietnam',
          }
        : undefined;

    const payload = {
      customerId: selectedCustomerId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerEmail: customerEmail.trim(),
      channel: resolvedChannel,
      orderType,
      packageCode: packageCode.trim(),
      investorName: investorName.trim(),
      receivingUnit: receivingUnit.trim(),
      dueDate: dueDate.trim(),
      vatRate: safeVatRate,
      warehouseId,
      warehouseName: selectedWarehouse?.warehouseName ?? '',
      deliveryMode,
      shippingFee: safeShippingFee,
      ...(shippingAddressPayload ? { shippingAddress: shippingAddressPayload } : {}),
      paymentMethod,
      bankInfo: bankInfo.trim(),
      paidAmount: initialPaidAmount,
      items: resolvedLines.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        ...(l.variantSku ? { variantSku: l.variantSku } : {}),
        productName: l.productName,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
      })),
      discount: safeDiscount,
      paymentStatus: resolvedPaymentStatus,
      status: orderStatus,
      note: note.trim(),
    };

    try {
      if (dbConnected) {
        const idempotencyKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `ord-${crypto.randomUUID()}`
            : `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const res = await apiFetch('/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (res.status === 409) {
          setErrorMsg(data?.error || t('toastInsufficientStock'));
          showToast(t('toastInsufficientStock'));
          setSaving(false);
          return;
        }
        if (!res.ok || !data?.item) {
          setErrorMsg(data?.error || t('portalApiError'));
          setSaving(false);
          return;
        }
        onCreated(
          data.item as OrderItem,
          resolvedLines.map((l) => ({ productId: l.productId, quantity: l.quantity }))
        );
        showToast(t('toastCreatedOrder'));
        onBack();
        return;
      }

      const localCreated: OrderItem = {
        id: `ord-${Date.now()}`,
        orderCode: `DH-${String(new Date().getFullYear()).slice(-2)}${String(
          new Date().getMonth() + 1
        ).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`,
        customerId: payload.customerId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        customerEmail: payload.customerEmail,
        channel: payload.channel,
        orderType: payload.orderType,
        packageCode: payload.packageCode,
        investorName: payload.investorName,
        receivingUnit: payload.receivingUnit,
        dueDate: payload.dueDate,
        vatRate: payload.vatRate,
        linkedPurchaseOrderIds: [],
        warehouseId: payload.warehouseId,
        warehouseName: payload.warehouseName,
        deliveryMode: payload.deliveryMode,
        shippingFee: payload.shippingFee,
        shippingAddress: shippingAddressPayload,
        paymentMethod: payload.paymentMethod,
        bankInfo: payload.bankInfo,
        items: resolvedLines.map((l) => ({
          productId: l.productId,
          sku: l.sku,
          productName: l.productName,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          lineTotal: l.lineTotal,
        })),
        subtotal,
        discount: safeDiscount,
        total: grandTotal,
        paidAmount: initialPaidAmount,
        paymentStatus: resolvedPaymentStatus,
        status: payload.status,
        note: payload.note,
        createdAt: new Date().toLocaleDateString('vi-VN'),
      };
      onCreated(
        localCreated,
        resolvedLines.map((l) => ({ productId: l.productId, quantity: l.quantity }))
      );
      showToast(t('toastCreatedOrder'));
      onBack();
    } catch {
      setErrorMsg(t('portalApiError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormWorkspace
      title={t('createOrderTitle')}
      subtitle={t('createOrderDesc')}
      onBack={onBack}
      onSave={handleSave}
      saving={saving}
      saveLabel={t('actionCreateOrder')}
      saveDisabled={!customerName.trim() || resolvedLines.length === 0 || hasInsufficientStock}
      sidebar={
        <>
          <FormSection
            title={t('orderSectionSummary')}
            icon={Receipt}
          >
            <div className="grid grid-cols-1 gap-3">
              <FormField label={t('fieldDiscount')}>
                <AppInput
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono tabular-nums"
                />
              </FormField>

              <div className="grid grid-cols-2 gap-2.5">
                <FormField label={t('orderFieldVatRate')}>
                  <AppInput
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={vatRate}
                    onChange={(e) => setVatRate(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                    className="font-mono tabular-nums"
                  />
                </FormField>
                <FormField label={t('orderFieldShippingFee')}>
                  <AppInput
                    type="number"
                    min={0}
                    disabled={deliveryMode === 'at_counter'}
                    value={deliveryMode === 'delivery' ? shippingFee : 0}
                    onChange={(e) => setShippingFee(Math.max(0, Number(e.target.value) || 0))}
                    className="font-mono tabular-nums"
                  />
                </FormField>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3 text-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                <span>{t('orderSubtotal')}</span>
                <span className="font-mono tabular-nums">{formatVnd(subtotal, locale)}</span>
              </div>
              {safeDiscount > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
                  <span>{t('fieldDiscount')}</span>
                  <span className="font-mono tabular-nums">-{formatVnd(safeDiscount, locale)}</span>
                </div>
              )}
              {vatAmount > 0 && (
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>
                    {t('orderVatAmountLabel')} ({safeVatRate}%)
                  </span>
                  <span className="font-mono tabular-nums">{formatVnd(vatAmount, locale)}</span>
                </div>
              )}
              {safeShippingFee > 0 && (
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>{t('orderFieldShippingFee')}</span>
                  <span className="font-mono tabular-nums">
                    {formatVnd(safeShippingFee, locale)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-[var(--tm-hairline)] pt-2 text-sm font-medium text-slate-900 dark:text-white">
                <span>{t('colTotal')}</span>
                <span className="font-mono tabular-nums">{formatVnd(grandTotal, locale)}</span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>{t('orderInitialPaid')}</span>
                <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatVnd(initialPaidAmount, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  {t('orderRemainingDebt')}
                </span>
                <span
                  className={cn(
                    'font-mono font-medium tabular-nums',
                    remainingDebt > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  )}
                >
                  {formatVnd(remainingDebt, locale)}
                </span>
              </div>
            </div>
          </FormSection>

          <FormSection title={t('orderSectionInitialStatus')}>
            <FormField label={t('colStatus')}>
              <AppSelect
                value={orderStatus}
                onChange={(e) => setOrderStatus(e.target.value as OrderItem['status'])}
              >
                <option value="pending">{t('orderStatusPending')}</option>
                <option value="confirmed">{t('orderStatusConfirmed')}</option>
                <option value="shipping">{t('orderStatusShipping')}</option>
                <option value="completed">{t('orderStatusCompleted')}</option>
              </AppSelect>
            </FormField>
            {hasInsufficientStock && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{t('toastInsufficientStock')}</span>
              </div>
            )}
          </FormSection>
        </>
      }
    >
      {errorMsg && (
        <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400">
          {errorMsg}
        </div>
      )}

      {/* 1. Customer & Classification */}
      <FormSection
        title={t('orderSectionCustomer')}
        icon={User}
      >
        {customers.length > 0 && (
          <FormField label={t('orderSelectCustomer')}>
            <AppSelect
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
            >
              <option value="">{t('orderSelectCustomerManual')}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customerCode} · {c.name}
                  {c.phone ? ` (${c.phone})` : ''}
                </option>
              ))}
            </AppSelect>
          </FormField>
        )}

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <FormField label={t('fieldCustomerName')} required>
            <AppInput
              type="text"
              maxLength={180}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
            />
          </FormField>
          <FormField label={t('fieldCustomerPhone')}>
            <AppInput
              type="text"
              maxLength={40}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="font-mono"
            />
          </FormField>
          <FormField label={t('fieldEmail')}>
            <AppInput
              type="email"
              maxLength={180}
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <FormField label={t('orderTypeLabel')}>
            <AppSelect
              value={orderType}
              onChange={(e) => {
                const nextType = e.target.value as OrderType;
                setOrderType(nextType);
                if (nextType === 'project_tender') {
                  if (channel === 'pos') setChannel('wholesale');
                  setPaymentMode('debt');
                  setOrderStatus('pending');
                }
              }}
            >
              <option value="retail">{t('orderTypeRetail')}</option>
              <option value="wholesale">{t('orderTypeWholesale')}</option>
              <option value="project_tender">{t('orderTypeProjectTender')}</option>
            </AppSelect>
          </FormField>
          <FormField label={t('fieldChannel')}>
            <AppSelect
              value={channel}
              onChange={(e) => {
                const next = e.target.value as OrderItem['channel'];
                setChannel(next);
                if (next === 'pos') {
                  setDeliveryMode('at_counter');
                } else {
                  setDeliveryMode('delivery');
                }
              }}
            >
              <option value="pos">{t('orderChannelPos')}</option>
              <option value="website">{t('orderChannelWebsite')}</option>
              <option value="wholesale">{t('orderChannelWholesale')}</option>
            </AppSelect>
          </FormField>
        </div>

        {orderType === 'project_tender' && (
          <div className="space-y-3 rounded-lg border border-indigo-500/25 bg-indigo-500/[0.04] p-3.5 dark:bg-indigo-500/[0.08]">
            <div className="flex items-center gap-1.5 text-xs font-medium text-indigo-700 dark:text-indigo-300">
              <Briefcase className="h-3.5 w-3.5" />
              <span>{t('orderTenderSectionTitle')}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label={t('orderFieldPackageCode')}>
                <AppInput
                  type="text"
                  value={packageCode}
                  onChange={(e) => setPackageCode(e.target.value)}
                  placeholder={t('orderFieldPackageCodePlaceholder')}
                  className="font-mono text-xs"
                />
              </FormField>
              <FormField label={t('orderFieldDueDate')}>
                <AppInput
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="font-mono text-xs"
                />
              </FormField>
              <FormField label={t('orderFieldInvestor')}>
                <AppInput
                  type="text"
                  value={investorName}
                  onChange={(e) => setInvestorName(e.target.value)}
                  placeholder={t('orderFieldInvestorPlaceholder')}
                />
              </FormField>
              <FormField label={t('orderFieldReceivingUnit')}>
                <AppInput
                  type="text"
                  value={receivingUnit}
                  onChange={(e) => setReceivingUnit(e.target.value)}
                  placeholder={t('orderFieldReceivingUnitPlaceholder')}
                />
              </FormField>
            </div>
          </div>
        )}
      </FormSection>

      {/* 2. Delivery Mode & Shipping Address */}
      <FormSection
        title={t('orderSectionShipping')}
        icon={MapPin}
        action={
          <div className="inline-flex items-center rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setDeliveryMode('at_counter')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-normal transition-colors',
                deliveryMode === 'at_counter'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              <Store className="h-3.5 w-3.5" />
              <span>{t('orderDeliveryAtCounter')}</span>
            </button>
            <button
              type="button"
              onClick={() => setDeliveryMode('delivery')}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-normal transition-colors',
                deliveryMode === 'delivery'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              <Truck className="h-3.5 w-3.5" />
              <span>{t('orderDeliveryShip')}</span>
            </button>
          </div>
        }
      >
        {deliveryMode === 'at_counter' ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('orderDeliveryAtCounterHint')}
          </p>
        ) : (
          <div className="space-y-3">
            {selectedCustomer?.addresses && selectedCustomer.addresses.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t('orderSavedAddressesHint')}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedCustomer.addresses.map((addr, idx) => {
                    const line = [addr.street, addr.district, addr.city].filter(Boolean).join(', ');
                    return (
                      <button
                        key={addr.id || idx}
                        type="button"
                        onClick={() => applyAddress(addr)}
                        className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-2.5 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-indigo-500/40 hover:bg-indigo-500/[0.05] dark:text-slate-200"
                      >
                        <MapPin className="h-3 w-3 shrink-0 text-indigo-500" />
                        <span className="truncate">
                          {addr.label ? `${addr.label}: ` : ''}
                          {line || addr.recipientName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label={t('customerAddrRecipient')}>
                <AppInput
                  type="text"
                  maxLength={180}
                  value={shipRecipient}
                  onChange={(e) => setShipRecipient(e.target.value)}
                  placeholder={customerName}
                />
              </FormField>
              <FormField label={t('fieldPhone')}>
                <AppInput
                  type="text"
                  maxLength={40}
                  value={shipPhone}
                  onChange={(e) => setShipPhone(e.target.value)}
                  placeholder={customerPhone}
                  className="font-mono"
                />
              </FormField>
              <FormField label={t('customerAddrStreet')} className="sm:col-span-2">
                <AppInput
                  type="text"
                  maxLength={260}
                  value={shipStreet}
                  onChange={(e) => setShipStreet(e.target.value)}
                  placeholder={t('customerAddrStreetPlaceholder')}
                />
              </FormField>
              <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-3">
                <FormField label={t('customerAddrWard')}>
                  <AppInput
                    type="text"
                    maxLength={120}
                    value={shipWard}
                    onChange={(e) => setShipWard(e.target.value)}
                  />
                </FormField>
                <FormField label={t('customerAddrDistrict')}>
                  <AppInput
                    type="text"
                    maxLength={120}
                    value={shipDistrict}
                    onChange={(e) => setShipDistrict(e.target.value)}
                  />
                </FormField>
                <FormField label={t('customerAddrCity')}>
                  <AppInput
                    type="text"
                    maxLength={120}
                    value={shipCity}
                    onChange={(e) => setShipCity(e.target.value)}
                  />
                </FormField>
              </div>
            </div>
          </div>
        )}
      </FormSection>

      {/* 3. Warehouse & Order Items */}
      <FormSection
        title={`${t('orderItemsList')} (${draftLines.length})`}
        icon={Package}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addLine}
            disabled={products.length === 0}
            className="h-7 rounded-md font-normal"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('orderAddLine')}</span>
          </Button>
        }
      >
        {warehouses.length > 0 && (
          <FormField label={t('warehouseLabel')}>
            <div className="flex items-center gap-2">
              <Warehouse className="h-4 w-4 shrink-0 text-slate-400" />
              <div className="flex-1">
                <AppSelect value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                  {warehouses.map((w) => (
                    <option key={w.warehouseId} value={w.warehouseId}>
                      {w.warehouseCode} · {w.warehouseName} ({w.totalUnits})
                    </option>
                  ))}
                </AppSelect>
              </div>
            </div>
          </FormField>
        )}

        <div className="space-y-2.5">
          {draftLines.map((line, idx) => {
            const prod = products.find((p) => p.id === line.productId);
            const variants = prod?.variants ?? [];
            const activeVariant = line.variantSku
              ? variants.find(
                  (v) => v.sku.trim().toUpperCase() === line.variantSku?.trim().toUpperCase()
                )
              : undefined;
            const avail = prod
              ? getAvailableStock(
                  prod.id,
                  activeVariant ? activeVariant.stock : prod.stock,
                  activeVariant?.sku
                )
              : 0;
            const lineTotal =
              Math.max(1, Math.round(Number(line.quantity) || 1)) *
              Math.max(0, Math.round(Number(line.unitPrice) || 0));
            const low = avail < line.quantity;

            return (
              <div
                key={idx}
                className={cn(
                  'rounded-lg border p-3',
                  low
                    ? 'border-red-500/40 bg-red-500/[0.03]'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]'
                )}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                  <div className={variants.length > 0 ? 'sm:col-span-4' : 'sm:col-span-6'}>
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t('colProduct')}
                    </label>
                    <AppSelect
                      value={line.productId}
                      onChange={(e) => {
                        const nextProd = products.find((p) => p.id === e.target.value);
                        const firstVar = nextProd?.variants?.[0];
                        setDraftLines((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? {
                                  ...x,
                                  productId: e.target.value,
                                  variantSku: firstVar?.sku,
                                  unitPrice: firstVar?.price ?? (nextProd ? nextProd.price : x.unitPrice),
                                }
                              : x
                          )
                        );
                      }}
                      className="mt-1"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.sku}] {resolveLocalized(p.name, locale, defaultContentLocale)} (
                          {t('colStock')}: {getAvailableStock(p.id, p.stock)})
                        </option>
                      ))}
                    </AppSelect>
                  </div>

                  {variants.length > 0 && (
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {t('colVariantSku')}
                      </label>
                      <AppSelect
                        value={line.variantSku ?? ''}
                        onChange={(e) => {
                          const nextSku = e.target.value;
                          const matchedVar = variants.find((v) => v.sku === nextSku);
                          setDraftLines((prev) =>
                            prev.map((x, i) =>
                              i === idx
                                ? {
                                    ...x,
                                    variantSku: nextSku || undefined,
                                    unitPrice: matchedVar ? matchedVar.price : prod?.price ?? x.unitPrice,
                                  }
                                : x
                            )
                          );
                        }}
                        className="mt-1"
                      >
                        <option value="">{t('orderSelectVariantNone')}</option>
                        {variants.map((v) => (
                          <option key={v.sku} value={v.sku}>
                            {v.label || v.sku} ({getAvailableStock(prod!.id, v.stock, v.sku)})
                          </option>
                        ))}
                      </AppSelect>
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t('orderFieldQty')}
                    </label>
                    <AppInput
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) =>
                        setDraftLines((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) }
                              : x
                          )
                        )
                      }
                      className="mt-1 font-mono tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {t('orderFieldUnitPrice')}
                    </label>
                    <AppInput
                      type="number"
                      min={0}
                      value={line.unitPrice}
                      onChange={(e) =>
                        setDraftLines((prev) =>
                          prev.map((x, i) =>
                            i === idx
                              ? { ...x, unitPrice: Math.max(0, Number(e.target.value) || 0) }
                              : x
                          )
                        )
                      }
                      className="mt-1 font-mono tabular-nums"
                    />
                  </div>

                  <div className="flex items-center justify-end sm:col-span-1">
                    {draftLines.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setDraftLines((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={t('deleteConfirmBtn')}
                        className="h-8 w-8 rounded-md p-0 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2 text-[11px]">
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <span>
                      {t('colStock')}:{' '}
                      <strong className="font-mono text-slate-700 dark:text-slate-200">
                        {avail}
                      </strong>
                    </span>
                    {low && <StatusBadge label={t('toastInsufficientStock')} tone="danger" />}
                  </div>
                  <div className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {formatVnd(lineTotal, locale)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </FormSection>

      {/* 4. Payment & Note */}
      <FormSection
        title={t('orderSectionPayment')}
        icon={CreditCard}
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              { id: 'full', label: t('orderPayModeFull') },
              { id: 'partial', label: t('orderPayModePartial') },
              { id: 'debt', label: t('orderPayModeDebt') },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPaymentMode(opt.id)}
              className={cn(
                'flex h-9 items-center justify-center rounded-md border px-3 text-xs font-normal transition-colors',
                paymentMode === opt.id
                  ? 'border-indigo-500 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                  : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/8'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {paymentMode === 'partial' && (
            <FormField label={t('orderInitialPaid')}>
              <AppInput
                type="number"
                min={0}
                max={grandTotal}
                value={partialPaidAmount}
                onChange={(e) =>
                  setPartialPaidAmount(
                    Math.min(grandTotal, Math.max(0, Number(e.target.value) || 0))
                  )
                }
                className="font-mono tabular-nums"
              />
            </FormField>
          )}

          <FormField label={t('orderPaymentMethodLabel')}>
            <AppSelect
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as OrderPaymentMethod)}
            >
              <option value="cash">{t('orderMethodCash')}</option>
              <option value="bank_transfer">{t('orderMethodBankTransfer')}</option>
              <option value="card">{t('orderMethodCard')}</option>
              <option value="cod">{t('orderMethodCod')}</option>
            </AppSelect>
          </FormField>

          {(paymentMethod === 'bank_transfer' || paymentMethod === 'card') && (
            <FormField
              label={t('orderBankInfoLabel')}
              className={paymentMode === 'partial' ? 'sm:col-span-2' : undefined}
            >
              <AppInput
                type="text"
                maxLength={300}
                value={bankInfo}
                onChange={(e) => setBankInfo(e.target.value)}
                placeholder={t('orderBankInfoPlaceholder')}
              />
            </FormField>
          )}
        </div>

        <FormField label={t('fieldOrderNote')}>
          <AppTextarea
            rows={3}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </FormField>
      </FormSection>
    </FormWorkspace>
  );
}
