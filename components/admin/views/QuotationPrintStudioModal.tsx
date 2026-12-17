'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  FileText,
  Palette,
  Printer,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { resolveLocalized } from '@/lib/i18n/messages';
import { joinLocalizedAddressValues, pickFirstLocalizedValue } from '@/lib/mapsEmbed';
import { escapeHtml, printHtmlDocument } from '@/lib/printDocument';
import { generateQrPngDataUrl } from '@/lib/qrcode';
import { cn } from '@/lib/utils';
import { useBrand } from '@/components/tm-ui/BrandProvider';
import { useI18n } from '@/components/tm-ui/I18nProvider';
import { ResponsiveModal } from '@/components/tm-ui/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { AppInput } from '@/components/ui/input';
import { AppSelect } from '@/components/ui/select';
import { AppTextarea } from '@/components/ui/textarea';
import type { CompanyFormData } from './SettingsView';
import type { QuotationItem } from '../types';

type QuotationTemplateStyle = 'modern' | 'classic' | 'compact';
type QuotationPaperSize = 'A4' | 'A5';

interface QuotationTemplatePrefs {
  template: QuotationTemplateStyle;
  paperSize: QuotationPaperSize;
  accentColor: string;
  customHeading: string;
  selectedBranchId: string;
  showLogo: boolean;
  showTaxAndWeb: boolean;
  showSku: boolean;
  showUom: boolean;
  showBankInfo: boolean;
  showQrCode: boolean;
  showSignatures: boolean;
  vatRate: number;
  termsText: string;
  signLeftTitle: string;
  signRightTitle: string;
  bankOverrideName: string;
  bankOverrideAccount: string;
  bankOverrideHolder: string;
  bankOverrideBranch: string;
}

const PREFS_STORAGE_KEY = 'tm_quotation_print_prefs_v1';

const ACCENT_SWATCHES = ['#4f46e5', '#0f172a', '#0f766e', '#b45309', '#be123c', '#1d4ed8'];

function sanitizeColor(hex: string | undefined, fallback = '#4f46e5'): string {
  const trimmed = (hex || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

/**
 * Safely embeds a company logo in print HTML:
 * - Allows validated HTTPS / relative image paths via `<img>`
 * - Converts safe inline `<svg ...>` (stripped of scripts/event handlers/foreignObject) to a data URI `<img>`
 *   so raw SVG can never execute scripts inside the print document.
 */
function buildSafeLogoImgHtml(rawLogo: string | undefined, altText: string): string {
  const trimmed = (rawLogo || '').trim();
  if (!trimmed) return '';

  if (/^<svg\b/i.test(trimmed)) {
    const cleaned = trimmed
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
      .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '')
      .replace(/filter\s*=\s*"url\(#[^"]*\)"/gi, '');
    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
    return `<img src="${escapeHtml(dataUri)}" alt="${escapeHtml(altText)}" class="company-logo" />`;
  }

  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/png;base64,') ||
    trimmed.startsWith('data:image/jpeg;base64,') ||
    trimmed.startsWith('data:image/webp;base64,')
  ) {
    return `<img src="${escapeHtml(trimmed)}" alt="${escapeHtml(altText)}" class="company-logo" />`;
  }

  return '';
}

function formatMoneyVnd(amount: number, locale: 'vi' | 'en'): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US').format(safe)} ₫`;
}

export interface QuotationPrintStudioModalProps {
  open: boolean;
  onClose: () => void;
  quotation: QuotationItem | null;
  statusLabel: string;
  company?: CompanyFormData;
  showToast: (msg: string) => void;
}

