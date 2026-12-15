'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Wallet } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import { formatVnd, type SupplierItem } from '../../types';

export interface SupplierDebtPaymentModalProps {
  supplier: SupplierItem | null;
  referenceCode?: string;
  dbConnected: boolean;
  onClose: () => void;
  onSettled: (result: { supplierId: string; remainingDebt: number; paidAmount: number }) => void;
}

export function SupplierDebtPaymentModal({
  supplier,
  referenceCode,
  dbConnected,
  onClose,
  onSettled,
}: SupplierDebtPaymentModalProps) {
  const { locale, t } = useI18n();
  const [amount, setAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'bank_transfer' | 'cash' | 'card'>(
    'bank_transfer'
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!supplier) return;
    setAmount(Math.max(0, Math.round(supplier.debtBalance)));
    setPaymentMethod('bank_transfer');
    setNote(
      referenceCode
        ? `${t('poSupplierPayDefaultNote')} ${referenceCode}`
        : `${t('poSupplierPayDefaultNote')} ${supplier.supplierCode}`
    );
    setErrorMsg(null);
  }, [supplier, referenceCode, t]);

  const handleConfirm = async () => {
    if (!supplier || submitting) return;
    const payAmt = Math.max(1, Math.round(amount));
    if (payAmt <= 0 || payAmt > supplier.debtBalance) {
      setErrorMsg(t('poSupplierPayInvalidAmount'));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    if (dbConnected) {
      try {
        const res = await apiFetch('/api/finance/payments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetType: 'supplier',
            targetId: supplier.id,
            amount: payAmt,
            paymentMethod,
            note: note.trim(),
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setErrorMsg(data?.error || t('portalApiError'));
          setSubmitting(false);
          return;
        }
        const remainingDebt =
          typeof data?.remainingDebt === 'number'
            ? data.remainingDebt
            : Math.max(0, supplier.debtBalance - payAmt);
        onSettled({ supplierId: supplier.id, remainingDebt, paidAmount: payAmt });
        setSubmitting(false);
        return;
      } catch {
        setErrorMsg(t('portalApiError'));
        setSubmitting(false);
        return;
      }
    }

    onSettled({
      supplierId: supplier.id,
      remainingDebt: Math.max(0, supplier.debtBalance - payAmt),
      paidAmount: payAmt,
    });
    setSubmitting(false);
  };

  return (
    <ResponsiveModal
      open={Boolean(supplier)}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={t('poSupplierPayModalTitle')}
      description={supplier ? `${supplier.name} · ${supplier.supplierCode}` : undefined}
      size="sm"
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
            disabled={
              submitting || !supplier || amount <= 0 || amount > (supplier?.debtBalance ?? 0)
            }
            onClick={() => void handleConfirm()}
            className="h-9 gap-1.5 rounded-md font-normal"
          >
            <Wallet className="h-3.5 w-3.5" />
            <span>{t('poSupplierPayConfirmBtn')}</span>
          </Button>
        </>
      }
    >
      {supplier && (
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs">
            <span className="text-amber-700 dark:text-amber-300">
              {t('poSupplierCurrentDebt')}
            </span>
            <span className="font-mono text-sm font-medium tabular-nums text-amber-800 dark:text-amber-200">
              {formatVnd(supplier.debtBalance, locale)}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t('poSupplierPayAmountLabel')}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAmount(Math.max(1, Math.round(supplier.debtBalance * 0.5)))}
                  className="rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300"
                >
                  50%
                </button>
                <button
                  type="button"
                  onClick={() => setAmount(Math.max(1, Math.round(supplier.debtBalance)))}
                  className="rounded border border-[var(--tm-hairline)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 hover:bg-[var(--tm-surface-subtle)] dark:text-slate-300"
                >
                  100%
                </button>
              </div>
            </div>
            <AppInput
              type="number"
              min={1}
              max={supplier.debtBalance}
              value={amount}
              onChange={(e) => {
                setAmount(Math.max(0, Math.round(Number(e.target.value) || 0)));
                setErrorMsg(null);
              }}
              className="h-9 text-right font-mono text-sm tabular-nums"
            />
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('finFieldMethod')}
            </span>
            <AppSelect
              value={paymentMethod}
              onChange={(e) =>
                setPaymentMethod(e.target.value as 'bank_transfer' | 'cash' | 'card')
              }
              className="h-9 text-xs"
            >
              <option value="bank_transfer">{t('finMethodBank')}</option>
              <option value="cash">{t('finMethodCash')}</option>
              <option value="card">{t('finMethodCard')}</option>
            </AppSelect>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t('fieldOrderNote')}
            </span>
            <AppTextarea
              rows={2}
              maxLength={400}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="text-xs"
            />
          </label>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>
      )}
    </ResponsiveModal>
  );
}
