'use client';

import React, { useMemo } from 'react';
import { Printer } from 'lucide-react';
import {
  buildPrintableDocumentHtml,
  printHtmlDocument,
  type PrintableDocumentLine,
  type PrintableDocumentPayload,
} from '@/lib/printDocument';
import { formatVnd } from '@/components/admin/types';
import { useBrand } from './BrandProvider';
import { useI18n } from './I18nProvider';
import { ResponsiveModal } from './ResponsiveModal';
import { Button } from '@/components/ui/button';

export interface PrintableDocumentData {
  kind:
    | 'quotation'
    | 'order'
    | 'purchase_order'
    | 'stock_voucher'
    | 'delivery_handover'
    | 'finance_voucher';
  code: string;
  title?: string;
  issuedAt: string;
  validUntil?: string;
  statusText: string;
  paymentText?: string;
  channelText?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  items: PrintableDocumentLine[];
  subtotal: number;
  discount?: number;
  shippingFee?: number;
  total: number;
  hideMoneyColumns?: boolean;
  note?: string;
}

interface PrintableDocumentModalProps {
  open: boolean;
  onClose: () => void;
  documentData: PrintableDocumentData | null;
  onPrintError?: (msg: string) => void;
}

export function PrintableDocumentModal({
  open,
  onClose,
  documentData,
  onPrintError,
}: PrintableDocumentModalProps) {
  const { locale, t } = useI18n();
  const { brand } = useBrand();

  const payload = useMemo<PrintableDocumentPayload | null>(() => {
    if (!documentData) return null;
    return {
      ...documentData,
      brandName: brand.name,
      brandTagline: brand.tagline,
      brandAccent: brand.primaryColor,
      locale: locale === 'vi' ? 'vi' : 'en',
      labels: {
        heading:
          documentData.kind === 'quotation'
            ? t('docQuotationHeading')
            : documentData.kind === 'purchase_order'
              ? t('docPurchaseOrderHeading')
              : documentData.kind === 'stock_voucher'
                ? t('docStockVoucherHeading')
                : documentData.kind === 'delivery_handover'
                  ? t('docDeliveryHandoverHeading')
                  : documentData.kind === 'finance_voucher'
                    ? (documentData.title || t('docFinanceVoucherHeading'))
                    : t('docOrderHeading'),
        dateLabel: t('docDateLabel'),
        validUntilLabel: documentData.validUntil ? t('docValidUntilLabel') : undefined,
        customerLabel:
          documentData.kind === 'purchase_order'
            ? t('docSupplierLabel')
            : documentData.kind === 'stock_voucher'
              ? t('docWarehouseLabel')
              : documentData.kind === 'delivery_handover'
                ? t('docRecipientLabel')
                : documentData.kind === 'finance_voucher'
                  ? t('docCounterpartyLabel')
                  : t('docCustomerLabel'),
        statusLabel: t('colStatus'),
        paymentLabel: documentData.paymentText ? t('colPayment') : undefined,
        channelLabel: documentData.channelText
          ? documentData.kind === 'purchase_order' ||
            documentData.kind === 'stock_voucher' ||
            documentData.kind === 'delivery_handover' ||
            documentData.kind === 'finance_voucher'
            ? t('invFieldRef')
            : t('colChannel')
          : undefined,
        colNo: t('docItemColNo'),
        colProduct: t('docItemColProduct'),
        colQty: t('docItemColQty'),
        colUnitPrice: t('docItemColUnitPrice'),
        colAmount: t('docItemColAmount'),
        subtotalLabel: t('orderSubtotal'),
        discountLabel: t('fieldDiscount'),
        shippingLabel: t('quotationFieldShippingFee'),
        totalLabel: t('colTotal'),
        noteLabel: t('fieldOrderNote'),
        signPreparedBy:
          documentData.kind === 'delivery_handover'
            ? t('docSignDeliverer')
            : documentData.kind === 'finance_voucher'
              ? t('docSignCashier')
              : t('docSignPreparedBy'),
        signCustomer:
          documentData.kind === 'purchase_order'
            ? t('docSignSupplier')
            : documentData.kind === 'stock_voucher'
              ? t('docSignWarehouseKeeper')
              : documentData.kind === 'delivery_handover'
                ? t('docSignRecipient')
                : documentData.kind === 'finance_voucher'
                  ? t('docSignCounterparty')
                  : t('docSignCustomer'),
        signHint: t('docSignHint'),
      },
    };
  }, [brand.name, brand.primaryColor, brand.tagline, documentData, locale, t]);

  const handlePrint = () => {
    if (!payload) return;
    const html = buildPrintableDocumentHtml(payload);
    const ok = printHtmlDocument(html);
    if (!ok && onPrintError) {
      onPrintError(t('docPrintError'));
    }
  };

  return (
    <ResponsiveModal
      open={open && Boolean(payload)}
      onClose={onClose}
      title={payload ? `${t('docPrintPreviewTitle')} · ${payload.code}` : t('docPrintPreviewTitle')}
      description={payload?.brandName}
      size="lg"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-9 rounded-md font-normal"
          >
            {t('cancel')}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handlePrint}
            className="h-9 rounded-md font-normal"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t('docPrintNowBtn')}</span>
          </Button>
        </div>
      }
    >
      {payload && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 text-slate-900 shadow-xs sm:p-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-indigo-600 pb-4">
            <div>
              <h2 className="text-base font-medium text-slate-900">{payload.brandName}</h2>
              {payload.brandTagline && (
                <p className="mt-0.5 text-xs text-slate-500">{payload.brandTagline}</p>
              )}
            </div>
            <div className="text-left sm:text-right">
              <p className="text-base font-medium tracking-wide text-indigo-600">
                {payload.labels.heading}
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-700">{payload.code}</p>
              {payload.title && payload.title !== payload.code && (
                <p className="mt-0.5 text-xs text-slate-500">{payload.title}</p>
              )}
            </div>
          </div>

          {/* Info Grid */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {payload.labels.customerLabel}
              </p>
              <p className="mt-1 text-sm font-medium text-slate-900">{payload.customerName}</p>
              {payload.customerPhone && (
                <p className="mt-0.5 font-mono text-xs text-slate-600">{payload.customerPhone}</p>
              )}
              {payload.customerEmail && (
                <p className="mt-0.5 text-xs text-slate-600">{payload.customerEmail}</p>
              )}
            </div>

            <div className="space-y-1 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{payload.labels.dateLabel}:</span>
                <span className="font-mono tabular-nums text-slate-900">{payload.issuedAt}</span>
              </div>
              {payload.validUntil && payload.labels.validUntilLabel && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{payload.labels.validUntilLabel}:</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {payload.validUntil}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">{payload.labels.statusLabel}:</span>
                <span className="font-medium text-slate-900">{payload.statusText}</span>
              </div>
              {payload.paymentText && payload.labels.paymentLabel && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{payload.labels.paymentLabel}:</span>
                  <span className="font-medium text-slate-900">{payload.paymentText}</span>
                </div>
              )}
              {payload.channelText && payload.labels.channelLabel && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">{payload.labels.channelLabel}:</span>
                  <span className="font-medium text-slate-900">{payload.channelText}</span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-y border-slate-300 bg-slate-100 text-slate-700">
                  <th className="w-10 px-2.5 py-2 text-center font-medium">
                    {payload.labels.colNo}
                  </th>
                  <th className="px-2.5 py-2 text-left font-medium">
                    {payload.labels.colProduct}
                  </th>
                  <th className="w-16 px-2.5 py-2 text-right font-medium">
                    {payload.labels.colQty}
                  </th>
                  {!payload.hideMoneyColumns && (
                    <>
                      <th className="w-28 px-2.5 py-2 text-right font-medium">
                        {payload.labels.colUnitPrice}
                      </th>
                      <th className="w-32 px-2.5 py-2 text-right font-medium">
                        {payload.labels.colAmount}
                      </th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {payload.items.map((line, idx) => (
                  <tr key={`${line.sku || line.productName}-${idx}`}>
                    <td className="px-2.5 py-2 text-center font-mono tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-2.5 py-2">
                      <p className="font-medium text-slate-900">{line.productName}</p>
                      {line.sku && (
                        <p className="font-mono text-[11px] text-slate-500">{line.sku}</p>
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700">
                      {line.quantity}
                    </td>
                    {!payload.hideMoneyColumns && (
                      <>
                        <td className="px-2.5 py-2 text-right font-mono tabular-nums text-slate-700">
                          {formatVnd(line.unitPrice, locale)}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono font-medium tabular-nums text-slate-900">
                          {formatVnd(line.lineTotal, locale)}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          {!payload.hideMoneyColumns && (
            <div className="mt-4 flex justify-end">
              <div className="w-full space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:w-72">
                <div className="flex justify-between text-slate-600">
                  <span>{payload.labels.subtotalLabel}</span>
                  <span className="font-mono tabular-nums">
                    {formatVnd(payload.subtotal, locale)}
                  </span>
                </div>
                {Boolean(payload.discount && payload.discount > 0) && (
                  <div className="flex justify-between text-emerald-700">
                    <span>{payload.labels.discountLabel}</span>
                    <span className="font-mono tabular-nums">
                      -{formatVnd(payload.discount ?? 0, locale)}
                    </span>
                  </div>
                )}
                {Boolean(payload.shippingFee && payload.shippingFee > 0) && (
                  <div className="flex justify-between text-slate-600">
                    <span>{payload.labels.shippingLabel}</span>
                    <span className="font-mono tabular-nums">
                      {formatVnd(payload.shippingFee ?? 0, locale)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-medium text-slate-900">
                  <span>{payload.labels.totalLabel}</span>
                  <span className="font-mono tabular-nums">{formatVnd(payload.total, locale)}</span>
                </div>
              </div>
            </div>
          )}

          {payload.note?.trim() && (
            <div className="mt-4 rounded-md border border-dashed border-slate-300 p-3 text-xs">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {payload.labels.noteLabel}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{payload.note}</p>
            </div>
          )}

          {/* Signature Blocks */}
          <div className="mt-7 grid grid-cols-2 gap-6 text-center text-xs">
            <div>
              <p className="font-medium text-slate-900">{payload.labels.signPreparedBy}</p>
              <p className="mt-0.5 text-[11px] italic text-slate-500">{payload.labels.signHint}</p>
              <div className="mx-auto mt-10 w-36 border-b border-dotted border-slate-300" />
            </div>
            <div>
              <p className="font-medium text-slate-900">{payload.labels.signCustomer}</p>
              <p className="mt-0.5 text-[11px] italic text-slate-500">{payload.labels.signHint}</p>
              <div className="mx-auto mt-10 w-36 border-b border-dotted border-slate-300" />
            </div>
          </div>
        </div>
      )}
    </ResponsiveModal>
  );
}
