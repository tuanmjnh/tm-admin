'use client';

import QRCode from 'qrcode';
import { encodeCode39Bars } from '@/lib/barcode';
import { escapeHtml } from '@/lib/printDocument';

export type LabelPaperPresetId =
  | 'thermal_50x30'
  | 'thermal_40x30'
  | 'thermal_70x40'
  | 'thermal_35x22_2up'
  | 'a4_tomy_145_65'
  | 'a4_tomy_146_40'
  | 'a4_tomy_144_30'
  | 'a4_tomy_143_24';

export type LabelCodeMode = 'qr_only' | 'qr_barcode' | 'barcode_only';
export type QrPayloadMode = 'sku' | 'url' | 'detail';

export interface LabelPaperPreset {
  id: LabelPaperPresetId;
  category: 'thermal' | 'a4';
  nameVi: string;
  nameEn: string;
  descriptionVi: string;
  descriptionEn: string;
  pageWidthMm: number;
  pageHeightMm: number;
  labelWidthMm: number;
  labelHeightMm: number;
  columns: number;
  rowsPerPage: number;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  gapXMm: number;
  gapYMm: number;
}

export const LABEL_PAPER_PRESETS: readonly LabelPaperPreset[] = [
  {
    id: 'thermal_50x30',
    category: 'thermal',
    nameVi: 'Tem cuộn nhiệt 50 × 30 mm',
    nameEn: 'Thermal Roll 50 × 30 mm',
    descriptionVi: '1 tem/hàng · Chuẩn máy in Xprinter / Godex / TSC',
    descriptionEn: '1 label/row · Standard Xprinter / Godex / TSC',
    pageWidthMm: 50,
    pageHeightMm: 30,
    labelWidthMm: 50,
    labelHeightMm: 30,
    columns: 1,
    rowsPerPage: 1,
    marginTopMm: 0,
    marginBottomMm: 0,
    marginLeftMm: 0,
    marginRightMm: 0,
    gapXMm: 0,
    gapYMm: 0,
  },
  {
    id: 'thermal_40x30',
    category: 'thermal',
    nameVi: 'Tem cuộn nhiệt 40 × 30 mm',
    nameEn: 'Thermal Roll 40 × 30 mm',
    descriptionVi: '1 tem/hàng · Nhỏ gọn dán phụ kiện / sản phẩm lẻ',
    descriptionEn: '1 label/row · Compact product & accessory sticker',
    pageWidthMm: 40,
    pageHeightMm: 30,
    labelWidthMm: 40,
    labelHeightMm: 30,
    columns: 1,
    rowsPerPage: 1,
    marginTopMm: 0,
    marginBottomMm: 0,
    marginLeftMm: 0,
    marginRightMm: 0,
    gapXMm: 0,
    gapYMm: 0,
  },
  {
    id: 'thermal_70x40',
    category: 'thermal',
    nameVi: 'Tem cuộn nhiệt 70 × 40 mm',
    nameEn: 'Thermal Roll 70 × 40 mm',
    descriptionVi: '1 tem/hàng · Tem nội thất / thùng hàng hiển thị đầy đủ',
    descriptionEn: '1 label/row · Furniture / carton full-info sticker',
    pageWidthMm: 70,
    pageHeightMm: 40,
    labelWidthMm: 70,
    labelHeightMm: 40,
    columns: 1,
    rowsPerPage: 1,
    marginTopMm: 0,
    marginBottomMm: 0,
    marginLeftMm: 0,
    marginRightMm: 0,
    gapXMm: 0,
    gapYMm: 0,
  },
  {
    id: 'thermal_35x22_2up',
    category: 'thermal',
    nameVi: 'Tem cuộn đôi 35 × 22 mm (2 tem/hàng)',
    nameEn: '2-Up Thermal Roll 35 × 22 mm',
    descriptionVi: 'Khổ giấy 72 mm · In nhanh số lượng lớn',
    descriptionEn: '72 mm roll width · High-speed dual sticker printing',
    pageWidthMm: 72,
    pageHeightMm: 22,
    labelWidthMm: 35,
    labelHeightMm: 22,
    columns: 2,
    rowsPerPage: 1,
    marginTopMm: 0,
    marginBottomMm: 0,
    marginLeftMm: 0.5,
    marginRightMm: 0.5,
    gapXMm: 1,
    gapYMm: 0,
  },
  {
    id: 'a4_tomy_143_24',
    category: 'a4',
    nameVi: 'Giấy A4 Decal Tomy 143 (24 tem · 66 × 33.8 mm)',
    nameEn: 'A4 Sticker Sheet Tomy 143 (24-up · 66 × 33.8 mm)',
    descriptionVi: '3 cột × 8 hàng · Đủ chỗ QR + Tên + Biến thể + Giá',
    descriptionEn: '3 cols × 8 rows · Spacious QR + Name + Variant + Price',
    pageWidthMm: 210,
    pageHeightMm: 297,
    labelWidthMm: 66,
    labelHeightMm: 33.8,
    columns: 3,
    rowsPerPage: 8,
    marginTopMm: 12,
    marginBottomMm: 12,
    marginLeftMm: 5,
    marginRightMm: 5,
    gapXMm: 1,
    gapYMm: 0.2,
  },
  {
    id: 'a4_tomy_144_30',
    category: 'a4',
    nameVi: 'Giấy A4 Decal Tomy 144 (30 tem · 66.7 × 25.4 mm)',
    nameEn: 'A4 Sticker Sheet Tomy 144 (30-up · 66.7 × 25.4 mm)',
    descriptionVi: '3 cột × 10 hàng · Cân bằng không gian & số lượng',
    descriptionEn: '3 cols × 10 rows · Balanced size & density',
    pageWidthMm: 210,
    pageHeightMm: 297,
    labelWidthMm: 66.7,
    labelHeightMm: 25.4,
    columns: 3,
    rowsPerPage: 10,
    marginTopMm: 13,
    marginBottomMm: 13,
    marginLeftMm: 4,
    marginRightMm: 4,
    gapXMm: 1,
    gapYMm: 1.5,
  },
  {
    id: 'a4_tomy_146_40',
    category: 'a4',
    nameVi: 'Giấy A4 Decal Tomy 146 (40 tem · 48.5 × 25.4 mm)',
    nameEn: 'A4 Sticker Sheet Tomy 146 (40-up · 48.5 × 25.4 mm)',
    descriptionVi: '4 cột × 10 hàng · Phổ biến cho kho & cửa hàng',
    descriptionEn: '4 cols × 10 rows · Standard retail & warehouse sheet',
    pageWidthMm: 210,
    pageHeightMm: 297,
    labelWidthMm: 48.5,
    labelHeightMm: 25.4,
    columns: 4,
    rowsPerPage: 10,
    marginTopMm: 13,
    marginBottomMm: 13,
    marginLeftMm: 6,
    marginRightMm: 6,
    gapXMm: 1.2,
    gapYMm: 1.5,
  },
  {
    id: 'a4_tomy_145_65',
    category: 'a4',
    nameVi: 'Giấy A4 Decal Tomy 145 (65 tem · 38 × 21.2 mm)',
    nameEn: 'A4 Sticker Sheet Tomy 145 (65-up · 38 × 21.2 mm)',
    descriptionVi: '5 cột × 13 hàng · Tem siêu nhỏ tiết kiệm giấy A4',
    descriptionEn: '5 cols × 13 rows · Compact high-density A4 stickers',
    pageWidthMm: 210,
    pageHeightMm: 297,
    labelWidthMm: 38,
    labelHeightMm: 21.2,
    columns: 5,
    rowsPerPage: 13,
    marginTopMm: 10,
    marginBottomMm: 10,
    marginLeftMm: 6,
    marginRightMm: 6,
    gapXMm: 2,
    gapYMm: 0.1,
  },
];

