'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { matchesSearch } from '@/lib/search';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  Barcode,
  ClipboardCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { resolveLocalized } from '@/lib/i18n/messages';
import { FormField, FormSection, FormWorkspace } from '@/components/tm-ui/FormWorkspace';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import type {
  ProductItem,
  StockMovementItem,
  WarehouseItem,
  WarehouseProductBalanceItem,
} from '../../types';

export interface StockVoucherWorkspaceProps {
  products: ProductItem[];
  warehouses: WarehouseItem[];
  dbConnected: boolean;
  initialType?: StockMovementItem['type'];
  initialProductId?: string;
  initialVariantSku?: string;
  initialWarehouseId?: string;
  onBack: () => void;
  onSaved: (result: {
    voucherCode: string;
    type: StockMovementItem['type'];
    items: StockMovementItem[];
    productUpdates: Array<{ productId: string; stock: number }>;
  }) => void;
  showToast: (msg: string) => void;
}

interface VoucherLineDraft {
  id: string;
  productId: string;
  variantSku: string;
  quantity: number;
  note: string;
}

function makeLineId(): string {
  return `vl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function resolveInitialVariantSku(prod: ProductItem | undefined, preferred?: string): string {
  if (!prod?.variants || prod.variants.length === 0) return '';
  if (preferred) {
    const matched = prod.variants.find(
      (v) => v.sku.toUpperCase() === preferred.trim().toUpperCase()
    );
    if (matched) return matched.sku;
  }
  return prod.variants[0]?.sku ?? '';
}

export function StockVoucherWorkspace({
  products,
  warehouses,
  dbConnected,
  initialType = 'import',
  initialProductId,
  initialVariantSku,
  initialWarehouseId,
  onBack,
  onSaved,
  showToast,
}: StockVoucherWorkspaceProps) {
  const { locale, t, defaultContentLocale } = useI18n();

  const defaultSourceWhId = useMemo(
    () =>
      initialWarehouseId ||
      warehouses.find((w) => w.isDefault)?.id ||
      warehouses[0]?.id ||
      '',
    [initialWarehouseId, warehouses]
  );

  const defaultDestWhId = useMemo(
    () =>
      warehouses.find((w) => w.id !== defaultSourceWhId)?.id ||
      warehouses[1]?.id ||
      '',
    [warehouses, defaultSourceWhId]
  );

  const [mvType, setMvType] = useState<StockMovementItem['type']>(initialType);
  const [mvDirection, setMvDirection] = useState<'in' | 'out'>('in');
  const [warehouseId, setWarehouseId] = useState<string>(defaultSourceWhId);
  const [toWarehouseId, setToWarehouseId] = useState<string>(defaultDestWhId);
  const [referenceCode, setReferenceCode] = useState('');
  const [note, setNote] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [balancesByProduct, setBalancesByProduct] = useState<Record<string, Record<string, number>>>(
    {}
  );
  const [balancesByVariant, setBalancesByVariant] = useState<
    Record<string, Record<string, Record<string, number>>>
  >({});

  const [lines, setLines] = useState<VoucherLineDraft[]>(() => {
    const startProd =
      (initialProductId ? products.find((p) => p.id === initialProductId) : undefined) ??
      products[0];
    if (!startProd) return [];
    return [
      {
        id: makeLineId(),
        productId: startProd.id,
        variantSku: resolveInitialVariantSku(startProd, initialVariantSku),
        quantity: 1,
        note: '',
      },
    ];
  });

  useEffect(() => {
    if (!dbConnected) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/inventory/balances', { cache: 'no-store' });
        if (!cancelled && res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.items)) {
            const map: Record<string, Record<string, number>> = {};
            const varMap: Record<string, Record<string, Record<string, number>>> = {};
            for (const item of data.items as WarehouseProductBalanceItem[]) {
              map[item.productId] = item.byWarehouse ?? {};
              if (item.byVariantWarehouse) {
                varMap[item.productId] = item.byVariantWarehouse;
              }
            }
            setBalancesByProduct(map);
            setBalancesByVariant(varMap);
          }
        }
      } catch {
        // Optional per-warehouse preview
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dbConnected]);

  const productById = useMemo(() => {
    const m = new Map<string, ProductItem>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const sourceWh = useMemo(
    () => warehouses.find((w) => w.id === warehouseId) ?? null,
    [warehouses, warehouseId]
  );
  const destWh = useMemo(
    () => warehouses.find((w) => w.id === toWarehouseId) ?? null,
    [warehouses, toWarehouseId]
  );

  const isDeductingGlobal =
    mvType === 'export' || (mvType === 'adjust' && mvDirection === 'out');
  const isDeductingSourceWh =
    mvType === 'export' || mvType === 'transfer' || (mvType === 'adjust' && mvDirection === 'out');

  const resolvedLines = useMemo(() => {
    // Track cumulative deduction per product & per variant for accurate projected stock
    const qtyByProd = new Map<string, number>();
    const qtyByVariantKey = new Map<string, number>();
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

      const prevProdAccum = qtyByProd.get(line.productId) ?? 0;
      qtyByProd.set(line.productId, prevProdAccum + qty);

      const vKey = `${line.productId}::${effectiveVariantSku}`;
      const prevVarAccum = qtyByVariantKey.get(vKey) ?? 0;
      qtyByVariantKey.set(vKey, prevVarAccum + qty);

      const globalCurrent = prod?.stock ?? 0;
      const variantCurrent = matchedVariant ? matchedVariant.stock : null;

      const whCurrent =
        prod && warehouseId
          ? effectiveVariantSku &&
            balancesByVariant[prod.id]?.[effectiveVariantSku]?.[warehouseId] !== undefined
            ? balancesByVariant[prod.id][effectiveVariantSku][warehouseId]
            : (balancesByProduct[prod.id]?.[warehouseId] ?? null)
          : null;

      const destWhCurrent =
        prod && mvType === 'transfer' && toWarehouseId
          ? effectiveVariantSku &&
            balancesByVariant[prod.id]?.[effectiveVariantSku]?.[toWarehouseId] !== undefined
            ? balancesByVariant[prod.id][effectiveVariantSku][toWarehouseId]
            : (balancesByProduct[prod.id]?.[toWarehouseId] ?? null)
          : null;

      const deltaSign =
        mvType === 'import'
          ? 1
          : mvType === 'export'
            ? -1
            : mvType === 'adjust'
              ? mvDirection === 'out'
                ? -1
                : 1
              : 0;

      const totalForProd = prevProdAccum + qty;
      const totalForKey = prevVarAccum + qty;
      const globalAfter = globalCurrent + deltaSign * totalForProd;
      const variantAfter =
        variantCurrent !== null ? variantCurrent + deltaSign * totalForKey : null;

      const insufficientGlobal =
        isDeductingGlobal &&
        (globalAfter < 0 || (variantAfter !== null && variantAfter < 0));
      const insufficientWarehouse =
        isDeductingSourceWh && whCurrent !== null && whCurrent - totalForKey < 0;
      const insufficient = insufficientGlobal || insufficientWarehouse;

      return {
        ...line,
        prod,
        matchedVariant,
        effectiveVariantSku,
        qty,
        productName: prod
          ? matchedVariant
            ? `${resolveLocalized(prod.name, locale, defaultContentLocale)} (${matchedVariant.label})`
            : resolveLocalized(prod.name, locale, defaultContentLocale)
          : '',
        globalCurrent,
        globalAfter,
        variantCurrent,
        variantAfter,
        whCurrent,
        destWhCurrent,
        insufficientWarehouse,
        insufficient,
      };
    });
  }, [
    lines,
    productById,
    warehouseId,
    toWarehouseId,
    balancesByProduct,
    balancesByVariant,
    mvType,
    mvDirection,
    isDeductingGlobal,
    isDeductingSourceWh,
    locale,
    defaultContentLocale,
  ]);

  const validLines = useMemo(
    () => resolvedLines.filter((l) => Boolean(l.prod)),
    [resolvedLines]
  );

  const hasInsufficient = resolvedLines.some((l) => l.insufficient);
  const sameTransferWarehouse =
    mvType === 'transfer' && (!destWh || !sourceWh || destWh.id === sourceWh.id);
  const totalUnits = validLines.reduce((sum, l) => sum + l.qty, 0);

  const handleAddLine = () => {
    const usedIds = new Set(lines.map((l) => l.productId));
    const nextProd = products.find((p) => !usedIds.has(p.id)) ?? products[0];
    if (!nextProd) return;
    setLines((prev) => [
      ...prev,
      {
        id: makeLineId(),
        productId: nextProd.id,
        variantSku: nextProd.variants?.[0]?.sku ?? '',
        quantity: 1,
        note: '',
      },
    ]);
    setErrorMsg(null);
  };

  const handleQuickScan = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = scanInput.trim().toLowerCase();
    if (!raw) return;

    // 1. Exact variant SKU / barcode match takes priority
    let matched: ProductItem | undefined;
    let matchedVarSku = '';
    for (const p of products) {
      const hit = p.variants?.find(
        (v) =>
          v.sku.toLowerCase() === raw ||
          (v.barcode && v.barcode.toLowerCase() === raw)
      );
      if (hit) {
        matched = p;
        matchedVarSku = hit.sku;
        break;
      }
    }

    // 2. Fallback to parent product SKU / barcode / name or variant label
    if (!matched) {
      matched = products.find(
        (p) =>
          p.sku.toLowerCase() === raw ||
          (p.barcode && p.barcode.toLowerCase() === raw) ||
          matchesSearch(
            raw,
            resolveLocalized(p.name, locale, defaultContentLocale),
            ...Object.values(p.name),
            ...(p.variants ?? []).map((v) => v.label)
          )
      );
      if (matched) {
        const labelVar = matched.variants?.find((v) => matchesSearch(raw, v.label));
        matchedVarSku = labelVar?.sku ?? matched.variants?.[0]?.sku ?? '';
      }
    }

    if (!matched) {
      showToast(t('invVoucherScanNotFound'));
      return;
    }

    setLines((prev) => {
      const existingIdx = prev.findIndex(
        (l) =>
          l.productId === matched!.id &&
          l.variantSku.toUpperCase() === matchedVarSku.toUpperCase()
      );
      if (existingIdx >= 0) {
        return prev.map((l, i) => (i === existingIdx ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          id: makeLineId(),
          productId: matched!.id,
          variantSku: matchedVarSku,
          quantity: 1,
          note: '',
        },
      ];
    });
    setScanInput('');
    setErrorMsg(null);
  };

  const handleSubmit = async () => {
    if (!sourceWh || validLines.length === 0) return;
    if (sameTransferWarehouse) {
      setErrorMsg(t('invErrorSameWarehouse'));
      return;
    }
    if (hasInsufficient) {
      const whIssue = resolvedLines.some((l) => l.insufficientWarehouse);
      setErrorMsg(whIssue ? t('invErrorWarehouseStock') : t('invErrorNegativeStock'));
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const payload = {
      type: mvType,
      direction: mvDirection,
      warehouseId: sourceWh.id,
      warehouseName: sourceWh.name,
      toWarehouseId: mvType === 'transfer' ? (destWh?.id ?? '') : '',
      toWarehouseName: mvType === 'transfer' ? (destWh?.name ?? '') : '',
      referenceCode: referenceCode.trim(),
      note: note.trim(),
      items: validLines.map((l) => ({
        productId: l.prod!.id,
        productSku: l.prod!.sku,
        ...(l.effectiveVariantSku ? { variantSku: l.effectiveVariantSku } : {}),
        productName: l.productName,
        quantity: l.qty,
        note: l.note.trim(),
      })),
    };

    if (dbConnected) {
      try {
        const res = await apiFetch('/api/inventory/movements/batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorMsg(data?.error || t('portalApiError'));
          setSaving(false);
          return;
        }
        onSaved({
          voucherCode: String(data?.voucherCode ?? ''),
          type: mvType,
          items: Array.isArray(data?.items) ? (data.items as StockMovementItem[]) : [],
          productUpdates: Array.isArray(data?.productUpdates)
            ? (data.productUpdates as Array<{ productId: string; stock: number }>)
            : [],
        });
        setSaving(false);
        return;
      } catch {
        setErrorMsg(t('portalApiError'));
        setSaving(false);
        return;
      }
    }

    // Offline fallback
    const prefix =
      mvType === 'import'
        ? 'NK'
        : mvType === 'export'
          ? 'XK'
          : mvType === 'transfer'
            ? 'CK'
            : 'KK';
    const voucherCode = `${prefix}-2611-${String(Date.now()).slice(-4)}`;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const createdAt = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} · ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const localMovements: StockMovementItem[] = [];
    const localUpdates: Array<{ productId: string; stock: number }> = [];

    validLines.forEach((l, idx) => {
      const suffix = validLines.length > 1 ? `-${idx + 1}` : '';
      const delta =
        mvType === 'import'
          ? l.qty
          : mvType === 'export'
            ? -l.qty
            : mvType === 'adjust'
              ? mvDirection === 'out'
                ? -l.qty
                : l.qty
              : l.qty;
      const balanceAfter = Math.max(0, l.globalAfter);
      if (mvType !== 'transfer') {
        localUpdates.push({ productId: l.prod!.id, stock: balanceAfter });
      }
      localMovements.push({
        id: `mov-${Date.now()}-${idx}`,
        movementCode: mvType === 'transfer' ? `${voucherCode}${suffix}-OUT` : `${voucherCode}${suffix}`,
        type: mvType,
        productId: l.prod!.id,
        productSku: l.prod!.sku,
        ...(l.effectiveVariantSku ? { variantSku: l.effectiveVariantSku } : {}),
        productName: l.productName,
        warehouseId: sourceWh.id,
        warehouseName: sourceWh.name,
        toWarehouseId: mvType === 'transfer' ? (destWh?.id ?? '') : '',
        toWarehouseName: mvType === 'transfer' ? (destWh?.name ?? '') : '',
        quantityDelta: mvType === 'transfer' ? -l.qty : delta,
        balanceAfter,
        referenceCode: referenceCode.trim() || voucherCode,
        note: [l.note.trim(), note.trim()].filter(Boolean).join(' · '),
        actor: 'Minh Tuấn',
        createdAt,
      });
    });

    onSaved({
      voucherCode,
      type: mvType,
      items: localMovements,
      productUpdates: localUpdates,
    });
    setSaving(false);
  };

  const voucherTypeCards: Array<{
    type: StockMovementItem['type'];
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    {
      type: 'import',
      label: t('invTypeImport'),
      icon: ArrowDownToLine,
      accent: 'border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    },
    {
      type: 'export',
      label: t('invTypeExport'),
      icon: ArrowUpFromLine,
      accent: 'border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300',
    },
    {
      type: 'transfer',
      label: t('invTypeTransfer'),
      icon: ArrowLeftRight,
      accent: 'border-indigo-500/60 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
    },
    {
      type: 'adjust',
      label: t('invTypeAdjust'),
      icon: ClipboardCheck,
      accent: 'border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-300',
    },
  ];

  return (
    <FormWorkspace
      title={t('invVoucherWorkspaceTitle')}
      subtitle={t('invVoucherWorkspaceSubtitle')}
      onBack={onBack}
      onSave={handleSubmit}
      saveLabel={t('invVoucherConfirmBtn')}
      saving={saving}
      saveDisabled={
        !sourceWh || validLines.length === 0 || sameTransferWarehouse || hasInsufficient
      }
      sidebar={
        <>
          <FormSection title={t('invVoucherSummaryTitle')}>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{t('invColType')}</dt>
                <dd>
                  <StatusBadge
                    label={voucherTypeCards.find((c) => c.type === mvType)?.label ?? mvType}
                    tone={
                      mvType === 'import'
                        ? 'success'
                        : mvType === 'export'
                          ? 'danger'
                          : mvType === 'transfer'
                            ? 'info'
                            : 'warning'
                    }
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{t('invFieldWarehouse')}</dt>
                <dd className="truncate font-medium text-slate-900 dark:text-slate-100">
                  {sourceWh ? `${sourceWh.code} · ${sourceWh.name}` : '—'}
                </dd>
              </div>
              {mvType === 'transfer' && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">{t('invFieldToWarehouse')}</dt>
                  <dd className="truncate font-medium text-indigo-600 dark:text-indigo-400">
                    {destWh ? `${destWh.code} · ${destWh.name}` : '—'}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2.5">
                <dt className="text-slate-500 dark:text-slate-400">{t('invVoucherTotalLines')}</dt>
                <dd className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                  {validLines.length} SKU
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{t('invVoucherTotalUnits')}</dt>
                <dd className="font-mono text-base font-medium tabular-nums text-slate-900 dark:text-white">
                  {mvType === 'transfer'
                    ? totalUnits.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')
                    : `${isDeductingGlobal ? '-' : '+'}${totalUnits.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}`}
                </dd>
              </div>
            </dl>

            {errorMsg && (
              <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </FormSection>

          <FormSection title={t('invVoucherMetaSection')}>
            <FormField label={t('invFieldRef')}>
              <AppInput
                type="text"
                maxLength={64}
                value={referenceCode}
                onChange={(e) => setReferenceCode(e.target.value)}
                placeholder="PN-2611-001"
                className="h-9 font-mono text-xs"
              />
            </FormField>

            <FormField label={t('invFieldNote')}>
              <AppTextarea
                rows={3}
                maxLength={600}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('invVoucherNotePlaceholder')}
                className="text-xs"
              />
            </FormField>
          </FormSection>
        </>
      }
    >
      {/* Section 1: Voucher Type & Warehouse Selection */}
      <FormSection
        title={t('invVoucherConfigSection')}
        description={t('invVoucherConfigDesc')}
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {voucherTypeCards.map((card) => {
            const Icon = card.icon;
            const active = mvType === card.type;
            return (
              <button
                key={card.type}
                type="button"
                onClick={() => {
                  setMvType(card.type);
                  setErrorMsg(null);
                }}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-xs font-normal transition-colors',
                  active
                    ? card.accent
                    : 'border-[var(--tm-hairline-strong)] bg-[var(--tm-surface-solid)] text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:bg-white/[0.02] dark:text-slate-300 dark:hover:bg-white/[0.06]'
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{card.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label={t('invFieldWarehouse')} required>
            <AppSelect
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setErrorMsg(null);
              }}
              className="h-9 text-xs"
            >
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} · {w.name}
                </option>
              ))}
            </AppSelect>
          </FormField>

          {mvType === 'transfer' ? (
            <FormField
              label={t('invFieldToWarehouse')}
              required
              error={sameTransferWarehouse ? t('invErrorSameWarehouse') : undefined}
            >
              <AppSelect
                value={toWarehouseId}
                onChange={(e) => {
                  setToWarehouseId(e.target.value);
                  setErrorMsg(null);
                }}
                className="h-9 text-xs"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} · {w.name}
                  </option>
                ))}
              </AppSelect>
            </FormField>
          ) : mvType === 'adjust' ? (
            <FormField label={t('invFieldAdjustDirection')} required>
              <AppSelect
                value={mvDirection}
                onChange={(e) => {
                  setMvDirection(e.target.value as 'in' | 'out');
                  setErrorMsg(null);
                }}
                className="h-9 text-xs"
              >
                <option value="in">{t('invDirIncrease')}</option>
                <option value="out">{t('invDirDecrease')}</option>
              </AppSelect>
            </FormField>
          ) : null}
        </div>
      </FormSection>

      {/* Section 2: Multi-line Items */}
      <FormSection
        title={t('invVoucherItemsSection')}
        description={t('invVoucherItemsDesc')}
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
        {/* Quick Barcode / SKU Scan Bar */}
        <form onSubmit={handleQuickScan} className="flex flex-wrap items-center gap-2">
          <AppInput
            type="text"
            value={scanInput}
            onChange={(e) => setScanInput(e.target.value)}
            placeholder={t('invVoucherScanPlaceholder')}
            startAdornment={<Barcode className="h-3.5 w-3.5" />}
            wrapperClassName="min-w-[220px] flex-1"
            className="h-9 w-full font-mono text-xs"
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={!scanInput.trim()}
            className="h-9 rounded-md font-normal"
          >
            {t('invVoucherScanAddBtn')}
          </Button>
        </form>

        {/* Lines Table */}
        <div className="space-y-2.5">
          {resolvedLines.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--tm-hairline-strong)] p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {t('invVoucherEmptyLines')}
            </div>
          ) : (
            resolvedLines.map((line, idx) => (
              <div
                key={line.id}
                className={cn(
                  'rounded-lg border p-3 transition-colors',
                  line.insufficient
                    ? 'border-rose-500/45 bg-rose-500/5'
                    : 'border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]'
                )}
              >
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12 sm:items-end">
                  <div className="sm:col-span-5">
                    <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      #{idx + 1} · {t('invFieldProduct')}
                    </span>
                    <AppSelect
                      value={line.productId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        const nextProd = productById.get(nextId);
                        const nextVarSku = nextProd?.variants?.[0]?.sku ?? '';
                        setLines((prev) =>
                          prev.map((x) =>
                            x.id === line.id
                              ? { ...x, productId: nextId, variantSku: nextVarSku }
                              : x
                          )
                        );
                        setErrorMsg(null);
                      }}
                      className="h-9 text-xs"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} · {resolveLocalized(p.name, locale, defaultContentLocale)} ({locale === 'vi' ? 'Tồn' : 'Stock'}: {p.stock})
                        </option>
                      ))}
                    </AppSelect>
                    {line.prod?.variants && line.prod.variants.length > 0 && (
                      <div className="mt-1.5">
                        <AppSelect
                          value={line.effectiveVariantSku || line.prod.variants[0]?.sku || ''}
                          onChange={(e) => {
                            const nextVarSku = e.target.value;
                            setLines((prev) =>
                              prev.map((x) =>
                                x.id === line.id ? { ...x, variantSku: nextVarSku } : x
                              )
                            );
                            setErrorMsg(null);
                          }}
                          className="h-8 text-[11px]"
                        >
                          {line.prod.variants.map((v) => {
                            const whBal =
                              warehouseId &&
                              balancesByVariant[line.prod!.id]?.[v.sku.toUpperCase()]?.[
                                warehouseId
                              ] !== undefined
                                ? balancesByVariant[line.prod!.id][v.sku.toUpperCase()][warehouseId]
                                : v.stock;
                            return (
                              <option key={v.sku} value={v.sku}>
                                {v.sku} · {v.label} ({sourceWh?.code || t('invColBalance')}: {whBal})
                              </option>
                            );
                          })}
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
                        setErrorMsg(null);
                      }}
                      className="h-9 text-right font-mono text-xs tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <span className="mb-1 block text-[11px] text-slate-500 dark:text-slate-400">
                      {t('invVoucherLineNote')}
                    </span>
                    <AppInput
                      type="text"
                      maxLength={300}
                      value={line.note}
                      onChange={(e) => {
                        const nextNote = e.target.value;
                        setLines((prev) =>
                          prev.map((x) => (x.id === line.id ? { ...x, note: nextNote } : x))
                        );
                      }}
                      placeholder={t('invVoucherLineNotePlaceholder')}
                      className="h-9 text-xs"
                    />
                  </div>

                  <div className="flex justify-end sm:col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={lines.length <= 1}
                      onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                      aria-label={t('actionDelete')}
                      className="h-9 w-9 rounded-md p-0 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>

                {/* Live Stock Projection Strip */}
                {line.prod && (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--tm-hairline)] pt-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>SKU: {line.effectiveVariantSku || line.prod.sku}</span>
                      {line.whCurrent !== null && (
                        <span
                          className={cn(
                            line.insufficientWarehouse && 'font-medium text-rose-600 dark:text-rose-400'
                          )}
                        >
                          {sourceWh?.code}:{' '}
                          <strong
                            className={cn(
                              'font-medium',
                              line.insufficientWarehouse
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-800 dark:text-slate-200'
                            )}
                          >
                            {line.whCurrent}
                          </strong>
                          {isDeductingSourceWh && (
                            <> → {line.whCurrent - line.qty}</>
                          )}
                        </span>
                      )}
                      {mvType === 'transfer' && line.destWhCurrent !== null && destWh && (
                        <span className="text-indigo-600 dark:text-indigo-400">
                          {destWh.code}: {line.destWhCurrent} → {line.destWhCurrent + line.qty}
                        </span>
                      )}
                    </div>

                    <div className="font-mono tabular-nums">
                      {line.insufficientWarehouse ? (
                        <span className="font-medium text-rose-600 dark:text-rose-400">
                          {t('invErrorWarehouseStock')}
                        </span>
                      ) : mvType === 'transfer' ? (
                        <span className="text-slate-500 dark:text-slate-400">
                          {t('invColTotalStock')}: {line.variantCurrent ?? line.globalCurrent}
                        </span>
                      ) : (
                        <span
                          className={cn(
                            line.insufficient
                              ? 'font-medium text-rose-600 dark:text-rose-400'
                              : isDeductingGlobal
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {t('invVoucherStockProjection')}: {line.variantCurrent ?? line.globalCurrent}{' '}
                          → {line.variantAfter ?? line.globalAfter}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </FormSection>
    </FormWorkspace>
  );
}
