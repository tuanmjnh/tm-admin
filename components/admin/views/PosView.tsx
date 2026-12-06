'use client';

import { apiFetch } from '@/lib/apiClient';
import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { resolveLocalized } from '@/lib/i18n/messages';
import { formatMoneyWithConfig, type SystemConfigData } from '@/lib/systemConfig';
import { BentoCard, BentoGrid } from '@/components/tm-ui/BentoGrid';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Page } from '@/components/tm-ui/Page';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { ResponsiveSlideover } from '@/components/tm-ui/ResponsiveSlideover';
import type { PageAction } from '@/components/tm-ui/types';
import {
  computeVoucherDiscount,
  type CategoryItem,
  type CustomerItem,
  type FinanceTxItem,
  type OrderItem,
  type ProductItem,
  type PromotionItem,
} from '../types';
import { AppSelect } from '@/components/ui/select';
import { AppInput } from '@/components/ui/input';

interface CartLine {
  productId: string;
  sku: string;
  name: string;
  unitPrice: number;
  maxStock: number;
  quantity: number;
}

interface ReceiptData {
  orderCode: string;
  customerName: string;
  paymentMethod: 'cash' | 'bank_transfer' | 'card';
  items: { sku: string; name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  cashReceived: number;
  changeDue: number;
  createdAt: string;
}

interface PosViewProps {
  products: ProductItem[];
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
  categories: CategoryItem[];
  customers: CustomerItem[];
  setOrders: React.Dispatch<React.SetStateAction<OrderItem[]>>;
  setFinanceTxs: React.Dispatch<React.SetStateAction<FinanceTxItem[]>>;
  companyBrandName: string;
  companyAddress: string;
  companyPhone: string;
  configForm: SystemConfigData;
  promotions?: PromotionItem[];
  onRedeemPromotion?: (promo: PromotionItem) => void;
  dbConnected: boolean;
  showToast: (msg: string) => void;
}

export function PosView({
  products,
  setProducts,
  categories,
  customers,
  setOrders,
  setFinanceTxs,
  companyBrandName,
  companyAddress,
  companyPhone,
  configForm,
  promotions = [],
  onRedeemPromotion,
  dbConnected,
  showToast,
}: PosViewProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState<string>('walk-in');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank_transfer' | 'card'>('cash');
  const [selectedPromoId, setSelectedPromoId] = useState<string>('');
  const [discount, setDiscount] = useState<number>(0);
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Mobile cart slideover & receipt modal
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const productCategories = useMemo(
    () => categories.filter((c) => c.type === 'product' && c.active),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.categoryId !== categoryFilter) return false;
      if (!q) return true;
      const names = Object.values(p.name).some((v) => v.toLowerCase().includes(q));
      return names || p.sku.toLowerCase().includes(q) || p.categoryName.toLowerCase().includes(q);
    });
  }, [products, search, categoryFilter]);

  const addToCart = (product: ProductItem) => {
    if (product.stock <= 0) {
      showToast(t('toastInsufficientStock'));
      return;
    }
    const displayName = resolveLocalized(product.name, locale, defaultContentLocale);
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        if (existing.quantity >= product.stock) {
          showToast(t('toastInsufficientStock'));
          return prev;
        }
        return prev.map((l) =>
          l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          sku: product.sku,
          name: displayName,
          unitPrice: product.price,
          maxStock: product.stock,
          quantity: 1,
        },
      ];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => {
          if (line.productId !== productId) return line;
          const next = line.quantity + delta;
          if (next <= 0) return null;
          if (next > line.maxStock) {
            showToast(t('toastInsufficientStock'));
            return line;
          }
          return { ...line, quantity: next };
        })
        .filter((l): l is CartLine => l !== null)
    );
  };

  const removeLine = (productId: string) => {
    setCart((prev) => prev.filter((l) => l.productId !== productId));
  };

  const clearCart = () => {
    setCart([]);
    setSelectedPromoId('');
    setDiscount(0);
    setCashReceivedInput('');
  };

  const subtotal = useMemo(
    () => cart.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0),
    [cart]
  );

  const posPromotions = useMemo(
    () =>
      promotions.filter(
        (p) =>
          p.status === 'active' &&
          (p.channel === 'all' || p.channel === 'pos') &&
          (p.maxUses === 0 || p.usedCount < p.maxUses)
      ),
    [promotions]
  );

  const selectedPromo = useMemo(
    () => posPromotions.find((p) => p.id === selectedPromoId) ?? null,
    [posPromotions, selectedPromoId]
  );

  const promoDiscount = useMemo(
    () => (selectedPromo ? computeVoucherDiscount(selectedPromo, subtotal) : 0),
    [selectedPromo, subtotal]
  );

  const effectiveDiscount = selectedPromo ? promoDiscount : discount;
  const clampedDiscount = Math.max(0, Math.min(subtotal, Math.round(effectiveDiscount)));
  const taxableBase = Math.max(0, subtotal - clampedDiscount);

  const taxAmount = useMemo(() => {
    if (!configForm.finance.taxEnabled || configForm.finance.taxRate <= 0) return 0;
    const rate = configForm.finance.taxRate;
    if (configForm.finance.taxInclusive) {
      return Math.round((taxableBase * rate) / (100 + rate));
    }
    return Math.round((taxableBase * rate) / 100);
  }, [taxableBase, configForm.finance.taxEnabled, configForm.finance.taxRate, configForm.finance.taxInclusive]);

  const grandTotal = configForm.finance.taxInclusive ? taxableBase : taxableBase + taxAmount;
  const totalItemsCount = useMemo(() => cart.reduce((sum, l) => sum + l.quantity, 0), [cart]);

  const cashReceived = cashReceivedInput ? Number(cashReceivedInput) || 0 : grandTotal;
  const changeDue = paymentMethod === 'cash' ? Math.max(0, cashReceived - grandTotal) : 0;

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );

  const handleCompleteSale = async () => {
    if (cart.length === 0 || submitting) return;
    setSubmitting(true);

    const customerName = selectedCustomer ? selectedCustomer.name : t('posWalkInCustomer');
    const customerPhone = selectedCustomer?.phone ?? '';
    const prefix = configForm.finance.orderPrefix || 'DH-';
    const fallbackCode = `${prefix}${String(Date.now()).slice(-6)}`;

    let createdOrder: OrderItem | null = null;

    if (dbConnected) {
      try {
        const idempotencyKey =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `pos-${crypto.randomUUID()}`
            : `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const res = await apiFetch('/api/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            customerName,
            customerPhone,
            customerEmail: selectedCustomer?.email ?? '',
            channel: 'pos',
            discount: clampedDiscount,
            note: selectedPromo
              ? `POS · ${paymentMethod} · ${selectedPromo.code}`
              : `POS · ${paymentMethod}`,
            items: cart.map((l) => ({
              productId: l.productId,
              sku: l.sku,
              productName: l.name,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
            })),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.item) {
            createdOrder = data.item;
            // Mark POS order completed & paid immediately
            const patchRes = await apiFetch(`/api/orders/${encodeURIComponent(data.item.id)}`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ status: 'completed', paymentStatus: 'paid' }),
            });
            if (patchRes.ok) {
              const patched = await patchRes.json();
              if (patched?.item) createdOrder = patched.item;
            }
          }
        }
      } catch {
        // Fall through to local creation
      }
    }

    const finalOrder: OrderItem = createdOrder ?? {
      id: `ord-${Date.now()}`,
      orderCode: fallbackCode,
      customerName,
      customerPhone,
      customerEmail: selectedCustomer?.email ?? '',
      channel: 'pos',
      items: cart.map((l) => ({
        productId: l.productId,
        sku: l.sku,
        productName: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.unitPrice * l.quantity,
      })),
      subtotal,
      discount: clampedDiscount,
      total: grandTotal,
      status: 'completed',
      paymentStatus: 'paid',
      note: selectedPromo
        ? `POS · ${paymentMethod} · ${selectedPromo.code}`
        : `POS · ${paymentMethod}`,
      createdAt: '25/11/2026',
    };

    setOrders((prev) => [finalOrder, ...prev]);
    if (selectedPromo && promoDiscount > 0) {
      onRedeemPromotion?.(selectedPromo);
    }

    // Deduct stock locally so UI reflects immediately
    setProducts((prev) =>
      prev.map((p) => {
        const line = cart.find((l) => l.productId === p.id);
        if (!line) return p;
        const nextStock = Math.max(0, p.stock - line.quantity);
        return {
          ...p,
          stock: nextStock,
          status: nextStock === 0 ? 'out_of_stock' : p.status,
        };
      })
    );

    // Record corresponding finance income transaction
    const finPrefix = configForm.finance.financePrefix || 'TC-';
    let createdTx: FinanceTxItem | null = null;
    if (dbConnected) {
      try {
        const finRes = await apiFetch('/api/finance', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'income',
            category: t('posRetailCategory'),
            amount: Math.max(1, grandTotal),
            paymentMethod,
            referenceCode: finalOrder.orderCode,
            counterparty: customerName,
            status: 'completed',
            note: 'POS',
          }),
        });
        if (finRes.ok) {
          const finData = await finRes.json();
          if (finData?.item) createdTx = finData.item;
        }
      } catch {
        // Ignore network error
      }
    }

    const finalTx: FinanceTxItem = createdTx ?? {
      id: `tx-${Date.now()}`,
      txCode: `${finPrefix}${String(Date.now()).slice(-6)}`,
      type: 'income',
      category: t('posRetailCategory'),
      amount: grandTotal,
      paymentMethod,
      referenceCode: finalOrder.orderCode,
      counterparty: customerName,
      status: 'completed',
      note: 'POS',
      txDate: '25/11/2026',
    };
    setFinanceTxs((prev) => [finalTx, ...prev]);

    setReceipt({
      orderCode: finalOrder.orderCode,
      customerName,
      paymentMethod,
      items: cart.map((l) => ({
        sku: l.sku,
        name: l.name,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        lineTotal: l.unitPrice * l.quantity,
      })),
      subtotal,
      discount: clampedDiscount,
      tax: taxAmount,
      total: grandTotal,
      cashReceived,
      changeDue,
      createdAt: finalOrder.createdAt,
    });

    clearCart();
    setMobileCartOpen(false);
    setSubmitting(false);
    showToast(t('toastPosCompleted'));
  };

  const pageActions: PageAction[] = useMemo(
    () => [
      {
        id: 'pos-checkout',
        label:
          totalItemsCount > 0
            ? `${t('posOpenCart')} (${totalItemsCount})`
            : t('posCartTitle'),
        icon: ShoppingCart,
        primary: true,
        disabled: totalItemsCount === 0,
        onSelect: () => setMobileCartOpen(true),
      },
      {
        id: 'pos-clear',
        label: t('posClearCart'),
        icon: RotateCcw,
        tone: 'neutral',
        disabled: totalItemsCount === 0,
        onSelect: clearCart,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, totalItemsCount]
  );

  const cartPanelContent = (
    <div className="flex flex-col gap-4">
      {/* Cart Lines */}
      {cart.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          {t('posCartEmpty')}
        </div>
      ) : (
        <div className="divide-y divide-slate-200/70 rounded-xl border border-slate-200/80 dark:divide-white/[0.06] dark:border-white/10">
          {cart.map((line) => (
            <div key={line.productId} className="flex items-center justify-between gap-2.5 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                  {line.name}
                </p>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {formatMoneyWithConfig(line.unitPrice, configForm)} × {line.quantity}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateCartQty(line.productId, -1)}
                  aria-label="Decrease"
                  className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-7 text-center font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {line.quantity}
                </span>
                <button
                  type="button"
                  onClick={() => updateCartQty(line.productId, 1)}
                  aria-label="Increase"
                  className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeLine(line.productId)}
                  aria-label={t('actionDelete')}
                  className="ml-0.5 flex h-10 w-10 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Customer & Payment Method */}
      <div className="grid grid-cols-1 gap-3">
        <label className="block">
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('posSelectCustomer')}
          </span>
          <AppSelect
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
          >
            <option value="walk-in">{t('posWalkInCustomer')}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ''}
              </option>
            ))}
          </AppSelect>
        </label>

        <div>
          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
            {t('posPaymentMethod')}
          </span>
          <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3">
            {(
              [
                ['cash', t('payMethodCash'), Banknote],
                ['bank_transfer', t('payMethodBank'), Landmark],
                ['card', t('payMethodCard'), CreditCard],
              ] as const
            ).map(([key, label, Icon]) => {
              const active = paymentMethod === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPaymentMethod(key)}
                  className={cn(
                    'flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors',
                    active
                      ? 'border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-200'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/[0.04]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {posPromotions.length > 0 && (
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('promoApplyLabel')}
            </span>
            <AppSelect
              value={selectedPromoId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedPromoId(nextId);
                if (nextId) setDiscount(0);
              }}
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
            >
              <option value="">{t('promoSelectPlaceholder')}</option>
              {posPromotions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </AppSelect>
            {selectedPromo && subtotal < selectedPromo.minOrderValue && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                {t('promoNotEligible')} ({formatMoneyWithConfig(selectedPromo.minOrderValue, configForm)})
              </p>
            )}
          </label>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('posDiscount')} ({configForm.finance.baseCurrency})
            </span>
            <AppInput
              type="number"
              min={0}
              disabled={Boolean(selectedPromo)}
              value={selectedPromo ? promoDiscount : discount || ''}
              onChange={(e) => setDiscount(Math.max(0, Number(e.target.value) || 0))}
              placeholder="0"
              className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-65 dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
            />
          </label>
          {paymentMethod === 'cash' && (
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('posCashReceived')}
              </span>
              <AppInput
                type="number"
                min={0}
                value={cashReceivedInput}
                onChange={(e) => setCashReceivedInput(e.target.value)}
                placeholder={String(grandTotal)}
                className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#0e1118] dark:text-slate-100"
              />
            </label>
          )}
        </div>
      </div>

      {/* Totals Breakdown */}
      <div className="space-y-1.5 border-t border-slate-200/70 pt-3 text-xs dark:border-white/[0.06]">
        <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
          <span>{t('orderSubtotal')}</span>
          <span className="font-mono tabular-nums">
            {formatMoneyWithConfig(subtotal, configForm)}
          </span>
        </div>
        {clampedDiscount > 0 && (
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span>{t('posDiscount')}</span>
            <span className="font-mono tabular-nums">
              -{formatMoneyWithConfig(clampedDiscount, configForm)}
            </span>
          </div>
        )}
        {configForm.finance.taxEnabled && (
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>
              {t('posTaxLabel')} ({configForm.finance.taxRate}%
              {configForm.finance.taxInclusive ? ` · ${t('posTaxIncludedHint')}` : ''})
            </span>
            <span className="font-mono tabular-nums">
              {formatMoneyWithConfig(taxAmount, configForm)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-slate-200/70 pt-2 text-sm font-semibold text-slate-900 dark:border-white/[0.06] dark:text-white">
          <span>{t('finPreviewGrandTotal')}</span>
          <span className="font-mono text-base tabular-nums text-indigo-600 dark:text-indigo-400">
            {formatMoneyWithConfig(grandTotal, configForm)}
          </span>
        </div>
        {paymentMethod === 'cash' && changeDue > 0 && (
          <div className="flex items-center justify-between text-xs text-emerald-600 dark:text-emerald-400">
            <span>{t('posChangeDue')}</span>
            <span className="font-mono font-medium tabular-nums">
              {formatMoneyWithConfig(changeDue, configForm)}
            </span>
          </div>
        )}
      </div>

      {/* Checkout Action */}
      <button
        type="button"
        disabled={cart.length === 0 || submitting}
        onClick={() => void handleCompleteSale()}
        className="btn-glass-primary min-h-[44px] w-full gap-2 px-4 text-sm disabled:opacity-45"
      >
        <Check className="h-4 w-4" />
        <span>{t('posCheckoutBtn')}</span>
      </button>
    </div>
  );

  return (
    <Page
      title={t('posTitle')}
      subtitle={t('posSubtitle')}
      actions={pageActions}
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('posSearchPlaceholder')}
      filters={
        <div className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-slate-200/80 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/[0.04]">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={cn(
              'h-7 shrink-0 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap',
              categoryFilter === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            )}
          >
            {t('posAllCategories')}
          </button>
          {productCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={cn(
                'h-7 shrink-0 rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap',
                categoryFilter === cat.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-white/12 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              )}
            >
              {resolveLocalized(cat.name, locale, defaultContentLocale)}
            </button>
          ))}
        </div>
      }
    >
      <BentoGrid>
        {/* Left Catalog Grid */}
        <BentoCard span={7} spanSm={6} blur flush>
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
            {filteredProducts.map((product) => {
              const inCart = cart.find((l) => l.productId === product.id);
              const outOfStock = product.stock <= 0;
              return (
                <button
                  key={product.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(product)}
                  className={cn(
                    'group relative flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors',
                    inCart
                      ? 'border-indigo-500/70 bg-indigo-500/[0.06]'
                      : 'border-slate-200/80 bg-white/80 hover:border-indigo-500/40 dark:border-white/[0.08] dark:bg-white/[0.02] dark:hover:border-indigo-400/40',
                    outOfStock && 'cursor-not-allowed opacity-50'
                  )}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-400">{product.sku}</span>
                      {inCart && (
                        <span className="font-mono text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                          ×{inCart.quantity}
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 line-clamp-2 text-[13px] font-medium text-slate-900 dark:text-slate-100">
                      {resolveLocalized(product.name, locale, defaultContentLocale)}
                    </h3>
                  </div>

                  <div className="mt-3 flex items-end justify-between border-t border-slate-200/60 pt-2.5 dark:border-white/[0.06]">
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyWithConfig(product.price, configForm)}
                    </span>
                    <span
                      className={cn(
                        'font-mono text-[11px] tabular-nums',
                        outOfStock
                          ? 'text-rose-500'
                          : product.stock <= product.lowStockThreshold
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      )}
                    >
                      {outOfStock ? t('posOutOfStock') : `${t('posStockLeft')}: ${product.stock}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </BentoCard>

        {/* Right Sticky Desktop Register (>= 1024px only; mobile & portrait tablet use sticky bar + Slideover) */}
        <BentoCard
          span={5}
          spanSm={6}
          solid
          className="hidden lg:flex lg:flex-col"
          title={t('posCartTitle')}
          subtitle={
            totalItemsCount > 0
              ? `${totalItemsCount} ${t('posItemsUnit')}`
              : companyBrandName
          }
          action={
            cart.length > 0 ? (
              <button
                type="button"
                onClick={clearCart}
                className="text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400"
              >
                {t('posClearCart')}
              </button>
            ) : undefined
          }
        >
          {cartPanelContent}
        </BentoCard>
      </BentoGrid>

      {/* Sticky Mobile / Portrait Tablet Cart Bar (< 1024px) */}
      <div className="sticky bottom-2 z-20 mt-3 lg:hidden">
        <div className="tm-chrome-glass flex items-center justify-between gap-3 rounded-xl border border-[var(--tm-hairline-strong)] px-3.5 py-2.5 shadow-lg">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {totalItemsCount > 0
                ? `${totalItemsCount} ${t('posItemsUnit')}`
                : t('posCartTitle')}
            </p>
            <p className="truncate font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-white">
              {formatMoneyWithConfig(grandTotal, configForm)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="btn-glass-primary min-h-[40px] shrink-0 gap-1.5 px-4 text-xs"
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            <span>
              {totalItemsCount > 0 ? `${t('posOpenCart')} (${totalItemsCount})` : t('posCartTitle')}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Cart Slideover */}
      <ResponsiveSlideover
        open={mobileCartOpen}
        onClose={() => setMobileCartOpen(false)}
        title={t('posCartTitle')}
        description={`${totalItemsCount} ${t('posItemsUnit')}`}
        size="md"
      >
        {cartPanelContent}
      </ResponsiveSlideover>

      {/* Sales Receipt Modal */}
      <ResponsiveModal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title={t('posReceiptTitle')}
        description={t('posReceiptSubtitle')}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-slate-200 px-4 text-xs font-normal text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/8"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t('posPrintReceipt')}</span>
            </button>
            <button
              type="button"
              onClick={() => setReceipt(null)}
              className="btn-glass-primary min-h-[40px] gap-1.5 px-4"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t('posNewSale')}</span>
            </button>
          </>
        }
      >
        {receipt && (
          <div className="space-y-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs dark:border-white/10 dark:bg-white/[0.02]">
            <div className="border-b border-dashed border-slate-300 pb-3 text-center dark:border-white/15">
              <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {companyBrandName}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {companyAddress}
              </p>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {companyPhone}
              </p>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {receipt.orderCode}
              </span>
              <span className="font-mono tabular-nums">{receipt.createdAt}</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('posSelectCustomer')}:{' '}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {receipt.customerName}
              </span>
            </div>

            <div className="divide-y divide-slate-200/70 border-y border-dashed border-slate-300 py-2 dark:divide-white/[0.06] dark:border-white/15">
              {receipt.items.map((it) => (
                <div key={it.sku} className="flex items-start justify-between gap-2 py-1.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100">{it.name}</p>
                    <p className="font-mono text-[11px] tabular-nums text-slate-500">
                      {it.quantity} × {formatMoneyWithConfig(it.unitPrice, configForm)}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {formatMoneyWithConfig(it.lineTotal, configForm)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-slate-500">
                <span>{t('orderSubtotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatMoneyWithConfig(receipt.subtotal, configForm)}
                </span>
              </div>
              {receipt.discount > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>{t('posDiscount')}</span>
                  <span className="font-mono tabular-nums">
                    -{formatMoneyWithConfig(receipt.discount, configForm)}
                  </span>
                </div>
              )}
              {receipt.tax > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>{t('posTaxLabel')}</span>
                  <span className="font-mono tabular-nums">
                    {formatMoneyWithConfig(receipt.tax, configForm)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                <span>{t('finPreviewGrandTotal')}</span>
                <span className="font-mono tabular-nums">
                  {formatMoneyWithConfig(receipt.total, configForm)}
                </span>
              </div>
              {receipt.paymentMethod === 'cash' && (
                <>
                  <div className="flex justify-between text-slate-500">
                    <span>{t('posCashReceived')}</span>
                    <span className="font-mono tabular-nums">
                      {formatMoneyWithConfig(receipt.cashReceived, configForm)}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>{t('posChangeDue')}</span>
                    <span className="font-mono tabular-nums">
                      {formatMoneyWithConfig(receipt.changeDue, configForm)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </ResponsiveModal>
    </Page>
  );
}
