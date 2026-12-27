'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Barcode, CheckCircle2, RotateCcw, Search } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { matchesSearch } from '@/lib/search';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import {
  formatVnd,
  type ProductItem,
  type PurchaseOrderItem,
  type WarehouseItem,
} from '../../types';

export interface PurchaseOrderReceiveModalProps {
  po: PurchaseOrderItem | null;
  products: ProductItem[];
  warehouses: WarehouseItem[];
  onClose: () => void;
  onReceived: (result: {
    updatedPo: PurchaseOrderItem;
    addedByProduct: Map<string, number>;
    batchCost: number;
  }) => void;
}

interface ReceiveLineState {
  receiveQty: number;
  rejectQty: number;
  rejectNote: string;
}

export function PurchaseOrderReceiveModal({
  po,
  products,
  warehouses,
  onClose,
  onReceived,
}: PurchaseOrderReceiveModalProps) {
  const { locale, t } = useI18n();
  const [warehouseId, setWarehouseId] = useState('');
  const [note, setNote] = useState('');
  const [lineStates, setLineStates] = useState<ReceiveLineState[]>([]);
  const [scanInput, setScanInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<{
    tone: 'ok' | 'warn';
    text: string;
  } | null>(null);
  const [flashedIdx, setFlashedIdx] = useState<number | null>(null);
  const [lineSearch, setLineSearch] = useState('');
  const [remainingOnly, setRemainingOnly] = useState(true);
  const [startZeroMode, setStartZeroMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!po) return;
    const defaultWh =
      warehouses.find((w) => w.id === po.warehouseId) ??
      warehouses.find((w) => w.isDefault) ??
      warehouses[0];
    setWarehouseId(defaultWh?.id ?? '');
    setNote('');
    setScanInput('');
    setScanFeedback(null);
    setLineSearch('');
    setErrorMsg(null);
    const hasRemaining = po.items.some(
      (l) => Math.max(0, l.quantity - (l.receivedQuantity ?? 0) - (l.rejectedQuantity ?? 0)) > 0
    );
    const defaultZero = po.items.length > 8;
    setRemainingOnly(hasRemaining);
    setStartZeroMode(defaultZero);
    setLineStates(
      po.items.map((l) => {
        const remaining = Math.max(
          0,
          l.quantity - (l.receivedQuantity ?? 0) - (l.rejectedQuantity ?? 0)
        );
        return { receiveQty: defaultZero ? 0 : remaining, rejectQty: 0, rejectNote: '' };
      })
    );
  }, [po, warehouses]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const productById = useMemo(() => {
    const m = new Map<string, ProductItem>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const totals = useMemo(() => {
    if (!po) return { receiving: 0, rejecting: 0, value: 0, remainingAfter: 0 };
    let receiving = 0;
    let rejecting = 0;
    let value = 0;
    let remainingAfter = 0;
    po.items.forEach((line, idx) => {
      const st = lineStates[idx] ?? { receiveQty: 0, rejectQty: 0, rejectNote: '' };
      const rem = Math.max(
        0,
        line.quantity - (line.receivedQuantity ?? 0) - (line.rejectedQuantity ?? 0)
      );
      receiving += st.receiveQty;
      rejecting += st.rejectQty;
      value += st.receiveQty * line.unitCost;
      remainingAfter += Math.max(0, rem - st.receiveQty - st.rejectQty);
    });
    return { receiving, rejecting, value, remainingAfter };
  }, [po, lineStates]);

  const visibleRows = useMemo(() => {
    if (!po) return [];
    return po.items
      .map((line, idx) => ({ line, idx }))
      .filter(({ line }) => {
        const rem = Math.max(
          0,
          line.quantity - (line.receivedQuantity ?? 0) - (line.rejectedQuantity ?? 0)
        );
        if (remainingOnly && rem <= 0) return false;
        return matchesSearch(lineSearch, line.productName, line.sku, line.variantSku);
      });
  }, [po, lineSearch, remainingOnly]);

  const handleFillAllRemaining = () => {
    if (!po) return;
    setStartZeroMode(false);
    setLineStates(
      po.items.map((l) => ({
        receiveQty: Math.max(
          0,
          l.quantity - (l.receivedQuantity ?? 0) - (l.rejectedQuantity ?? 0)
        ),
        rejectQty: 0,
        rejectNote: '',
      }))
    );
  };

  const handleResetZero = () => {
    if (!po) return;
    setStartZeroMode(true);
    setLineStates(po.items.map(() => ({ receiveQty: 0, rejectQty: 0, rejectNote: '' })));
  };

  const handleToggleStartZero = () => {
    if (!po) return;
    const next = !startZeroMode;
    setStartZeroMode(next);
    if (next) {
      setLineStates(po.items.map(() => ({ receiveQty: 0, rejectQty: 0, rejectNote: '' })));
    } else {
      setLineStates(
        po.items.map((l) => ({
          receiveQty: Math.max(
            0,
            l.quantity - (l.receivedQuantity ?? 0) - (l.rejectedQuantity ?? 0)
          ),
          rejectQty: 0,
          rejectNote: '',
        }))
      );
    }
  };

  const handleBarcodeScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!po) return;
    const code = scanInput.trim().toLowerCase();
    if (!code) return;

    const matchedIdx = po.items.findIndex((line) => {
      const prod = line.productId ? productById.get(line.productId) : undefined;
      const variantObj = line.variantSku
        ? prod?.variants?.find(
            (v) => v.sku.toLowerCase() === line.variantSku!.toLowerCase()
          )
        : undefined;
      return (
        (line.variantSku && line.variantSku.toLowerCase() === code) ||
        (variantObj?.barcode && variantObj.barcode.toLowerCase() === code) ||
        (line.sku && line.sku.toLowerCase() === code) ||
        (prod?.barcode && prod.barcode.toLowerCase() === code) ||
        (line.productId && line.productId.toLowerCase() === code)
      );
    });

    if (matchedIdx < 0) {
      setScanFeedback({ tone: 'warn', text: t('poReceiveScanNotFound') });
      return;
    }

    const line = po.items[matchedIdx];
    const lineLabel = line.variantSku || line.sku || line.productName;
    const remaining = Math.max(
      0,
      line.quantity - (line.receivedQuantity ?? 0) - (line.rejectedQuantity ?? 0)
    );
    const current = lineStates[matchedIdx] ?? { receiveQty: 0, rejectQty: 0, rejectNote: '' };
    const maxReceivable = Math.max(0, remaining - current.rejectQty);

    if (current.receiveQty >= maxReceivable) {
      setScanFeedback({
        tone: 'warn',
        text: `${lineLabel}: ${t('poReceiveScanLimitReached')}`,
      });
      setScanInput('');
      return;
    }

    setLineStates((prev) =>
      prev.map((x, i) => (i === matchedIdx ? { ...x, receiveQty: x.receiveQty + 1 } : x))
    );
    if (lineSearch.trim()) setLineSearch('');
    setScanFeedback({
      tone: 'ok',
      text: `+1 ${lineLabel} (${current.receiveQty + 1}/${maxReceivable})`,
    });
    setScanInput('');
    setFlashedIdx(matchedIdx);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashedIdx(null), 900);
  };

  const handleConfirm = async () => {
    if (!po || submitting) return;
    const batchItems = po.items
      .map((line, index) => {
        const st = lineStates[index] ?? { receiveQty: 0, rejectQty: 0, rejectNote: '' };
        return {
          index,
          lineIndex: index,
          productId: line.productId,
          sku: line.sku,
          receiveQty: Math.max(0, Math.round(st.receiveQty)),
          rejectQty: Math.max(0, Math.round(st.rejectQty)),
          rejectNote: st.rejectNote.trim(),
        };
      })
      .filter((x) => x.receiveQty + x.rejectQty > 0);

    if (batchItems.length === 0) return;

    const selectedWh = warehouses.find((w) => w.id === warehouseId);
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/purchasing/${encodeURIComponent(po.id)}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouseId: selectedWh?.id ?? '',
          warehouseName: selectedWh?.name ?? '',
          note: note.trim(),
          items: batchItems,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.item) {
        setErrorMsg(data?.error || t('portalApiError'));
        setSubmitting(false);
        return;
      }

      const addedByProduct = new Map<string, number>();
      let batchCost = 0;
      for (const b of batchItems) {
        const line = po.items[b.lineIndex];
        if (!line || b.receiveQty <= 0) continue;
        batchCost += b.receiveQty * line.unitCost;
        if (line.productId) {
          addedByProduct.set(
            line.productId,
            (addedByProduct.get(line.productId) ?? 0) + b.receiveQty
          );
        }
      }

      onReceived({
        updatedPo: data.item as PurchaseOrderItem,
        addedByProduct,
        batchCost,
      });
    } catch {
      setErrorMsg(t('portalApiError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ResponsiveModal
      open={Boolean(po)}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={po ? `${t('poReceiveModalTitle')} · ${po.poCode}` : ''}
      description={po?.supplierName}
      size="xl"
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            disabled={submitting}
            className="h-9 rounded-md font-normal"
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting || totals.receiving + totals.rejecting <= 0}
            onClick={() => void handleConfirm()}
            className="h-9 rounded-md bg-emerald-600 font-normal text-white hover:bg-emerald-500"
          >
            {t('poConfirmReceivePartialBtn')}
          </Button>
        </>
      }
    >
      {po && (
        <div className="space-y-4">
          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Barcode / SKU Quick Scan + Quick Fill Toolbar */}
          <div className="rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <form onSubmit={handleBarcodeScan} className="flex min-w-[240px] flex-1 items-center gap-2">
                <AppInput
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder={t('poReceiveScanPlaceholder')}
                  startAdornment={<Barcode className="h-3.5 w-3.5" />}
                  wrapperClassName="flex-1"
                  className="h-9 w-full font-mono text-xs"
                />
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={!scanInput.trim()}
                  className="h-9 rounded-md font-normal"
                >
                  +1
                </Button>
              </form>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleResetZero}
                  className="h-8 gap-1 rounded-md text-xs font-normal"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{t('poReceiveResetZeroBtn')}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleFillAllRemaining}
                  className="h-8 gap-1 rounded-md text-xs font-normal"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{t('poReceiveFillAllBtn')}</span>
                </Button>
              </div>
            </div>

            {scanFeedback && (
              <p
                className={cn(
                  'mt-2 text-[11px] font-medium',
                  scanFeedback.tone === 'ok'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                )}
              >
                {scanFeedback.text}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {warehouses.length > 0 && (
              <label className="block">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {t('poFieldWarehouse')}
                </span>
                <AppSelect
                  value={warehouseId}
                  onChange={(e) => setWarehouseId(e.target.value)}
                  className="mt-1.5 h-9 text-xs"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} · {w.name}
                    </option>
                  ))}
                </AppSelect>
              </label>
            )}
            <label className="block">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('fieldOrderNote')}
              </span>
              <AppInput
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1.5 h-9 text-xs"
              />
            </label>
          </div>

          {/* Search & Large-PO Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <AppInput
              type="text"
              value={lineSearch}
              onChange={(e) => setLineSearch(e.target.value)}
              placeholder={t('poReceiveSearchPlaceholder')}
              startAdornment={<Search className="h-3.5 w-3.5" />}
              wrapperClassName="min-w-[200px] flex-1"
              className="h-8 text-xs"
            />
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={remainingOnly}
                  onChange={(e) => setRemainingOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                />
                <span>{t('poReceiveRemainingOnly')}</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                <input
                  type="checkbox"
                  checked={startZeroMode}
                  onChange={handleToggleStartZero}
                  className="h-3.5 w-3.5 rounded border-slate-300 accent-indigo-600 dark:border-white/20"
                />
                <span>{t('poReceiveStartZeroMode')}</span>
              </label>
              {(lineSearch.trim() || remainingOnly) && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {t('poReceiveMatchedShown')
                    .replace('{shown}', String(visibleRows.length))
                    .replace('{total}', String(po.items.length))}
                </span>
              )}
            </div>
          </div>

          {/* Per-line Receive + Reject + Diff Table */}
          <div className="max-h-[44vh] overflow-auto rounded-lg border border-[var(--tm-hairline)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[var(--tm-surface-subtle)]">
                <tr className="border-b border-[var(--tm-hairline)] text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-3 py-2">{t('colProduct')}</th>
                  <th className="px-3 py-2 text-right">{t('poReceivedProgress')}</th>
                  <th className="px-3 py-2 text-right">{t('poFieldRemaining')}</th>
                  <th className="px-3 py-2 text-right">{t('poFieldReceiveNow')}</th>
                  <th className="px-3 py-2 text-right">{t('poFieldRejectQty')}</th>
                  <th className="px-3 py-2 text-right">{t('poFieldDiff')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--tm-hairline)]">
                {visibleRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                    >
                      {remainingOnly && !lineSearch.trim()
                        ? t('poReceiveAllCompletedHint')
                        : t('emptyTitle')}
                    </td>
                  </tr>
                ) : (
                  visibleRows.map(({ line, idx }) => {
                    const alreadyReceived = line.receivedQuantity ?? 0;
                    const alreadyRejected = line.rejectedQuantity ?? 0;
                    const remaining = Math.max(
                      0,
                      line.quantity - alreadyReceived - alreadyRejected
                    );
                    const st = lineStates[idx] ?? { receiveQty: 0, rejectQty: 0, rejectNote: '' };
                    const diffAfter = Math.max(0, remaining - st.receiveQty - st.rejectQty);

                  return (
                    <React.Fragment key={`${line.sku}-${idx}`}>
                      <tr
                        className={cn(
                          'transition-colors',
                          flashedIdx === idx && 'bg-emerald-500/15'
                        )}
                      >
                        <td className="px-3 py-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {line.productName}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            <span>{line.sku}</span>
                            {line.variantSku && (
                              <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-[10px] text-indigo-600 dark:text-indigo-300">
                                {line.variantSku}
                              </span>
                            )}
                            {alreadyRejected > 0 && (
                              <span className="ml-1 text-rose-600 dark:text-rose-400">
                                ({t('poFieldRejectQty')}: {alreadyRejected})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {alreadyReceived}/{line.quantity}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400">
                          {remaining}
                        </td>
                        <td className="w-24 px-2 py-2 text-right">
                          <AppInput
                            type="number"
                            min={0}
                            max={Math.max(0, remaining - st.rejectQty)}
                            disabled={remaining === 0}
                            value={st.receiveQty}
                            onChange={(e) => {
                              const maxVal = Math.max(0, remaining - st.rejectQty);
                              const val = Math.min(
                                maxVal,
                                Math.max(0, Math.round(Number(e.target.value) || 0))
                              );
                              setLineStates((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, receiveQty: val } : x))
                              );
                            }}
                            className="h-8 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="w-24 px-2 py-2 text-right">
                          <AppInput
                            type="number"
                            min={0}
                            max={Math.max(0, remaining - st.receiveQty)}
                            disabled={remaining === 0}
                            value={st.rejectQty}
                            onChange={(e) => {
                              const maxVal = Math.max(0, remaining - st.receiveQty);
                              const val = Math.min(
                                maxVal,
                                Math.max(0, Math.round(Number(e.target.value) || 0))
                              );
                              setLineStates((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, rejectQty: val } : x))
                              );
                            }}
                            className="h-8 text-right font-mono tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums">
                          {diffAfter === 0 && st.rejectQty === 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400">0</span>
                          ) : (
                            <span
                              className={cn(
                                st.rejectQty > 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              )}
                            >
                              {diffAfter > 0 ? `-${diffAfter}` : '0'}
                              {st.rejectQty > 0 ? ` / ×${st.rejectQty}` : ''}
                            </span>
                          )}
                        </td>
                      </tr>
                      {st.rejectQty > 0 && (
                        <tr className="bg-rose-500/5">
                          <td colSpan={6} className="px-3 py-2">
                            <AppInput
                              type="text"
                              maxLength={300}
                              value={st.rejectNote}
                              onChange={(e) => {
                                const val = e.target.value;
                                setLineStates((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, rejectNote: val } : x))
                                );
                              }}
                              placeholder={t('poReceiveRejectReasonPlaceholder')}
                              className="h-8 text-xs"
                            />
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
                )}
              </tbody>
            </table>
          </div>

          {/* Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">
                {t('poFieldReceiveNow')}: <strong>{totals.receiving}</strong>
              </span>
              {totals.rejecting > 0 && (
                <span className="text-rose-600 dark:text-rose-400">
                  {t('poFieldRejectQty')}: <strong>{totals.rejecting}</strong>
                </span>
              )}
              <span className="text-slate-500 dark:text-slate-400">
                {t('poFieldDiff')}: <strong>{totals.remainingAfter}</strong>
              </span>
            </div>
            <div className="font-mono font-medium tabular-nums text-slate-900 dark:text-white">
              {formatVnd(totals.value, locale)}
            </div>
          </div>
        </div>
      )}
    </ResponsiveModal>
  );
}