export function getLabelPaperPreset(id: LabelPaperPresetId): LabelPaperPreset {
  return LABEL_PAPER_PRESETS.find((p) => p.id === id) ?? LABEL_PAPER_PRESETS[0];
}

export async function generateQrSvgString(
  payload: string,
  opts?: { errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'; margin?: number }
): Promise<string> {
  const safeText = payload.trim() || 'SKU';
  return QRCode.toString(safeText, {
    type: 'svg',
    errorCorrectionLevel: opts?.errorCorrectionLevel ?? 'M',
    margin: opts?.margin ?? 1,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export async function generateQrPngDataUrl(
  payload: string,
  opts?: { width?: number; errorCorrectionLevel?: 'L' | 'M' | 'Q' | 'H'; margin?: number }
): Promise<string> {
  const safeText = payload.trim() || 'SKU';
  return QRCode.toDataURL(safeText, {
    width: opts?.width ?? 360,
    errorCorrectionLevel: opts?.errorCorrectionLevel ?? 'M',
    margin: opts?.margin ?? 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export interface PrintableQrLabelItem {
  id: string;
  productName: string;
  variantLabel?: string;
  sku: string;
  barcode?: string;
  price: number;
  uom?: string;
  warehouseTag?: string;
  qrPayload: string;
  copies: number;
}

export interface QrLabelSheetOptions {
  presetId: LabelPaperPresetId;
  codeMode: LabelCodeMode;
  showBrand: boolean;
  brandName: string;
  showProductName: boolean;
  showVariant: boolean;
  showSku: boolean;
  showPrice: boolean;
  showWarehouse: boolean;
  showCutGuides: boolean;
  locale: 'vi' | 'en';
}

function formatLabelPrice(amount: number, locale: 'vi' | 'en'): string {
  const num = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return `${new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(num)} ₫`;
}

function buildInlineCode39Svg(code: string): string {
  const bars = encodeCode39Bars(code);
  const totalUnits = bars.reduce((sum, b) => sum + b.units, 0) || 1;
  let cursor = 0;
  const rects: string[] = [];
  for (const bar of bars) {
    if (bar.dark) {
      rects.push(
        `<rect x="${cursor.toFixed(2)}" y="0" width="${bar.units.toFixed(2)}" height="28" fill="#0f172a"/>`
      );
    }
    cursor += bar.units;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalUnits.toFixed(2)} 28" preserveAspectRatio="none" class="barcode-svg">${rects.join('')}</svg>`;
}

/**
 * Generates an exact-millimeter HTML sticker sheet for thermal roll printers or A4 decal sheets.
 * Every text field is strictly HTML-escaped before interpolation.
 */
export async function buildQrLabelSheetHtml(
  items: PrintableQrLabelItem[],
  opts: QrLabelSheetOptions
): Promise<string> {
  const preset = getLabelPaperPreset(opts.presetId);
  const needsQr = opts.codeMode === 'qr_only' || opts.codeMode === 'qr_barcode';
  const needsBarcode = opts.codeMode === 'barcode_only' || opts.codeMode === 'qr_barcode';

  // Deduplicate QR SVG generation by payload
  const qrSvgCache = new Map<string, string>();
  if (needsQr) {
    const uniquePayloads = Array.from(new Set(items.map((it) => it.qrPayload.trim() || it.sku)));
    await Promise.all(
      uniquePayloads.map(async (text) => {
        const svg = await generateQrSvgString(text, { errorCorrectionLevel: 'M', margin: 0 });
        qrSvgCache.set(text, svg);
      })
    );
  }

  // Expand copies (capped at 400 labels per batch for browser print stability)
  const expanded: PrintableQrLabelItem[] = [];
  for (const item of items) {
    const qty = Math.max(0, Math.min(200, Math.round(item.copies || 0)));
    for (let i = 0; i < qty; i++) {
      expanded.push(item);
      if (expanded.length >= 400) break;
    }
    if (expanded.length >= 400) break;
  }

  const isCompact = preset.labelHeightMm <= 23 || preset.labelWidthMm <= 40;
  const qrSizeMm = Math.max(
    11,
    Math.min(
      preset.labelHeightMm - (isCompact ? 5 : 7),
      preset.labelWidthMm * (opts.codeMode === 'qr_barcode' ? 0.34 : 0.42)
    )
  );

  const renderLabelCard = (item: PrintableQrLabelItem): string => {
    const qrSvg = needsQr ? (qrSvgCache.get(item.qrPayload.trim() || item.sku) ?? '') : '';
    const barcodeValue = (item.barcode || item.sku || 'SKU').trim();
    const barcodeSvg = needsBarcode ? buildInlineCode39Svg(barcodeValue) : '';
    const showSideLayout = needsQr;

    const metaParts: string[] = [];
    if (opts.showBrand && opts.brandName.trim()) {
      metaParts.push(`<div class="lbl-brand">${escapeHtml(opts.brandName.trim())}</div>`);
    }
    if (opts.showProductName) {
      metaParts.push(`<div class="lbl-name">${escapeHtml(item.productName)}</div>`);
    }
    if (opts.showVariant && item.variantLabel) {
      metaParts.push(`<div class="lbl-variant">${escapeHtml(item.variantLabel)}</div>`);
    }
    if (opts.showWarehouse && item.warehouseTag) {
      metaParts.push(`<div class="lbl-wh">${escapeHtml(item.warehouseTag)}</div>`);
    }

    const footerParts: string[] = [];
    if (opts.showSku) {
      footerParts.push(`<span class="lbl-sku">${escapeHtml(item.sku)}</span>`);
    }
    if (opts.showPrice) {
      footerParts.push(
        `<span class="lbl-price">${escapeHtml(formatLabelPrice(item.price, opts.locale))}</span>`
      );
    }

    if (showSideLayout) {
      return `
        <div class="label-cell">
          <div class="lbl-row">
            <div class="lbl-qr" style="width:${qrSizeMm.toFixed(1)}mm;height:${qrSizeMm.toFixed(1)}mm;">
              ${qrSvg}
            </div>
            <div class="lbl-info">
              ${metaParts.join('')}
              ${needsBarcode ? `<div class="lbl-barcode-wrap">${barcodeSvg}</div>` : ''}
              ${footerParts.length > 0 ? `<div class="lbl-foot">${footerParts.join('')}</div>` : ''}
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="label-cell">
        <div class="lbl-stack">
          ${metaParts.join('')}
          <div class="lbl-barcode-wrap full">${barcodeSvg}</div>
          ${footerParts.length > 0 ? `<div class="lbl-foot">${footerParts.join('')}</div>` : ''}
        </div>
      </div>
    `;
  };

  const perPage = preset.columns * preset.rowsPerPage;
  const pagesHtml: string[] = [];

  if (preset.category === 'thermal') {
    for (let i = 0; i < expanded.length; i += preset.columns) {
      const slice = expanded.slice(i, i + preset.columns);
      pagesHtml.push(
        `<div class="sheet thermal">${slice.map(renderLabelCard).join('')}</div>`
      );
    }
  } else {
    for (let i = 0; i < expanded.length; i += perPage) {
      const slice = expanded.slice(i, i + perPage);
      pagesHtml.push(
        `<div class="sheet a4">${slice.map(renderLabelCard).join('')}</div>`
      );
    }
  }

  const borderCss = opts.showCutGuides ? '0.25mm dashed #cbd5e1' : 'none';
  const nameFontPt = isCompact ? 6.5 : preset.labelHeightMm >= 33 ? 8.5 : 7.5;
  const subFontPt = isCompact ? 5.5 : preset.labelHeightMm >= 33 ? 7 : 6.2;
  const priceFontPt = isCompact ? 7 : preset.labelHeightMm >= 33 ? 9.5 : 8;

  return `<!doctype html>
<html lang="${opts.locale}">
<head>
  <meta charset="utf-8" />
  <title>QR Labels (${expanded.length})</title>
  <style>
    @page {
      size: ${preset.pageWidthMm}mm ${preset.pageHeightMm}mm;
      margin: 0;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: ${preset.pageWidthMm}mm;
      height: ${preset.pageHeightMm}mm;
      padding: ${preset.marginTopMm}mm ${preset.marginRightMm}mm ${preset.marginBottomMm}mm ${preset.marginLeftMm}mm;
      display: grid;
      grid-template-columns: repeat(${preset.columns}, ${preset.labelWidthMm}mm);
      grid-auto-rows: ${preset.labelHeightMm}mm;
      column-gap: ${preset.gapXMm}mm;
      row-gap: ${preset.gapYMm}mm;
      align-content: start;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .sheet:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .label-cell {
      width: ${preset.labelWidthMm}mm;
      height: ${preset.labelHeightMm}mm;
      padding: ${isCompact ? '1.2mm 1.5mm' : '1.8mm 2.2mm'};
      border: ${borderCss};
      border-radius: ${opts.showCutGuides ? '1mm' : '0'};
      overflow: hidden;
      display: flex;
      flex-direction: column;
      justify-content: center;
      background: #ffffff;
    }
    .lbl-row {
      display: flex;
      align-items: center;
      gap: ${isCompact ? '1.3mm' : '2mm'};
      width: 100%;
      height: 100%;
    }
    .lbl-qr {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .lbl-qr svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .lbl-info {
      min-width: 0;
      flex: 1;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .lbl-stack {
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .lbl-brand {
      font-size: ${Math.max(5, subFontPt - 0.6)}pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lbl-name {
      font-size: ${nameFontPt}pt;
      font-weight: 700;
      line-height: 1.18;
      color: #0f172a;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .lbl-variant {
      font-size: ${subFontPt}pt;
      line-height: 1.15;
      color: #334155;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lbl-wh {
      font-size: ${Math.max(5, subFontPt - 0.5)}pt;
      color: #4f46e5;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lbl-barcode-wrap {
      width: 100%;
      height: ${isCompact ? '4.5mm' : '6mm'};
      margin: 0.4mm 0;
    }
    .lbl-barcode-wrap.full {
      height: ${isCompact ? '7mm' : '10mm'};
    }
    .barcode-svg {
      width: 100%;
      height: 100%;
      display: block;
    }
    .lbl-foot {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 1mm;
      border-top: 0.15mm solid #e2e8f0;
      padding-top: 0.6mm;
      margin-top: auto;
    }
    .lbl-sku {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: ${subFontPt}pt;
      font-weight: 600;
      color: #334155;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .lbl-price {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: ${priceFontPt}pt;
      font-weight: 800;
      color: #0f172a;
      white-space: nowrap;
      flex-shrink: 0;
    }
  </style>
</head>
<body>
  ${pagesHtml.join('\n')}
</body>
</html>`;
}