export function QuotationPrintStudioModal({
  open,
  onClose,
  quotation,
  statusLabel,
  company,
  showToast,
}: QuotationPrintStudioModalProps) {
  const { locale, t, defaultContentLocale } = useI18n();
  const { brand } = useBrand();
  const safeLocale: 'vi' | 'en' = locale === 'en' ? 'en' : 'vi';

  const defaultTermsVi =
    '• Báo giá có hiệu lực trong vòng 14 ngày kể từ ngày phát hành.\n• Thời gian giao hàng & lắp đặt: 03–07 ngày làm việc sau khi xác nhận đơn hàng.\n• Thanh toán: Đặt cọc 50% khi xác nhận, thanh toán 50% còn lại khi bàn giao nghiệm thu.';
  const defaultTermsEn =
    '• This quotation is valid for 14 days from the issue date.\n• Delivery & installation lead time: 3–7 business days upon confirmation.\n• Payment terms: 50% deposit on confirmation, 50% balance upon delivery.';

  const activeBranches = useMemo(
    () => (company?.addresses ?? []).filter((a) => a.isActive !== false),
    [company?.addresses]
  );

  const buildDefaultPrefs = (): QuotationTemplatePrefs => {
    const defaultBranch = activeBranches.find((b) => b.isDefault) ?? activeBranches[0];
    return {
      template: 'modern',
      paperSize: 'A4',
      accentColor: sanitizeColor(brand.primaryColor, '#4f46e5'),
      customHeading: safeLocale === 'vi' ? 'BẢNG BÁO GIÁ' : 'SALES QUOTATION',
      selectedBranchId: defaultBranch?.id ?? '',
      showLogo: true,
      showTaxAndWeb: true,
      showSku: true,
      showUom: true,
      showBankInfo: true,
      showQrCode: true,
      showSignatures: true,
      vatRate: quotation?.vatRate ?? 0,
      termsText: safeLocale === 'vi' ? defaultTermsVi : defaultTermsEn,
      signLeftTitle: safeLocale === 'vi' ? 'ĐẠI DIỆN BÊN BÁO GIÁ' : 'PREPARED BY',
      signRightTitle: safeLocale === 'vi' ? 'XÁC NHẬN KHÁCH HÀNG' : 'CUSTOMER ACCEPTANCE',
      bankOverrideName: company?.bankInfo?.bankName || '',
      bankOverrideAccount: company?.bankInfo?.accountNumber || '',
      bankOverrideHolder: company?.bankInfo?.accountHolder || '',
      bankOverrideBranch: company?.bankInfo?.branch || '',
    };
  };

  const [prefs, setPrefs] = useState<QuotationTemplatePrefs>(buildDefaultPrefs);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [activeControlTab, setActiveControlTab] = useState<'style' | 'company' | 'terms'>('style');

  // Hydrate saved preferences from localStorage when opening
  useEffect(() => {
    if (!open) return;
    const defaults = buildDefaultPrefs();
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<QuotationTemplatePrefs>;
        setPrefs({
          ...defaults,
          ...parsed,
          vatRate:
            typeof quotation?.vatRate === 'number' && quotation.vatRate > 0
              ? quotation.vatRate
              : (parsed.vatRate ?? defaults.vatRate),
          // Keep live company bank info if saved override is empty
          bankOverrideName: parsed.bankOverrideName || defaults.bankOverrideName,
          bankOverrideAccount: parsed.bankOverrideAccount || defaults.bankOverrideAccount,
          bankOverrideHolder: parsed.bankOverrideHolder || defaults.bankOverrideHolder,
          bankOverrideBranch: parsed.bankOverrideBranch || defaults.bankOverrideBranch,
          selectedBranchId:
            parsed.selectedBranchId && activeBranches.some((b) => b.id === parsed.selectedBranchId)
              ? parsed.selectedBranchId
              : defaults.selectedBranchId,
        });
        return;
      }
    } catch {
      // Ignore storage errors
    }
    setPrefs(defaults);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quotation?.id, company?.brandName, activeBranches.length]);

  const updatePrefs = (patch: Partial<QuotationTemplatePrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  // Generate scannable QR for quotation reference
  useEffect(() => {
    if (!open || !quotation || !prefs.showQrCode) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    const qrContent = [
      quotation.quotationCode,
      company?.brandName || brand.name,
      quotation.customerName,
      formatMoneyVnd(quotation.total, safeLocale),
    ]
      .filter(Boolean)
      .join(' | ');
    generateQrPngDataUrl(qrContent, { width: 180, margin: 1 })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [open, quotation, prefs.showQrCode, company?.brandName, brand.name, safeLocale]);

  const resolvedCompany = useMemo(() => {
    const legalName =
      resolveLocalized(company?.companyName, locale, defaultContentLocale) ||
      company?.brandName ||
      brand.name;
    const brandTitle = company?.brandName || brand.name;
    const branchObj = activeBranches.find((b) => b.id === prefs.selectedBranchId) ?? activeBranches[0];
    const branchAddress = branchObj
      ? joinLocalizedAddressValues(branchObj.fullAddress, locale) ||
        joinLocalizedAddressValues(branchObj.address, locale)
      : company?.address || '';
    const branchPhone = branchObj?.phone || company?.hotline || company?.phone || '';
    const branchEmail = branchObj?.email || company?.email || '';
    return {
      legalName,
      brandTitle,
      taxCode: company?.taxCode || '',
      website: company?.website || '',
      address: branchAddress,
      phone: branchPhone,
      email: branchEmail,
      logo: company?.logo || '',
      tagline: brand.tagline || '',
    };
  }, [company, activeBranches, prefs.selectedBranchId, locale, defaultContentLocale, brand.name, brand.tagline]);

  const previewHtml = useMemo(() => {
    if (!quotation) return '';

    const accent = sanitizeColor(prefs.accentColor, '#4f46e5');
    const isClassic = prefs.template === 'classic';
    const isCompact = prefs.template === 'compact';
    const isA5 = prefs.paperSize === 'A5';

    const subtotal = quotation.subtotal || 0;
    const discount = quotation.discount || 0;
    const shippingFee = quotation.shippingFee || 0;
    const taxableBase = Math.max(0, subtotal - discount);
    const vatAmount =
      prefs.vatRate > 0 ? Math.round((taxableBase * prefs.vatRate) / 100) : 0;
    const grandTotal = Math.max(0, taxableBase + vatAmount + shippingFee);

    const logoHtml = prefs.showLogo
      ? buildSafeLogoImgHtml(resolvedCompany.logo, resolvedCompany.legalName)
      : '';

    const contactParts = [
      resolvedCompany.phone ? `${t('fieldPhone')}: ${resolvedCompany.phone}` : '',
      resolvedCompany.email ? `Email: ${resolvedCompany.email}` : '',
      prefs.showTaxAndWeb && resolvedCompany.website ? resolvedCompany.website : '',
    ].filter(Boolean);

    const rowsHtml = quotation.items
      .map((line, idx) => {
        const displaySku = line.variantSku ? `${line.sku || ''} · ${line.variantSku}` : line.sku;
        const skuLine =
          prefs.showSku && displaySku
            ? `<div class="sku">SKU: ${escapeHtml(displaySku)}</div>`
            : '';
        const uomCell = prefs.showUom
          ? `<td class="center">${escapeHtml(line.uom || (safeLocale === 'vi' ? 'Cái' : 'Pc'))}</td>`
          : '';
        return `
          <tr>
            <td class="num center">${idx + 1}</td>
            <td>
              <div class="item-name">${escapeHtml(line.productName)}</div>
              ${skuLine}
            </td>
            ${uomCell}
            <td class="num right">${escapeHtml(line.quantity)}</td>
            <td class="num right">${escapeHtml(formatMoneyVnd(line.unitPrice, safeLocale))}</td>
            <td class="num right strong">${escapeHtml(formatMoneyVnd(line.lineTotal, safeLocale))}</td>
          </tr>
        `;
      })
      .join('');

    const hasBankDetails =
      prefs.showBankInfo &&
      (prefs.bankOverrideName.trim() ||
        prefs.bankOverrideAccount.trim() ||
        prefs.bankOverrideHolder.trim());

    const bankHtml = hasBankDetails
      ? `
        <div class="bank-box">
          <div class="box-label">${escapeHtml(t('quotPrintBankHeading'))}</div>
          ${prefs.bankOverrideName.trim() ? `<div><strong>${escapeHtml(prefs.bankOverrideName.trim())}</strong>${prefs.bankOverrideBranch.trim() ? ` — ${escapeHtml(prefs.bankOverrideBranch.trim())}` : ''}</div>` : ''}
          ${prefs.bankOverrideAccount.trim() ? `<div class="num">${escapeHtml(t('quotPrintBankAccLabel'))}: <strong>${escapeHtml(prefs.bankOverrideAccount.trim())}</strong></div>` : ''}
          ${prefs.bankOverrideHolder.trim() ? `<div>${escapeHtml(t('quotPrintBankHolderLabel'))}: <strong>${escapeHtml(prefs.bankOverrideHolder.trim())}</strong></div>` : ''}
        </div>
      `
      : '';

    const qrHtml =
      prefs.showQrCode && qrDataUrl
        ? `
          <div class="qr-box">
            <img src="${escapeHtml(qrDataUrl)}" alt="QR ${escapeHtml(quotation.quotationCode)}" />
            <div class="qr-cap">${escapeHtml(quotation.quotationCode)}</div>
          </div>
        `
        : '';

    const combinedNote = [quotation.note?.trim(), prefs.termsText.trim()]
      .filter(Boolean)
      .join('\n\n');

    const noteHtml = combinedNote
      ? `
        <div class="terms-box">
          <div class="box-label">${escapeHtml(t('quotPrintTermsHeading'))}</div>
          <div class="terms-text">${escapeHtml(combinedNote)}</div>
        </div>
      `
      : '';

    const signHtml = prefs.showSignatures
      ? `
        <div class="signatures">
          <div class="sign-col">
            <div class="sign-title">${escapeHtml(prefs.signLeftTitle)}</div>
            <div class="sign-sub">${escapeHtml(resolvedCompany.legalName)}</div>
            <div class="sign-hint">${escapeHtml(t('docSignHint'))}</div>
            <div class="sign-space"></div>
          </div>
          <div class="sign-col">
            <div class="sign-title">${escapeHtml(prefs.signRightTitle)}</div>
            <div class="sign-sub">${escapeHtml(quotation.customerName)}</div>
            <div class="sign-hint">${escapeHtml(t('docSignHint'))}</div>
            <div class="sign-space"></div>
          </div>
        </div>
      `
      : '';

    const headingText = prefs.customHeading.trim() || t('docQuotationHeading');
    const validUntilDisplay = quotation.validUntil ? quotation.validUntil.slice(0, 10) : '';

    const headerHtml = isClassic
      ? `
        <div class="header classic">
          <div class="company-row">
            ${logoHtml ? `<div class="logo-wrap">${logoHtml}</div>` : ''}
            <div class="company-meta">
              <div class="company-legal">${escapeHtml(resolvedCompany.legalName)}</div>
              ${prefs.showTaxAndWeb && resolvedCompany.taxCode ? `<div class="company-line">${escapeHtml(t('fieldTaxCode'))}: <strong class="num">${escapeHtml(resolvedCompany.taxCode)}</strong></div>` : ''}
              ${resolvedCompany.address ? `<div class="company-line">${escapeHtml(t('fieldAddress'))}: ${escapeHtml(resolvedCompany.address)}</div>` : ''}
              ${contactParts.length > 0 ? `<div class="company-line">${escapeHtml(contactParts.join('  |  '))}</div>` : ''}
            </div>
          </div>
          <div class="classic-title-wrap">
            <h1>${escapeHtml(headingText)}</h1>
            <div class="doc-code">${escapeHtml(quotation.quotationCode)}${quotation.title && quotation.title !== quotation.quotationCode ? ` — ${escapeHtml(quotation.title)}` : ''}</div>
          </div>
        </div>
      `
      : `
        <div class="header modern">
          <div class="brand-col">
            <div class="company-row">
              ${logoHtml ? `<div class="logo-wrap">${logoHtml}</div>` : ''}
              <div>
                <div class="company-legal">${escapeHtml(resolvedCompany.legalName)}</div>
                ${resolvedCompany.brandTitle && resolvedCompany.brandTitle !== resolvedCompany.legalName ? `<div class="brand-sub">${escapeHtml(resolvedCompany.brandTitle)}</div>` : ''}
              </div>
            </div>
            <div class="company-meta">
              ${prefs.showTaxAndWeb && resolvedCompany.taxCode ? `<div class="company-line">${escapeHtml(t('fieldTaxCode'))}: <strong class="num">${escapeHtml(resolvedCompany.taxCode)}</strong></div>` : ''}
              ${resolvedCompany.address ? `<div class="company-line">${escapeHtml(resolvedCompany.address)}</div>` : ''}
              ${contactParts.length > 0 ? `<div class="company-line">${escapeHtml(contactParts.join(' · '))}</div>` : ''}
            </div>
          </div>
          <div class="doc-col">
            <h1>${escapeHtml(headingText)}</h1>
            <div class="doc-code">${escapeHtml(quotation.quotationCode)}</div>
            ${quotation.title && quotation.title !== quotation.quotationCode ? `<div class="doc-subtitle">${escapeHtml(quotation.title)}</div>` : ''}
          </div>
        </div>
      `;

    return `<!doctype html>
<html lang="${safeLocale}">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(quotation.quotationCode)} - ${escapeHtml(resolvedCompany.legalName)}</title>
  <style>
    @page { size: ${prefs.paperSize}; margin: ${isA5 ? '9mm' : '13mm'}; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: ${isA5 ? '8px' : '16px'};
      font-family: "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: ${isCompact || isA5 ? '10.5px' : '12px'};
      line-height: 1.48;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @media print {
      body { padding: 0; }
    }
    .sheet {
      max-width: ${isA5 ? '540px' : '780px'};
      margin: 0 auto;
    }
    .header.modern {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 12px;
      border-bottom: 2.5px solid ${accent};
    }
    .header.classic {
      padding-bottom: 10px;
      border-bottom: 2px double #0f172a;
    }
    .company-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .logo-wrap {
      width: ${isCompact || isA5 ? '38px' : '48px'};
      height: ${isCompact || isA5 ? '38px' : '48px'};
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .company-logo {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
    .company-legal {
      font-size: ${isCompact || isA5 ? '13px' : '15px'};
      font-weight: 700;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.01em;
    }
    .brand-sub {
      font-size: 11px;
      color: ${accent};
      font-weight: 600;
    }
    .company-meta {
      margin-top: 4px;
    }
    .company-line {
      font-size: ${isCompact || isA5 ? '9.5px' : '10.5px'};
      color: #475569;
      line-height: 1.4;
    }
    .doc-col {
      text-align: right;
      flex-shrink: 0;
    }
    .doc-col h1, .classic-title-wrap h1 {
      margin: 0;
      font-size: ${isCompact || isA5 ? '16px' : '20px'};
      font-weight: 800;
      letter-spacing: 0.05em;
      color: ${isClassic ? '#0f172a' : accent};
      text-transform: uppercase;
    }
    .classic-title-wrap {
      text-align: center;
      margin-top: 12px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
    }
    .doc-code {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11.5px;
      font-weight: 600;
      color: #334155;
      margin-top: 3px;
    }
    .doc-subtitle {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
      max-width: 240px;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1.25fr 1fr;
      gap: 12px;
      margin-top: 14px;
    }
    .info-card {
      border: 1px solid ${isClassic ? '#94a3b8' : '#e2e8f0'};
      border-radius: ${isClassic ? '2px' : '6px'};
      padding: ${isCompact ? '8px 10px' : '10px 12px'};
      background: ${isClassic ? '#ffffff' : '#f8fafc'};
    }
    .box-label {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: ${isClassic ? '#0f172a' : accent};
      font-weight: 700;
      margin-bottom: 4px;
    }
    .customer-name {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
    }
    .customer-sub {
      font-size: 11px;
      color: #475569;
      margin-top: 2px;
    }
    .meta-line {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: #334155;
      margin-bottom: 3px;
    }
    .meta-line:last-child { margin-bottom: 0; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 14px;
    }
    thead th {
      background: ${isClassic ? '#f1f5f9' : accent};
      color: ${isClassic ? '#0f172a' : '#ffffff'};
      font-size: ${isCompact ? '10px' : '11px'};
      font-weight: 600;
      text-align: left;
      padding: ${isCompact ? '6px 7px' : '8px 9px'};
      border: 1px solid ${isClassic ? '#94a3b8' : accent};
    }
    tbody td {
      padding: ${isCompact ? '5.5px 7px' : '7.5px 9px'};
      border: 1px solid ${isClassic ? '#cbd5e1' : '#e2e8f0'};
      vertical-align: top;
    }
    tbody tr:nth-child(even) {
      background: ${isClassic ? '#ffffff' : '#f8fafc'};
    }
    .item-name { font-weight: 600; color: #0f172a; }
    .sku {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 9.5px;
      color: #64748b;
      margin-top: 2px;
    }
    .num {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .strong { font-weight: 700; }
    .bottom-grid {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 14px;
      margin-top: 14px;
    }
    .left-extras {
      flex: 1;
      display: flex;
      gap: 10px;
      align-items: flex-start;
    }
    .bank-box {
      flex: 1;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 8px 10px;
      background: #f8fafc;
      font-size: 10.5px;
      line-height: 1.5;
    }
    .qr-box {
      width: 78px;
      flex-shrink: 0;
      text-align: center;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 4px;
      background: #ffffff;
    }
    .qr-box img {
      width: 68px;
      height: 68px;
      display: block;
      margin: 0 auto;
    }
    .qr-cap {
      font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 8px;
      color: #475569;
      margin-top: 2px;
      word-break: break-all;
    }
    .summary {
      width: ${isA5 ? '210px' : '270px'};
      flex-shrink: 0;
      border: 1px solid ${isClassic ? '#94a3b8' : '#cbd5e1'};
      border-radius: ${isClassic ? '2px' : '6px'};
      padding: 9px 11px;
      background: #f8fafc;
    }
    .sum-row {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: #475569;
      margin-bottom: 4px;
    }
    .sum-row.discount { color: #047857; }
    .sum-total {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding-top: 7px;
      margin-top: 6px;
      border-top: 1.5px solid ${accent};
      font-size: 13px;
      font-weight: 800;
      color: #0f172a;
    }
    .terms-box {
      margin-top: 12px;
      border: 1px dashed #cbd5e1;
      border-radius: 6px;
      padding: 9px 11px;
      background: #ffffff;
    }
    .terms-text {
      font-size: 10.5px;
      color: #334155;
      white-space: pre-wrap;
      line-height: 1.55;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 28px;
      margin-top: 26px;
      page-break-inside: avoid;
    }
    .sign-col { text-align: center; }
    .sign-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #0f172a;
      text-transform: uppercase;
    }
    .sign-sub {
      font-size: 10.5px;
      color: #334155;
      margin-top: 2px;
    }
    .sign-hint {
      font-size: 10px;
      font-style: italic;
      color: #64748b;
      margin-top: 2px;
    }
    .sign-space {
      height: 62px;
      border-bottom: 1px dotted #94a3b8;
      width: 170px;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${headerHtml}

    <div class="info-grid">
      <div class="info-card">
        <div class="box-label">${escapeHtml(t('docCustomerLabel'))}</div>
        <div class="customer-name">${escapeHtml(quotation.customerName)}</div>
        ${quotation.customerPhone ? `<div class="customer-sub num">${escapeHtml(t('fieldPhone'))}: ${escapeHtml(quotation.customerPhone)}</div>` : ''}
        ${quotation.customerEmail ? `<div class="customer-sub">Email: ${escapeHtml(quotation.customerEmail)}</div>` : ''}
      </div>
      <div class="info-card">
        <div class="box-label">${escapeHtml(t('quotPrintDocInfoHeading'))}</div>
        <div class="meta-line"><span>${escapeHtml(t('docDateLabel'))}:</span> <strong class="num">${escapeHtml(quotation.createdAt)}</strong></div>
        ${validUntilDisplay ? `<div class="meta-line"><span>${escapeHtml(t('docValidUntilLabel'))}:</span> <strong class="num">${escapeHtml(validUntilDisplay)}</strong></div>` : ''}
        ${quotation.packageCode ? `<div class="meta-line"><span>${escapeHtml(t('quotationFieldPackageCode'))}:</span> <strong class="num">${escapeHtml(quotation.packageCode)}</strong></div>` : ''}
        ${quotation.investorName ? `<div class="meta-line"><span>${escapeHtml(t('quotationFieldInvestorName'))}:</span> <strong>${escapeHtml(quotation.investorName)}</strong></div>` : ''}
        ${quotation.receivingUnit ? `<div class="meta-line"><span>${escapeHtml(t('quotationFieldReceivingUnit'))}:</span> <strong>${escapeHtml(quotation.receivingUnit)}</strong></div>` : ''}
        <div class="meta-line"><span>${escapeHtml(t('colStatus'))}:</span> <strong>${escapeHtml(statusLabel)}</strong></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="center" style="width: 38px;">${escapeHtml(t('docItemColNo'))}</th>
          <th>${escapeHtml(t('docItemColProduct'))}</th>
          ${prefs.showUom ? `<th class="center" style="width: 56px;">${escapeHtml(t('quotPrintColUom'))}</th>` : ''}
          <th class="right" style="width: 60px;">${escapeHtml(t('docItemColQty'))}</th>
          <th class="right" style="width: 105px;">${escapeHtml(t('docItemColUnitPrice'))}</th>
          <th class="right" style="width: 118px;">${escapeHtml(t('docItemColAmount'))}</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="bottom-grid">
      <div class="left-extras">
        ${bankHtml}
        ${qrHtml}
      </div>
      <div class="summary">
        <div class="sum-row">
          <span>${escapeHtml(t('orderSubtotal'))}</span>
          <span class="num">${escapeHtml(formatMoneyVnd(subtotal, safeLocale))}</span>
        </div>
        ${discount > 0 ? `<div class="sum-row discount"><span>${escapeHtml(t('fieldDiscount'))}</span><span class="num">-${escapeHtml(formatMoneyVnd(discount, safeLocale))}</span></div>` : ''}
        ${vatAmount > 0 ? `<div class="sum-row"><span>VAT (${prefs.vatRate}%)</span><span class="num">${escapeHtml(formatMoneyVnd(vatAmount, safeLocale))}</span></div>` : ''}
        ${shippingFee > 0 ? `<div class="sum-row"><span>${escapeHtml(t('quotationFieldShippingFee'))}</span><span class="num">${escapeHtml(formatMoneyVnd(shippingFee, safeLocale))}</span></div>` : ''}
        <div class="sum-total">
          <span>${escapeHtml(t('colTotal'))}</span>
          <span class="num">${escapeHtml(formatMoneyVnd(grandTotal, safeLocale))}</span>
        </div>
      </div>
    </div>

    ${noteHtml}
    ${signHtml}
  </div>
</body>
</html>`;
  }, [quotation, prefs, resolvedCompany, qrDataUrl, statusLabel, safeLocale, t]);

  const handlePrint = () => {
    if (!previewHtml) return;
    const ok = printHtmlDocument(previewHtml);
    if (!ok) {
      showToast(t('docPrintError'));
    }
  };

  const handleResetPrefs = () => {
    const defaults = buildDefaultPrefs();
    setPrefs(defaults);
    try {
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
    } catch {
      // Ignore
    }
    showToast(t('quotPrintResetToast'));
  };

  return (
    <ResponsiveModal
      open={open && Boolean(quotation)}
      onClose={onClose}
      title={
        quotation
          ? `${t('quotPrintStudioTitle')} · ${quotation.quotationCode}`
          : t('quotPrintStudioTitle')
      }
      description={resolvedCompany.legalName}
      icon={FileText}
      size="xl"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 rounded-md font-normal"
            onClick={handleResetPrefs}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('quotPrintResetBtn')}</span>
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={onClose}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 rounded-md font-normal"
              onClick={handlePrint}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t('docPrintNowBtn')}</span>
            </Button>
          </div>
        </div>
      }
    >
      {quotation && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* LEFT: Template Customizer Controls */}
          <div className="space-y-3 lg:col-span-4">
            <div className="grid grid-cols-3 gap-1 rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/50 p-1">
              {(
                [
                  { id: 'style', label: t('quotPrintTabStyle'), icon: Palette },
                  { id: 'company', label: t('quotPrintTabCompany'), icon: Building2 },
                  { id: 'terms', label: t('quotPrintTabTerms'), icon: SlidersHorizontal },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveControlTab(tab.id)}
                    className={cn(
                      'inline-flex h-7 items-center justify-center gap-1 rounded text-[11px] transition-colors',
                      activeControlTab === tab.id
                        ? 'bg-[var(--tm-surface-solid)] font-medium text-indigo-600 shadow-xs dark:text-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    )}
                  >
                    <Icon className="h-3 w-3" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {activeControlTab === 'style' && (
              <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3 text-xs">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {t('quotPrintTemplateLabel')}
                  </span>
                  <AppSelect
                    value={prefs.template}
                    onChange={(e) =>
                      updatePrefs({ template: e.target.value as QuotationTemplateStyle })
                    }
                    className="mt-1"
                  >
                    <option value="modern">{t('quotPrintTplModern')}</option>
                    <option value="classic">{t('quotPrintTplClassic')}</option>
                    <option value="compact">{t('quotPrintTplCompact')}</option>
                  </AppSelect>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {t('quotPrintPaperLabel')}
                    </span>
                    <AppSelect
                      value={prefs.paperSize}
                      onChange={(e) =>
                        updatePrefs({ paperSize: e.target.value as QuotationPaperSize })
                      }
                      className="mt-1"
                    >
                      <option value="A4">A4 (210×297 mm)</option>
                      <option value="A5">A5 (148×210 mm)</option>
                    </AppSelect>
                  </label>

                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-200">VAT (%)</span>
                    <AppSelect
                      value={String(prefs.vatRate)}
                      onChange={(e) => updatePrefs({ vatRate: Number(e.target.value) || 0 })}
                      className="mt-1"
                    >
                      <option value="0">{t('quotPrintVatNone')}</option>
                      <option value="8">VAT 8%</option>
                      <option value="10">VAT 10%</option>
                    </AppSelect>
                  </label>
                </div>

                <div>
                  <span className="block font-medium text-slate-700 dark:text-slate-200">
                    {t('quotPrintAccentLabel')}
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    {ACCENT_SWATCHES.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => updatePrefs({ accentColor: color })}
                        className={cn(
                          'h-6 w-6 rounded-md border transition-transform',
                          prefs.accentColor.toLowerCase() === color
                            ? 'scale-110 border-slate-900 ring-2 ring-indigo-500/40 dark:border-white'
                            : 'border-slate-300 dark:border-white/20'
                        )}
                        style={{ backgroundColor: color }}
                        aria-label={color}
                      />
                    ))}
                    <input
                      type="color"
                      value={sanitizeColor(prefs.accentColor)}
                      onChange={(e) => updatePrefs({ accentColor: e.target.value })}
                      className="h-6 w-8 cursor-pointer rounded border border-[var(--tm-hairline)] bg-transparent p-0"
                    />
                  </div>
                </div>

                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {t('quotPrintHeadingLabel')}
                  </span>
                  <AppInput
                    showCount={false}
                    value={prefs.customHeading}
                    onChange={(e) => updatePrefs({ customHeading: e.target.value })}
                    className="mt-1 h-8 text-xs"
                  />
                </label>

                <div className="grid grid-cols-2 gap-x-2 gap-y-2 border-t border-[var(--tm-hairline)] pt-2.5">
                  {[
                    { k: 'showLogo', label: t('quotPrintToggleLogo') },
                    { k: 'showTaxAndWeb', label: t('quotPrintToggleTaxWeb') },
                    { k: 'showSku', label: t('quotPrintToggleSku') },
                    { k: 'showUom', label: t('quotPrintToggleUom') },
                    { k: 'showBankInfo', label: t('quotPrintToggleBank') },
                    { k: 'showQrCode', label: t('quotPrintToggleQr') },
                    { k: 'showSignatures', label: t('quotPrintToggleSign') },
                  ].map((item) => {
                    const key = item.k as keyof QuotationTemplatePrefs;
                    return (
                      <label
                        key={item.k}
                        className="flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-200"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(prefs[key])}
                          onChange={(e) => updatePrefs({ [key]: e.target.checked })}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
                        />
                        <span className="truncate">{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {activeControlTab === 'company' && (
              <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3 text-xs">
                <div className="rounded-md border border-[var(--tm-hairline)] bg-[var(--tm-surface-solid)] p-2.5">
                  <p className="font-medium text-slate-900 dark:text-slate-100">
                    {resolvedCompany.legalName}
                  </p>
                  {resolvedCompany.taxCode && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {t('fieldTaxCode')}: {resolvedCompany.taxCode}
                    </p>
                  )}
                  {resolvedCompany.address && (
                    <p className="mt-0.5 text-[11px] text-slate-500">{resolvedCompany.address}</p>
                  )}
                </div>

                {activeBranches.length > 1 && (
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {t('quotPrintBranchSelectLabel')}
                    </span>
                    <AppSelect
                      value={prefs.selectedBranchId}
                      onChange={(e) => updatePrefs({ selectedBranchId: e.target.value })}
                      className="mt-1"
                    >
                      {activeBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {pickFirstLocalizedValue(b.label, locale) || b.id}
                        </option>
                      ))}
                    </AppSelect>
                  </label>
                )}

                <div className="space-y-2 border-t border-[var(--tm-hairline)] pt-2.5">
                  <p className="font-medium text-slate-700 dark:text-slate-200">
                    {t('quotPrintBankHeading')}
                  </p>
                  <AppInput
                    showCount={false}
                    value={prefs.bankOverrideName}
                    onChange={(e) => updatePrefs({ bankOverrideName: e.target.value })}
                    placeholder={t('quotPrintBankNamePlaceholder')}
                    className="h-8 text-xs"
                  />
                  <AppInput
                    showCount={false}
                    value={prefs.bankOverrideAccount}
                    onChange={(e) => updatePrefs({ bankOverrideAccount: e.target.value })}
                    placeholder={t('quotPrintBankAccLabel')}
                    className="h-8 font-mono text-xs"
                  />
                  <AppInput
                    showCount={false}
                    value={prefs.bankOverrideHolder}
                    onChange={(e) => updatePrefs({ bankOverrideHolder: e.target.value })}
                    placeholder={t('quotPrintBankHolderLabel')}
                    className="h-8 text-xs"
                  />
                  <AppInput
                    showCount={false}
                    value={prefs.bankOverrideBranch}
                    onChange={(e) => updatePrefs({ bankOverrideBranch: e.target.value })}
                    placeholder={t('quotPrintBankBranchPlaceholder')}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            {activeControlTab === 'terms' && (
              <div className="space-y-3 rounded-lg border border-[var(--tm-hairline)] bg-[var(--tm-surface-subtle)]/30 p-3 text-xs">
                <label className="block">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {t('quotPrintTermsHeading')}
                  </span>
                  <AppTextarea
                    rows={5}
                    showCount={false}
                    value={prefs.termsText}
                    onChange={(e) => updatePrefs({ termsText: e.target.value })}
                    className="mt-1 text-xs"
                  />
                </label>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {t('quotPrintSignLeftLabel')}
                    </span>
                    <AppInput
                      showCount={false}
                      value={prefs.signLeftTitle}
                      onChange={(e) => updatePrefs({ signLeftTitle: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {t('quotPrintSignRightLabel')}
                    </span>
                    <AppInput
                      showCount={false}
                      value={prefs.signRightTitle}
                      onChange={(e) => updatePrefs({ signRightTitle: e.target.value })}
                      className="mt-1 h-8 text-xs"
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Live WYSIWYG Document Preview */}
          <div className="space-y-2 lg:col-span-8">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {t('quotPrintLivePreviewLabel')}
              </span>
              <span className="font-mono text-[11px]">
                {prefs.paperSize} · {prefs.template.toUpperCase()}
              </span>
            </div>
            <div className="overflow-hidden rounded-lg border border-[var(--tm-hairline)] bg-slate-200/70 p-2 dark:bg-[#0b0e14]">
              <iframe
                title={`${t('quotPrintStudioTitle')} ${quotation.quotationCode}`}
                srcDoc={previewHtml}
                sandbox="allow-same-origin"
                className="h-[560px] w-full rounded bg-white shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </ResponsiveModal>
  );
}
