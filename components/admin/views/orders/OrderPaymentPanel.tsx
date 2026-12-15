'use client';

import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, History } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { cn } from '@/lib/utils';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { StatusBadge } from '@/components/tm-ui/StatusBadge';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { formatVnd, type FinanceTxItem, type OrderItem } from '../../types';

interface OrderPaymentPanelProps {
  order: OrderItem;
  dbConnected: boolean;
  onOrderUpdated: (updated: OrderItem) => void;
  showToast: (msg: string) => void;
}

export function OrderPaymentPanel({
  order,
  dbConnected,
  onOrderUpdated,
  showToast,
}: OrderPaymentPanelProps) {
  const { locale, t } = useI18n();
  const [payments, setPayments] = useState<FinanceTxItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [settleOpen, setSettleOpen] = useState(false);
  const currentPaid =
    typeof order.paidAmount === 'number'
      ? order.paidAmount
      : order.paymentStatus === 'paid'
        ? order.total
        : 0;
  const remaining = Math.max(0, order.total - currentPaid);

  const [amount, setAmount] = useState<number>(remaining);
  const [method, setMethod] = useState<'cash' | 'bank_transfer' | 'card'>('bank_transfer');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setAmount(remaining);
    setSettleOpen(false);
    setErrorMsg(null);
  }, [order.id, remaining]);

  useEffect(() => {
    if (!dbConnected || !order.id) {
      setPayments([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void apiFetch(`/api/orders/${encodeURIComponent(order.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (Array.isArray(data.payments)) {
          setPayments(data.payments as FinanceTxItem[]);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dbConnected, order.id, order.paidAmount, order.paymentStatus]);

  const canSettle =
    order.status !== 'cancelled' && remaining > 0 && order.paymentStatus !== 'paid';

  const handleSettle = async () => {
    const safeAmount = Math.min(remaining, Math.max(0, Math.round(Number(amount) || 0)));
    if (safeAmount <= 0 || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      if (dbConnected) {
        const res = await apiFetch('/api/finance/payments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetType: 'order',
            targetId: order.id,
            amount: safeAmount,
            paymentMethod: method,
            note: note.trim(),
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorMsg(data?.error || t('portalApiError'));
          setSubmitting(false);
          return;
        }
        const nextPaid = data?.order?.paidAmount ?? currentPaid + safeAmount;
        const nextStatus =
          data?.order?.paymentStatus ?? (nextPaid >= order.total ? 'paid' : 'partial');
        if (data?.transaction) {
          setPayments((prev) => [data.transaction as FinanceTxItem, ...prev]);
        }
        onOrderUpdated({
          ...order,
          paidAmount: nextPaid,
          paymentStatus: nextStatus,
        });
        setNote('');
        setSettleOpen(false);
        showToast(t('orderSettleSuccess'));
        return;
      }

      const nextPaid = Math.min(order.total, currentPaid + safeAmount);
      const nextStatus: OrderItem['paymentStatus'] = nextPaid >= order.total ? 'paid' : 'partial';
      onOrderUpdated({
        ...order,
        paidAmount: nextPaid,
        paymentStatus: nextStatus,
      });
      setPayments((prev) => [
        {
          id: `tx-${Date.now()}`,
          txCode: `PT-${String(Date.now()).slice(-6)}`,
          type: 'income',
          category: t('orderSettleCategory'),
          amount: safeAmount,
          paymentMethod: method,
          referenceCode: order.orderCode,
          counterparty: order.customerName,
          status: 'completed',
          note: note.trim(),
          txDate: new Date().toLocaleDateString('vi-VN'),
        },
        ...prev,
      ]);
      setNote('');
      setSettleOpen(false);
      showToast(t('orderSettleSuccess'));
    } catch {
      setErrorMsg(t('portalApiError'));
    } finally {
      setSubmitting(false);
    }
  };

  const methodLabel = (m: string) => {
    if (m === 'cash') return t('orderMethodCash');
    if (m === 'card') return t('orderMethodCard');
    if (m === 'cod') return t('orderMethodCod');
    return t('orderMethodBankTransfer');
  };

  return (
    <div className="space-y-3 rounded-xl border border-slate-200/80 p-3.5 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200">
          <CreditCard className="h-3.5 w-3.5 text-indigo-500" />
          <span>{t('orderPaymentSettlementTitle')}</span>
        </div>
        {canSettle && !settleOpen && (
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setAmount(remaining);
              setSettleOpen(true);
            }}
            className="h-7 rounded-md bg-emerald-600 px-2.5 text-xs font-normal text-white hover:bg-emerald-500"
          >
            <Banknote className="h-3.5 w-3.5" />
            <span>{t('orderSettlePaymentBtn')}</span>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)] p-2.5 text-xs">
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('colTotal')}</div>
          <div className="mt-0.5 font-mono font-medium tabular-nums text-slate-900 dark:text-white">
            {formatVnd(order.total, locale)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('orderInitialPaid')}
          </div>
          <div className="mt-0.5 font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatVnd(currentPaid, locale)}
          </div>
        </div>
        <div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('orderRemainingDebt')}
          </div>
          <div
            className={cn(
              'mt-0.5 font-mono font-medium tabular-nums',
              remaining > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            )}
          >
            {formatVnd(remaining, locale)}
          </div>
        </div>
      </div>

      {order.bankInfo && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('orderBankInfoLabel')}:{' '}
          <span className="text-slate-800 dark:text-slate-200">{order.bankInfo}</span>
        </p>
      )}

      {settleOpen && canSettle && (
        <div className="space-y-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.04] p-3">
          {errorMsg && (
            <div className="rounded border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-600 dark:text-red-400">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('orderSettleAmountLabel')}
              </span>
              <AppInput
                type="number"
                min={1}
                max={remaining}
                value={amount}
                onChange={(e) =>
                  setAmount(Math.min(remaining, Math.max(0, Number(e.target.value) || 0)))
                }
                className="mt-1 font-mono tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {t('orderPaymentMethodLabel')}
              </span>
              <AppSelect
                value={method}
                onChange={(e) => setMethod(e.target.value as 'cash' | 'bank_transfer' | 'card')}
                className="mt-1"
              >
                <option value="bank_transfer">{t('orderMethodBankTransfer')}</option>
                <option value="cash">{t('orderMethodCash')}</option>
                <option value="card">{t('orderMethodCard')}</option>
              </AppSelect>
            </label>
          </div>
          <label className="block">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppInput
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('orderBankInfoPlaceholder')}
              className="mt-1"
            />
          </label>
          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSettleOpen(false)}
              className="h-8 rounded-md font-normal"
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={submitting || amount <= 0}
              onClick={() => void handleSettle()}
              className="h-8 rounded-md bg-emerald-600 font-normal text-white hover:bg-emerald-500"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{t('orderSettleConfirmBtn')}</span>
            </Button>
          </div>
        </div>
      )}

      {/* Payment History */}
      <div>
        <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <History className="h-3 w-3" />
          <span>
            {t('orderPaymentHistoryTitle')} ({payments.length})
          </span>
        </div>
        {loading ? (
          <p className="text-xs text-slate-400">...</p>
        ) : payments.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('orderPaymentHistoryEmpty')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--tm-hairline)] rounded-lg border border-[var(--tm-hairline)]">
            {payments.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                      {tx.txCode}
                    </span>
                    <StatusBadge label={methodLabel(tx.paymentMethod)} tone="neutral" />
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {tx.txDate}
                    {tx.note ? ` · ${tx.note}` : ''}
                  </div>
                </div>
                <span className="shrink-0 font-mono font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                  +{formatVnd(tx.amount, locale)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
