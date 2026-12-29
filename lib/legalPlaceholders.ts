/**
 * Pure client/server-safe helpers for dynamic legal pages (`/privacy`, `/terms`)
 * and automatic Company Settings token substitution (`{{BRAND_NAME}}`, etc.).
 */

export interface CompanyLegalTokens {
  brandName: string;
  companyName: string;
  taxCode: string;
  email: string;
  phone: string;
  address: string;
  website?: string;
}

export const PRIVACY_SLUGS = ['privacy', 'privacy-policy', 'chinh-sach-bao-mat'] as const;
export const TERMS_SLUGS = ['terms', 'terms-of-service', 'dieu-khoan-su-dung'] as const;

const PRIVACY_SLUG_SET = new Set<string>(PRIVACY_SLUGS);
const TERMS_SLUG_SET = new Set<string>(TERMS_SLUGS);

/**
 * Expands a canonical or localized legal page slug to all equivalent aliases
 * so both `tm-admin` and `tm-site` resolve the same MongoDB `StaticPage` document.
 */
export function expandLegalSlugAliases(rawSlug: string): string[] {
  const slug = rawSlug.trim().toLowerCase();
  if (!slug) return [];
  if (PRIVACY_SLUG_SET.has(slug)) return [...PRIVACY_SLUGS];
  if (TERMS_SLUG_SET.has(slug)) return [...TERMS_SLUGS];
  return [slug];
}

function escapeHtmlValue(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface CompanyTokenSource {
  brandName?: string;
  companyName?: Record<string, string>;
  taxCode?: string;
  email?: string;
  phone?: string;
  hotline?: string;
  address?: string;
  website?: string;
  addresses?: Array<{
    isDefault?: boolean;
    isActive?: boolean;
    address?: Record<string, string>;
    fullAddress?: Record<string, string>;
  }>;
}

function pickLocalized(
  record: Record<string, string> | undefined,
  locale: string,
  defaultLocale: string
): string {
  if (!record) return '';
  const exact = record[locale]?.trim();
  if (exact) return exact;
  const fallback = record[defaultLocale]?.trim();
  if (fallback) return fallback;
  const first = Object.values(record).find((v) => typeof v === 'string' && v.trim().length > 0);
  return first?.trim() ?? '';
}

/**
 * Builds normalized legal placeholders from `Company` settings with safe fallbacks.
 */
export function buildCompanyLegalTokens(
  company: CompanyTokenSource | null | undefined,
  locale: string,
  defaultLocale: string,
  fallback: { brandName: string; email: string }
): CompanyLegalTokens {
  const brandName = company?.brandName?.trim() || fallback.brandName;
  const companyName = pickLocalized(company?.companyName, locale, defaultLocale) || brandName;
  const activeAddresses = Array.isArray(company?.addresses)
    ? company.addresses.filter((a) => a && a.isActive !== false)
    : [];
  const primaryAddr = activeAddresses.find((a) => a.isDefault) ?? activeAddresses[0];
  const resolvedAddr =
    pickLocalized(primaryAddr?.fullAddress, locale, defaultLocale) ||
    pickLocalized(primaryAddr?.address, locale, defaultLocale) ||
    company?.address?.trim() ||
    '';

  return {
    brandName,
    companyName,
    taxCode: company?.taxCode?.trim() || '',
    email: company?.email?.trim() || fallback.email,
    phone: company?.hotline?.trim() || company?.phone?.trim() || '',
    address: resolvedAddr,
    website: company?.website?.trim() || '',
  };
}

/**
 * Replaces supported `{{TOKEN}}` placeholders with live company settings.
 * Pass `{ escapeHtml: true }` whenever interpolating into sanitized HTML.
 */
export function resolveLegalTokens(
  input: string,
  tokens: CompanyLegalTokens,
  options?: { escapeHtml?: boolean }
): string {
  if (!input || !input.includes('{{')) return input;
  const fmt = (val: string | undefined) => {
    const clean = (val ?? '').trim();
    return options?.escapeHtml ? escapeHtmlValue(clean) : clean;
  };
  let out = input
    .replace(/\{\{\s*BRAND_NAME\s*\}\}/g, fmt(tokens.brandName))
    .replace(/\{\{\s*COMPANY_NAME\s*\}\}/g, fmt(tokens.companyName))
    .replace(/\{\{\s*TAX_CODE\s*\}\}/g, fmt(tokens.taxCode))
    .replace(/\{\{\s*CONTACT_EMAIL\s*\}\}/g, fmt(tokens.email))
    .replace(/\{\{\s*CONTACT_PHONE\s*\}\}/g, fmt(tokens.phone))
    .replace(/\{\{\s*COMPANY_ADDRESS\s*\}\}/g, fmt(tokens.address))
    .replace(/\{\{\s*WEBSITE\s*\}\}/g, fmt(tokens.website));

  // Clean up empty optional fragments when taxCode/website/etc. are blank
  if (!tokens.taxCode?.trim()) {
    out = out
      .replace(/\s*\((?:MST|Tax ID|Mã số thuế):\s*\)/gi, '')
      .replace(/<li>\s*(?:<strong>)?(?:Mã số thuế|MST|Tax ID):?(?:<\/strong>)?\s*:?\s*<\/li>/gi, '');
  }
  if (!tokens.website?.trim()) {
    out = out.replace(/<li>\s*(?:<strong>)?Website:?(?:<\/strong>)?\s*:?\s*<\/li>/gi, '');
  }
  if (!tokens.address?.trim()) {
    out = out.replace(/<li>\s*(?:<strong>)?(?:Địa chỉ|Address|Địa chỉ trụ sở|Headquarters):?(?:<\/strong>)?\s*:?\s*<\/li>/gi, '');
  }
  return out;
}
