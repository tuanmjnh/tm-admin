'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, Trash2, TrendingDown } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { resolveLocalized } from '@/lib/i18n/messages';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import {
  formatVnd,
  type OrderItem,
  type ProductItem,
  type PurchaseOrderItem,
  type SupplierItem,
  type WarehouseItem,
} from '../../types';

interface SupplierPriceRecord {
  supplierId: string;
  supplierName: string;
  unitCost: number;
  poCode: string;
  orderedDate: string;
}

interface PriceHistoryPayload {
  byProductId: Record<string, SupplierPriceRecord[]>;
  bySku: Record<string, SupplierPriceRecord[]>;
}

interface PoLineDraft {
  id: string;
  productId: string;
  variantSku: string;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrderFormWorkspaceProps {
  suppliers: SupplierItem[];
  products: ProductItem[];
  warehouses: WarehouseItem[];
  orders: OrderItem[];
  dbConnected: boolean;
  onBack: () => void;
  onCreated: (item: PurchaseOrderItem) => void;
}

function makePoLineId(): string {
  return `pol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function PurchaseOrderFormWorkspace({
  suppliers,
  products,
  warehouses,
  orders,
  dbConnected,
  onBack,
  onCreated,
}: PurchaseOrderFormWorkspaceProps) {
  const { locale, t, defaultContentLocale } = useI18n();

  const defaultWhId = useMemo(
    () => warehouses.find((w) => w.isDefault)?.id ?? warehouses[0]?.id ?? '',
    [warehouses]
  );

  const [supplierId, setSupplierId] = useState<string>(suppliers[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState<string>(defaultWhId);
  const [status, setStatus] = useState<'draft' | 'ordered' | 'received'>('ordered');
  const [linkedOrderId, setLinkedOrderId] = useState('');
  const [packageCode, setPackageCode] = useState('');
  const [orderedDate, setOrderedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryPayload>({
    byProductId: {},
    bySku: {},
  });

  const [lines, setLines] = useState<PoLineDraft[]>(() => {
    const first = products[0];
    if (!first) return [];
    const firstVariant = first.variants?.[0];
    const defaultCost =
      firstVariant?.costPrice && firstVariant.costPrice > 0
        ? firstVariant.costPrice
        : first.costPrice && first.costPrice > 0
          ? first.costPrice
          : Math.round((firstVariant?.price || first.price) * 0.65);
    return [
      {
        id: makePoLineId(),
        productId: first.id,
        variantSku: firstVariant?.sku ?? '',
        quantity: 10,
        unitCost: defaultCost,
      },
    ];
  });

  useEffect(() => {
    if (!dbConnected) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/purchasing/price-history', { cache: 'no-store' });
        if (!cancelled && res.ok) {
          const data = await res.json();
          setPriceHistory({
            byProductId: data?.byProductId ?? {},
            bySku: data?.bySku ?? {},
          });
        }
      } catch {
        // Optional supplier comparison data
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dbConnected]);

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) ?? null,
    [suppliers, supplierId]
  );

  const productById = useMemo(() => {
    const m = new Map<string, ProductItem>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const resolvedLines = useMemo(() => {
    return lines.map((line) => {
      const prod = productById.get(line.productId) ?? null;
      const variants = prod?.variants ?? [];
      const matchedVariant =
        variants.length > 0
          ? variants.find(
              (v) => v.sku.toUpperCase() === (line.variantSku || '').trim().toUpperCase()
            ) ?? variants[0]
          : null;
      const effectiveVariantSku = matchedVariant ? matchedVariant.sku.toUpperCase() : '';
      const qty = Math.max(1, Math.round(line.quantity || 1));
      const cost = Math.max(0, Math.round(line.unitCost || 0));
      const productName = prod
        ? matchedVariant
          ? `${resolveLocalized(prod.name, locale, defaultContentLocale)} (${matchedVariant.label})`
          : resolveLocalized(prod.name, locale, defaultContentLocale)
        : '';

      // Find cheapest historical price from ANOTHER supplier for this product/variant/SKU
      let cheaperOffer: SupplierPriceRecord | null = null;
      if (prod && cost > 0) {
        const candidates = [
          ...(effectiveVariantSku ? (priceHistory.bySku[effectiveVariantSku] ?? []) : []),
          ...(priceHistory.byProductId[prod.id] ?? []),
          ...(prod.sku ? (priceHistory.bySku[prod.sku.toUpperCase()] ?? []) : []),
        ];
        const otherSupplierOffers = candidates.filter((rec) => {
          if (rec.unitCost <= 0 || rec.unitCost >= cost) return false;
          if (supplierId && rec.supplierId && rec.supplierId === supplierId) return false;
          if (
            selectedSupplier &&
            rec.supplierName.toLowerCase() === selectedSupplier.name.toLowerCase()
          ) {
            return false;
          }
          return true;
        });
        if (otherSupplierOffers.length > 0) {
          otherSupplierOffers.sort((a, b) => a.unitCost - b.unitCost);
          cheaperOffer = otherSupplierOffers[0];
        }
      }

      return {
        ...line,
        prod,
        matchedVariant,
        effectiveVariantSku,
        productName,
        quantity: qty,
        unitCost: cost,
        lineTotal: qty * cost,
        cheaperOffer,
      };
    });
  }, [
    lines,
    productById,
    locale,
    defaultContentLocale,
    priceHistory,
    supplierId,
    selectedSupplier,
  ]);

  const validLines = useMemo(
    () => resolvedLines.filter((l) => Boolean(l.prod)),
    [resolvedLines]
  );
  const totalAmount = validLines.reduce((s, l) => s + l.lineTotal, 0);
  const totalUnits = validLines.reduce((s, l) => s + l.quantity, 0);
  const cheaperAlertsCount = resolvedLines.filter((l) => Boolean(l.cheaperOffer)).length;

  const handleAddLine = () => {
    const usedIds = new Set(lines.map((l) => l.productId));
    const nextProd = products.find((p) => !usedIds.has(p.id)) ?? products[0];
    if (!nextProd) return;
    const nextVar = nextProd.variants?.[0];
    const defaultCost =
      nextVar?.costPrice && nextVar.costPrice > 0
        ? nextVar.costPrice
        : nextProd.costPrice && nextProd.costPrice > 0
          ? nextProd.costPrice
          : Math.round((nextVar?.price || nextProd.price) * 0.65);
    setLines((prev) => [
      ...prev,
      {
        id: makePoLineId(),
        productId: nextProd.id,
        variantSku: nextVar?.sku ?? '',
        quantity: 10,
        unitCost: defaultCost,
      },
    ]);
  };

  const handleFillFromLinkedOrder = () => {
    const found = orders.find((o) => o.id === linkedOrderId);
    if (!found || found.items.length === 0) return;
    const mapped = found.items
      .filter((l) => products.some((p) => p.id === l.productId))
      .map((l) => {
        const prod = productById.get(l.productId);
        const variant =
          prod?.variants?.find(
            (v) => v.sku.toUpperCase() === (l.variantSku || l.sku || '').trim().toUpperCase()
          ) ?? prod?.variants?.[0];
        const cost =
          variant?.costPrice && variant.costPrice > 0
            ? variant.costPrice
            : prod?.costPrice && prod.costPrice > 0
              ? prod.costPrice
              : Math.round(l.unitPrice * 0.7);
        return {
          id: makePoLineId(),
          productId: l.productId,
          variantSku: variant?.sku ?? l.variantSku ?? '',
          quantity: Math.max(1, l.quantity),
          unitCost: cost,
        };
      });
    if (mapped.length > 0) setLines(mapped);
  };

  const handleSubmit = async () => {
    if (!selectedSupplier || validLines.length === 0) return;
    setSaving(true);
    setErrorMsg(null);

    const selectedWh = warehouses.find((w) => w.id === warehouseId);
    const linkedOrder = orders.find((o) => o.id === linkedOrderId);

    const payload = {
      supplierId: selectedSupplier.id,
      supplierName: selectedSupplier.name,
      warehouseId: selectedWh?.id ?? '',
      warehouseName: selectedWh?.name ?? '',
      linkedOrderId: linkedOrder?.id ?? '',
      linkedOrderCode: linkedOrder?.orderCode ?? '',
      packageCode: packageCode.trim() || linkedOrder?.packageCode || '',
      orderedDate: orderedDate.trim(),
      expectedDeliveryDate: expectedDeliveryDate.trim(),
      items: validLines.map((l) => ({
        productId: l.prod!.id,
        sku: l.prod!.sku,
        ...(l.effectiveVariantSku ? { variantSku: l.effectiveVariantSku } : {}),
        productName: l.productName,
        quantity: l.quantity,
        unitCost: l.unitCost,
      })),
      status,
      note: note.trim(),
    };

    if (dbConnected) {
      try {
        const res = await apiFetch('/api/purchasing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.item) {
          setErrorMsg(data?.error || t('portalApiError'));
          setSaving(false);
          return;
        }
        onCreated(data.item as PurchaseOrderItem);
        setSaving(false);
        return;
      } catch {
        setErrorMsg(t('portalApiError'));
        setSaving(false);
        return;
      }
    }

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const created: PurchaseOrderItem = {
      id: `po-${Date.now()}`,
      poCode: `PN-2611-${String(Math.floor(1000 + Math.random() * 9000))}`,
      supplierId: selectedSupplier.id,
      supplierName: selectedSupplier.name,
      warehouseId: payload.warehouseId,
      warehouseName: payload.warehouseName,
      linkedOrderId: payload.linkedOrderId,
      linkedOrderCode: payload.linkedOrderCode,
      packageCode: payload.packageCode,
      orderedDate: payload.orderedDate,
      expectedDeliveryDate: payload.expectedDeliveryDate,
      items: validLines.map((l) => ({
        productId: l.prod!.id,
        sku: l.prod!.sku,
        ...(l.effectiveVariantSku ? { variantSku: l.effectiveVariantSku } : {}),
        productName: l.productName,
        quantity: l.quantity,
        receivedQuantity: status === 'received' ? l.quantity : 0,
        rejectedQuantity: 0,
        unitCost: l.unitCost,
        lineTotal: l.lineTotal,
      })),
      total: totalAmount,
      status,
      receivedAt: status === 'received' ? `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}` : null,
      note: payload.note,
      createdAt: `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`,
    };
    onCreated(created);
    setSaving(false);
  };

  return (
    <FormWorkspace
      title={t('createPOTitle')}
      subtitle={t('createPODesc')}
      onBack={onBack}
      onSave={handleSubmit}
      saveLabel={t('actionCreatePO')}
      saving={saving}
      saveDisabled={!selectedSupplier || validLines.length === 0}
      sidebar={
        <>
          <FormSection title={t('poSummarySectionTitle')}>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{t('fieldSupplier')}</dt>
                <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {selectedSupplier?.name || '—'}
                </dd>
              </div>
              {selectedSupplier && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">{t('poSupplierCurrentDebt')}</dt>
                  <dd className="font-mono font-medium tabular-nums text-amber-600 dark:text-amber-400">
                    {formatVnd(selectedSupplier.debtBalance, locale)}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2.5">
                <dt className="text-slate-500 dark:text-slate-400">{t('invVoucherTotalLines')}</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {validLines.length} SKU ({totalUnits} SP)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="font-medium text-slate-700 dark:text-slate-200">{t('colPOCost')}</dt>
                <dd className="font-mono text-base font-medium tabular-nums text-slate-900 dark:text-white">
                  {formatVnd(totalAmount, locale)}
                </dd>
              </div>
            </dl>

            {cheaperAlertsCount > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
                <TrendingDown className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {t('poCheaperSummaryPrefix')} {cheaperAlertsCount} {t('poCheaperSummarySuffix')}
                </span>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </FormSection>

          <FormSection title={t('fieldOrderNote')}>
            <FormField label={t('fieldOrderNote')}>
              <AppTextarea
                rows={4}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('poNotePlaceholder')}
                className="text-xs"
              />
            </FormField>
          </FormSection>
        </>
      }
    >
      {/* Section 1: Supplier, Warehouse & Status */}
      <FormSection title={t('poBasicSectionTitle')} description={t('poBasicSectionDesc')}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label={t('fieldSupplier')} required>
            <AppSelect
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="h-9 text-xs"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.supplierCode})
                </option>
              ))}
            </AppSelect>
          </FormField>

          {warehouses.length > 0 && (
            <FormField label={t('poFieldWarehouse')}>
              <AppSelect
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="h-9 text-xs"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </AppSelect>
            </FormField>
          )}

          <FormField label={t('colStatus')}>
            <AppSelect
              value={status}
              onChange={(e) => setStatus(e.target.value as 'draft' | 'ordered' | 'received')}
              className="h-9 text-xs"
            >
              <option value="ordered">{t('poStatusOrdered')}</option>
              <option value="draft">{t('poStatusDraft')}</option>
              <option value="received">{t('poStatusReceived')}</option>
            </AppSelect>
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[var(--tm-hairline)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <FormField label={t('poFieldLinkedOrder')} className="sm:col-span-2">
            <div className="flex items-center gap-1.5">
              <AppSelect
                value={linkedOrderId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setLinkedOrderId(nextId);
                  const found = orders.find((o) => o.id === nextId);
                  if (found?.packageCode) setPackageCode(found.packageCode);
                }}
                className="h-9 flex-1 text-xs"
              >
                <option value="">{t('poNoLinkedOrder')}</option>
                {orders
                  .filter((o) => o.status !== 'cancelled')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.orderCode}
                      {o.packageCode ? ` [${o.packageCode}]` : ''} · {o.customerName}
                    </option>
                  ))}
              </AppSelect>
              {linkedOrderId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleFillFromLinkedOrder}
                  className="h-9 shrink-0 rounded-md px-2.5 text-xs font-normal"
                >
                  {t('poFillFromOrderBtn')}
                </Button>
              )}
            </div>
          </FormField>

          <FormField label={t('poFieldPackageCode')}>
            <AppInput
              type="text"
              maxLength={80}
              value={packageCode}
              onChange={(e) => setPackageCode(e.target.value)}
              placeholder={t('orderFieldPackageCodePlaceholder')}
              className="h-9 font-mono text-xs"
            />
          </FormField>

          <FormField label={t('poFieldExpectedDelivery')}>
            <AppInput
              type="date"
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label={t('poFieldOrderedDate')}>
            <AppInput
              type="date"
              value={orderedDate}
              onChange={(e) => setOrderedDate(e.target.value)}
              className="h-9 font-mono text-xs"
            />
          </FormField>
        </div>
      </FormSection>

      {/* Section 2: Line Items & Cheaper Supplier Comparison */}
      <FormSection
        title={t('orderItemsList')}
        description={t('poItemsSectionDesc')}
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddLine}
            disabled={products.length === 0}
            className="h-8 gap-1.5 rounded-md font-normal"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('orderAddLine')}</span>
          </Button>
        }
      >
        <div className="space-y-3">
          {resolvedLines.map((line, idx) => {
            const matchedCheaperSupplier = line.cheaperOffer
              ? suppliers.find(
                  (s) =>
                    (line.cheaperOffer?.supplierId && s.id === line.cheaperOffer.supplierId) ||
                    s.name.toLowerCase() === line.cheaperOffer?.supplierName.toLowerCase()
                )
              : null;

            return (
              <div
                key={line.id}
                className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3"
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-5">
                    <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      #{idx + 1} · {t('colProduct')}
                    </span>
                    <AppSelect
                      value={line.productId}
                      onChange={(e) => {
                        const nextProd = productById.get(e.target.value);
                        const nextVar = nextProd?.variants?.[0];
                        const nextCost =
                          nextVar?.costPrice && nextVar.costPrice > 0
                            ? nextVar.costPrice
                            : nextProd?.costPrice && nextProd.costPrice > 0
                              ? nextProd.costPrice
                              : nextProd
                                ? Math.round((nextVar?.price || nextProd.price) * 0.65)
                                : line.unitCost;
                        setLines((prev) =>
                          prev.map((x) =>
                            x.id === line.id
                              ? {
                                  ...x,
                                  productId: e.target.value,
                                  variantSku: nextVar?.sku ?? '',
                                  unitCost: nextCost,
                                }
                              : x
                          )
                        );
                      }}
                      className="h-9 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {resolveLocalized(p.name, locale, defaultContentLocale)}
                        </option>
                      ))}
                    </AppSelect>
                    {line.prod?.variants && line.prod.variants.length > 0 && (
                      <div className="mt-1.5">
                        <AppSelect
                          value={line.effectiveVariantSku || line.prod.variants[0]?.sku || ''}
                          onChange={(e) => {
                            const nextSku = e.target.value;
                            const nextVar = line.prod?.variants?.find(
                              (v) => v.sku.toUpperCase() === nextSku.toUpperCase()
                            );
                            setLines((prev) =>
                              prev.map((x) =>
                                x.id === line.id
                                  ? {
                                      ...x,
                                      variantSku: nextSku,
                                      unitCost:
                                        nextVar?.costPrice && nextVar.costPrice > 0
                                          ? nextVar.costPrice
                                          : x.unitCost,
                                    }
                                  : x
                              )
                            );
                          }}
                          className="h-8 text-[11px]"
                        >
                          {line.prod.variants.map((v) => (
                            <option key={v.sku} value={v.sku}>
                              {v.sku} · {v.label} ({formatVnd(v.costPrice || line.prod?.costPrice || 0, locale)})
                            </option>
                          ))}
                        </AppSelect>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      {t('invFieldQuantity')}
                    </span>
                    <AppInput
                      type="number"
                      min={1}
                      value={line.quantity}
                      onChange={(e) => {
                        const nextQty = Math.max(1, Math.round(Number(e.target.value) || 1));
                        setLines((prev) =>
                          prev.map((x) => (x.id === line.id ? { ...x, quantity: nextQty } : x))
                        );
                      }}
                      className="h-9 text-right font-mono text-xs tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      {t('poFieldUnitCost')}
                    </span>
                    <AppInput
                      type="number"
                      min={0}
                      value={line.unitCost}
                      onChange={(e) => {
                        const nextCost = Math.max(0, Math.round(Number(e.target.value) || 0));
                        setLines((prev) =>
                          prev.map((x) => (x.id === line.id ? { ...x, unitCost: nextCost } : x))
                        );
                      }}
                      className="h-9 text-right font-mono text-xs tabular-nums"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 sm:col-span-2 sm:justify-end">
                    <span className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                      {formatVnd(line.lineTotal, locale)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                      aria-label={t('actionDelete')}
                      className="h-9 w-9 shrink-0 rounded-md p-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Cheaper Supplier Price Alert */}
                {line.cheaperOffer && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                    <div className="flex items-center gap-1.5">
                      <TrendingDown className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>{line.cheaperOffer.supplierName}</strong>{' '}
                        {t('poCheaperOfferAt')}{' '}
                        <span className="font-mono font-medium tabular-nums">
                          {formatVnd(line.cheaperOffer.unitCost, locale)}
                        </span>{' '}
                        ({t('poCheaperSavings')}{' '}
                        <span className="font-mono font-medium tabular-nums">
                          {formatVnd(line.unitCost - line.cheaperOffer.unitCost, locale)}
                        </span>
                        {line.cheaperOffer.poCode ? ` · ${line.cheaperOffer.poCode}` : ''})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const targetCost = line.cheaperOffer!.unitCost;
                          setLines((prev) =>
                            prev.map((x) =>
                              x.id === line.id ? { ...x, unitCost: targetCost } : x
                            )
                          );
                        }}
                        className="h-6 rounded-md border-amber-500/40 bg-transparent px-2 text-[11px] font-normal text-amber-700 hover:bg-amber-500/15 dark:text-amber-200"
                      >
                        {t('poApplyCheaperPriceBtn')}
                      </Button>
                      {matchedCheaperSupplier && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setSupplierId(matchedCheaperSupplier.id)}
                          className="h-6 rounded-md border-amber-500/40 bg-transparent px-2 text-[11px] font-normal text-amber-700 hover:bg-amber-500/15 dark:text-amber-200"
                        >
                          {t('poSwitchSupplierBtn')}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </FormSection>
    </FormWorkspace>
  );
}
