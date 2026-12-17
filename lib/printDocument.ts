'use client';

export interface PrintableDocumentLine {
  sku?: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface PrintableDocumentLabels {
  heading: string;
  dateLabel: string;
  validUntilLabel?: string;
  customerLabel: string;
  statusLabel: string;
  paymentLabel?: string;
  channelLabel?: string;
  colNo: string;
  colProduct: string;
  colQty: string;
  colUnitPrice: string;
  colAmount: string;
  subtotalLabel: string;
  discountLabel: string;
  shippingLabel: string;
  totalLabel: string;
  noteLabel: string;
  signPreparedBy: string;
  signCustomer: string;
  signHint: string;
}

export interface PrintableDocumentPayload {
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
  brandName: string;
  brandTagline?: string;
  brandAccent?: string;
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
  locale: 'vi' | 'en';
  labels: PrintableDocumentLabels;
}

export function escapeHtml(raw: string | number | null | undefined): string {
  const str = String(raw ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHexColor(color: string | undefined, fallback = '#4f46e5'): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

function formatMoney(amount: number, locale: 'vi' | 'en'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `${new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(num)} ₫`;
}

export function buildPrintableDocumentHtml(payload: PrintableDocumentPayload): string {
  const accent = sanitizeHexColor(payload.brandAccent, '#4f46e5');
  const { labels, locale } = payload;

  const hideMoney = Boolean(payload.hideMoneyColumns);

  const rowsHtml = payload.items
    .map((line, index) => {
      const skuHtml = line.sku
        ? `<div class="sku">${escapeHtml(line.sku)}</div>`
        : '';
      const moneyCells = hideMoney
        ? ''
        : `
          <td class="num right">${escapeHtml(formatMoney(line.unitPrice, locale))}</td>
          <td class="num right strong">${escapeHtml(formatMoney(line.lineTotal, locale))}</td>
        `;
      return `
        <tr>
          <td class="num center">${index + 1}</td>
          <td>
            <div class="item-name">${escapeHtml(line.productName)}</div>
            ${skuHtml}
          </td>
          <td class="num right">${escapeHtml(line.quantity)}</td>
          ${moneyCells}
        </tr>
      `;
    })
    .join('');

  const discountRow =
    payload.discount && payload.discount > 0
      ? `<div class="sum-row discount"><span>${escapeHtml(labels.discountLabel)}</span><span class="num">-${escapeHtml(formatMoney(payload.discount, locale))}</span></div>`
      : '';

  const shippingRow =
    payload.shippingFee && payload.shippingFee > 0
      ? `<div class="sum-row"><span>${escapeHtml(labels.shippingLabel)}</span><span class="num">${escapeHtml(formatMoney(payload.shippingFee, locale))}</span></div>`
      : '';

  const noteBlock = payload.note?.trim()
    ? `<div class="note-box"><div class="note-title">${escapeHtml(labels.noteLabel)}</div><div class="note-text">${escapeHtml(payload.note)}</div></div>`
    : '';

  const metaLines: string[] = [
    `<div class="meta-line"><span>${escapeHtml(labels.dateLabel)}:</span> <strong class="num">${escapeHtml(payload.issuedAt)}</strong></div>`,
  ];
  if (payload.validUntil && labels.validUntilLabel) {
    metaLines.push(
      `<div class="meta-line"><span>${escapeHtml(labels.validUntilLabel)}:</span> <strong class="num">${escapeHtml(payload.validUntil)}</strong></div>`
    );
  }
  metaLines.push(
    `<div class="meta-line"><span>${escapeHtml(labels.statusLabel)}:</span> <strong>${escapeHtml(payload.statusText)}</strong></div>`
  );
  if (payload.paymentText && labels.paymentLabel) {
    metaLines.push(
      `<div class="meta-line"><span>${escapeHtml(labels.paymentLabel)}:</span> <strong>${escapeHtml(payload.paymentText)}</strong></div>`
    );
  }
  if (payload.channelText && labels.channelLabel) {
    metaLines.push(
      `<div class="meta-line"><span>${escapeHtml(labels.channelLabel)}:</span> <strong>${escapeHtml(payload.channelText)}</strong></div>`
    );
  }

  return `<!DOCTYPE html>
<html lang="${locale === 'vi' ? 'vi' : 'en'}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.code)} - ${escapeHtml(payload.brandName)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 12px;
      line-height: 1.5;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      max-width: 780px;
      margin: 0 auto;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 14px;
      border-bottom: 2px solid ${accent};
    }
    .brand-name {
      font-size: 18px;
      font-weight: 600;
      color: #0f172a;
      margin: 0;
    }
    .brand-tagline {
      font-size: 11px;
      color: #475569;
      margin: 4px 0 0;
    }
    .doc-heading {
      text-align: right;
    }
    .doc-heading h1 {
      font-size: 18px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: ${accent};
      margin: 0;
    }
    .doc-code {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 600;
      color: #334155;
      margin-top: 4px;
    }
    .doc-subtitle {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-top: 16px;
    }
    .info-card {
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .info-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      font-weight: 600;
      margin-bottom: 4px;
    }
    .customer-name {
      font-size: 13px;
      font-weight: 600;
      color: #0f172a;
    }
    .customer-sub {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
    }
    .meta-line {
      font-size: 11px;
      color: #334155;
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 3px;
    }
    .meta-line:last-child { margin-bottom: 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 16px;
    }
    thead th {
      background: #f1f5f9;
      color: #334155;
      font-size: 11px;
      font-weight: 600;
      text-align: left;
      padding: 8px 10px;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
    }
    tbody td {
      padding: 8px 10px;
      border-bottom: 1px solid #e2e8f0;
      vertical-align: top;
    }
    .item-name { font-weight: 500; color: #0f172a; }
    .sku {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 10px;
      color: #64748b;
      margin-top: 2px;
    }
    .num {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .strong { font-weight: 600; }
    .summary-wrap {
      display: flex;
      justify-content: flex-end;
      margin-top: 14px;
    }
    .summary {
      width: 280px;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
      background: #f8fafc;
    }
    .sum-row {
      display: flex;
      justify-content: space-between;
      font-size: 11.5px;
      color: #475569;
      margin-bottom: 5px;
    }
    .sum-row.discount { color: #047857; }
    .sum-total {
      display: flex;
      justify-content: space-between;
      padding-top: 8px;
      margin-top: 6px;
      border-top: 1px solid #cbd5e1;
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
    }
    .note-box {
      margin-top: 14px;
      border: 1px dashed #cbd5e1;
      border-radius: 6px;
      padding: 10px 12px;
    }
    .note-title {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
      font-weight: 600;
      margin-bottom: 4px;
    }
    .note-text {
      font-size: 11.5px;
      color: #334155;
      white-space: pre-wrap;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 36px;
      page-break-inside: avoid;
    }
    .sign-col {
      text-align: center;
    }
    .sign-title {
      font-size: 12px;
      font-weight: 600;
      color: #0f172a;
    }
    .sign-hint {
      font-size: 10.5px;
      font-style: italic;
      color: #64748b;
      margin-top: 2px;
    }
    .sign-space {
      height: 68px;
      border-bottom: 1px dotted #cbd5e1;
      width: 180px;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h2 class="brand-name">${escapeHtml(payload.brandName)}</h2>
        ${payload.brandTagline ? `<p class="brand-tagline">${escapeHtml(payload.brandTagline)}</p>` : ''}
      </div>
      <div class="doc-heading">
        <h1>${escapeHtml(labels.heading)}</h1>
        <div class="doc-code">${escapeHtml(payload.code)}</div>
        ${payload.title && payload.title !== payload.code ? `<div class="doc-subtitle">${escapeHtml(payload.title)}</div>` : ''}
      </div>
    </div>

    <div class="info-grid">
      <div class="info-card">
        <div class="info-label">${escapeHtml(labels.customerLabel)}</div>
        <div class="customer-name">${escapeHtml(payload.customerName)}</div>
        ${payload.customerPhone ? `<div class="customer-sub num">${escapeHtml(payload.customerPhone)}</div>` : ''}
        ${payload.customerEmail ? `<div class="customer-sub">${escapeHtml(payload.customerEmail)}</div>` : ''}
      </div>
      <div class="info-card">
        ${metaLines.join('')}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="center" style="width: 44px;">${escapeHtml(labels.colNo)}</th>
          <th>${escapeHtml(labels.colProduct)}</th>
          <th class="right" style="width: 84px;">${escapeHtml(labels.colQty)}</th>
          ${
            hideMoney
              ? ''
              : `<th class="right" style="width: 120px;">${escapeHtml(labels.colUnitPrice)}</th>
          <th class="right" style="width: 130px;">${escapeHtml(labels.colAmount)}</th>`
          }
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    ${
      hideMoney
        ? ''
        : `<div class="summary-wrap">
      <div class="summary">
        <div class="sum-row">
          <span>${escapeHtml(labels.subtotalLabel)}</span>
          <span class="num">${escapeHtml(formatMoney(payload.subtotal, locale))}</span>
        </div>
        ${discountRow}
        ${shippingRow}
        <div class="sum-total">
          <span>${escapeHtml(labels.totalLabel)}</span>
          <span class="num">${escapeHtml(formatMoney(payload.total, locale))}</span>
        </div>
      </div>
    </div>`
    }

    ${noteBlock}

    <div class="signatures">
      <div class="sign-col">
        <div class="sign-title">${escapeHtml(labels.signPreparedBy)}</div>
        <div class="sign-hint">${escapeHtml(labels.signHint)}</div>
        <div class="sign-space"></div>
      </div>
      <div class="sign-col">
        <div class="sign-title">${escapeHtml(labels.signCustomer)}</div>
        <div class="sign-hint">${escapeHtml(labels.signHint)}</div>
        <div class="sign-space"></div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Prints an HTML document cleanly via a hidden same-origin iframe without calling window.open.
 */
export function printHtmlDocument(html: string): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      iframe.parentNode?.removeChild(iframe);
    } catch {
      // Ignore detach errors
    }
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    const handleAfterPrint = () => {
      win.removeEventListener('afterprint', handleAfterPrint);
      cleanup();
    };
    win.addEventListener('afterprint', handleAfterPrint);
    setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        cleanup();
      }
    }, 60);
    // Fallback cleanup if afterprint doesn't fire
    setTimeout(cleanup, 60_000);
  };

  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  if (!doc) {
    cleanup();
    return false;
  }
  doc.open();
  doc.write(html);
  doc.close();
  return true;
}

export interface ThermalReceipt80mmPayload {
  brandName: string;
  companyAddress?: string;
  companyPhone?: string;
  orderCode: string;
  createdAt: string;
  customerName: string;
  paymentSummary: string;
  items: { sku?: string; name: string; quantity: number; unitPrice: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  cashReceived?: number;
  changeDue?: number;
  splitBreakdown?: Array<{ label: string; amount: number }>;
  locale: 'vi' | 'en';
  labels: {
    receiptHeading: string;
    customer: string;
    payment: string;
    subtotal: string;
    discount: string;
    tax: string;
    total: string;
    cashReceived: string;
    changeDue: string;
    thankYou: string;
  };
}

/**
 * Generates compact 80mm (72mm printable width) thermal POS receipt HTML for iframe printing.
 */
export function buildThermalReceipt80mmHtml(payload: ThermalReceipt80mmPayload): string {
  const { locale, labels } = payload;
  const rowsHtml = payload.items
    .map(
      (it) => `
      <div class="item">
        <div class="item-name">${escapeHtml(it.name)}</div>
        <div class="item-meta">
          <span>${escapeHtml(it.quantity)} × ${escapeHtml(formatMoney(it.unitPrice, locale))}</span>
          <span class="strong">${escapeHtml(formatMoney(it.lineTotal, locale))}</span>
        </div>
      </div>`
    )
    .join('');

  const splitHtml =
    payload.splitBreakdown && payload.splitBreakdown.length > 0
      ? payload.splitBreakdown
          .filter((leg) => leg.amount > 0)
          .map(
            (leg) =>
              `<div class="row sub"><span>• ${escapeHtml(leg.label)}</span><span>${escapeHtml(formatMoney(leg.amount, locale))}</span></div>`
          )
          .join('')
      : '';

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.orderCode)}</title>
  <style>
    @page { size: 80mm auto; margin: 3mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #0f172a; font-family: "Courier New", ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.4; }
    .ticket { width: 72mm; margin: 0 auto; padding: 2mm 1mm; }
    .center { text-align: center; }
    .brand { font-size: 14px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
    .muted { font-size: 10px; color: #475569; }
    .dash { border-top: 1px dashed #94a3b8; margin: 6px 0; }
    .heading { font-size: 12px; font-weight: 700; text-transform: uppercase; margin-top: 4px; }
    .row { display: flex; justify-content: space-between; gap: 6px; padding: 1.5px 0; }
    .row.sub { font-size: 10px; color: #334155; }
    .row.total { font-size: 13px; font-weight: 700; padding-top: 4px; }
    .strong { font-weight: 700; }
    .item { padding: 3px 0; border-bottom: 1px dotted #cbd5e1; }
    .item:last-child { border-bottom: 0; }
    .item-name { font-weight: 600; word-break: break-word; }
    .item-meta { display: flex; justify-content: space-between; font-size: 10.5px; color: #334155; margin-top: 1px; }
    .thanks { margin-top: 10px; text-align: center; font-size: 10.5px; color: #334155; }
  </style>
</head>
<body>
  <div class="ticket">
    <div class="center">
      <div class="brand">${escapeHtml(payload.brandName)}</div>
      ${payload.companyAddress ? `<div class="muted">${escapeHtml(payload.companyAddress)}</div>` : ''}
      ${payload.companyPhone ? `<div class="muted">${escapeHtml(payload.companyPhone)}</div>` : ''}
      <div class="heading">${escapeHtml(labels.receiptHeading)}</div>
    </div>
    <div class="dash"></div>
    <div class="row"><span>#${escapeHtml(payload.orderCode)}</span><span>${escapeHtml(payload.createdAt)}</span></div>
    <div class="row sub"><span>${escapeHtml(labels.customer)}:</span><span>${escapeHtml(payload.customerName)}</span></div>
    <div class="row sub"><span>${escapeHtml(labels.payment)}:</span><span>${escapeHtml(payload.paymentSummary)}</span></div>
    <div class="dash"></div>
    <div>${rowsHtml}</div>
    <div class="dash"></div>
    <div class="row"><span>${escapeHtml(labels.subtotal)}</span><span>${escapeHtml(formatMoney(payload.subtotal, locale))}</span></div>
    ${payload.discount > 0 ? `<div class="row"><span>${escapeHtml(labels.discount)}</span><span>-${escapeHtml(formatMoney(payload.discount, locale))}</span></div>` : ''}
    ${payload.tax > 0 ? `<div class="row"><span>${escapeHtml(labels.tax)}</span><span>${escapeHtml(formatMoney(payload.tax, locale))}</span></div>` : ''}
    <div class="row total"><span>${escapeHtml(labels.total)}</span><span>${escapeHtml(formatMoney(payload.total, locale))}</span></div>
    ${splitHtml}
    ${typeof payload.cashReceived === 'number' && payload.cashReceived > 0 ? `<div class="row sub"><span>${escapeHtml(labels.cashReceived)}</span><span>${escapeHtml(formatMoney(payload.cashReceived, locale))}</span></div>` : ''}
    ${typeof payload.changeDue === 'number' && payload.changeDue > 0 ? `<div class="row sub strong"><span>${escapeHtml(labels.changeDue)}</span><span>${escapeHtml(formatMoney(payload.changeDue, locale))}</span></div>` : ''}
    <div class="dash"></div>
    <div class="thanks">${escapeHtml(labels.thankYou)}</div>
  </div>
</body>
</html>`;
}

