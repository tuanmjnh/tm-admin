import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveLegalTokens,
  type CompanyLegalTokens,
} from '@/lib/legalPlaceholders';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export type LegalDocSlug = 'privacy-policy' | 'terms-of-service';

export interface LocalizedLegalContent {
  title: string;
  html: string;
}

export interface LocalizedLegalSeo {
  title: string;
  description: string;
}

export interface LegalDocumentData {
  slug: LegalDocSlug;
  title: string;
  html: string;
  updatedAt: string;
  source?: 'database' | 'file';
  seo?: {
    en: LocalizedLegalSeo;
    vi: LocalizedLegalSeo;
  };
  locales: {
    en: LocalizedLegalContent;
    vi: LocalizedLegalContent;
  };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInline(text: string): string {
  let out = escapeHtml(text);
  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  // Italic
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  // Links [label](url) - allow https, http, mailto, or relative /
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, url: string) => {
    const cleanUrl = url.trim();
    const safe =
      cleanUrl.startsWith('https://') ||
      cleanUrl.startsWith('http://') ||
      cleanUrl.startsWith('mailto:') ||
      cleanUrl.startsWith('/');
    if (!safe) return label;
    return `<a href="${escapeHtml(cleanUrl)}" rel="noopener noreferrer">${label}</a>`;
  });
  return out;
}

function markdownToSafeHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) {
      html.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      html.push('</ol>');
      inOl = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }

    if (line.startsWith('### ')) {
      closeLists();
      html.push(`<h3>${formatInline(line.slice(4))}</h3>`);
      continue;
    }
    if (line.startsWith('## ')) {
      closeLists();
      html.push(`<h2>${formatInline(line.slice(3))}</h2>`);
      continue;
    }
    if (line.startsWith('# ')) {
      closeLists();
      // Top H1 is rendered in the page header card
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      const bulletText = line.slice(2).trim();
      // Omit label-only contact bullets whose optional {{TOKEN}} resolved to empty (e.g. "**Tax ID:** ")
      if (/^\*\*[^*]+:\*\*\s*$/.test(bulletText)) {
        continue;
      }
      if (inOl) {
        html.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${formatInline(bulletText)}</li>`);
      continue;
    }

    const olMatch = line.match(/^\d+\.\s+(.*)$/);
    if (olMatch) {
      if (inUl) {
        html.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        html.push('<ol>');
        inOl = true;
      }
      html.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    html.push(`<p>${formatInline(line)}</p>`);
  }

  closeLists();
  return html.join('\n');
}

function parseLocalizedDoc(
  filePath: string,
  fallbackTitle: string,
  tokens: CompanyLegalTokens
): LocalizedLegalContent {
  let raw = '';
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    raw = `# ${fallbackTitle}\n\nDocument unavailable.`;
  }

  const resolved = resolveLegalTokens(raw, tokens);
  const firstHeading = resolved.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = firstHeading || fallbackTitle;

  return {
    title,
    html: markdownToSafeHtml(resolved),
  };
}

function formatIsoDate(value: Date | string | undefined): string {
  if (!value) return '2026-12-28';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '2026-12-28';
  return d.toISOString().slice(0, 10);
}

/**
 * Synchronous Markdown fallback loader (used when MongoDB is unavailable or no published StaticPage matches).
 */
export function loadLegalDocument(
  slug: LegalDocSlug,
  overrideTokens?: { en: CompanyLegalTokens; vi: CompanyLegalTokens }
): LegalDocumentData {
  const baseDir = path.join(process.cwd(), 'content', 'legal');
  const branding = getTenantBranding();
  const contactEmail = process.env.CONTACT_EMAIL?.trim() || 'support@tuanmjnh.dev';

  const defaultTokens: CompanyLegalTokens = {
    brandName: branding.brand.name,
    companyName: branding.brand.name,
    taxCode: '',
    email: contactEmail,
    phone: '',
    address: '',
    website: process.env.NEXT_PUBLIC_SITE_URL?.trim() || '',
  };

  const enTokens = overrideTokens?.en ?? defaultTokens;
  const viTokens = overrideTokens?.vi ?? defaultTokens;

  const enFallback = slug === 'privacy-policy' ? 'Privacy Policy' : 'Terms of Service';
  const viFallback = slug === 'privacy-policy' ? 'Chính sách bảo mật' : 'Điều khoản sử dụng';

  const en = parseLocalizedDoc(path.join(baseDir, `${slug}.md`), enFallback, enTokens);
  const viPath = path.join(baseDir, `${slug}.vi.md`);
  const vi = fs.existsSync(viPath)
    ? parseLocalizedDoc(viPath, viFallback, viTokens)
    : en;

  return {
    slug,
    title: en.title,
    html: en.html,
    updatedAt: '2026-12-28',
    source: 'file',
    seo: {
      en: {
        title: `${en.title} — ${enTokens.brandName}`,
        description: `${en.title} for ${enTokens.brandName}.`,
      },
      vi: {
        title: `${vi.title} — ${viTokens.brandName}`,
        description: `${vi.title} của ${viTokens.brandName}.`,
      },
    },
    locales: { en, vi },
  };
}

interface PublicPageItem {
  title?: string;
  body?: string;
  seo?: {
    title?: string;
    description?: string;
  };
  updatedAt?: string;
}

interface PublicPagesApiResponse {
  items?: PublicPageItem[];
}

function getInternalOrigin(): string {
  const port = process.env.PORT?.trim() || '3000';
  return `http://127.0.0.1:${port}`;
}

async function fetchPublicLegalPage(
  origin: string,
  slug: LegalDocSlug,
  locale: 'en' | 'vi'
): Promise<PublicPageItem | null> {
  const url = `${origin}/api/v1/public/pages?locale=${locale}&slug=${encodeURIComponent(slug)}`;
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(3000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as PublicPagesApiResponse;
  return data.items?.[0] ?? null;
}

/**
 * Loads `/privacy` or `/terms` dynamically via the shared `/api/v1/public/pages` API
 * (backed by MongoDB `StaticPage` with live `Company` token substitution and HTML sanitization).
 * Safely falls back to the local Markdown legal documents if DB/API is unavailable or unseeded
 * so OAuth verification URLs always return HTTP 200.
 */
export async function loadLegalDocumentAsync(slug: LegalDocSlug): Promise<LegalDocumentData> {
  const fileFallback = loadLegalDocument(slug);

  try {
    const origin = getInternalOrigin();
    const [enItem, viItem] = await Promise.all([
      fetchPublicLegalPage(origin, slug, 'en'),
      fetchPublicLegalPage(origin, slug, 'vi'),
    ]);

    if (!enItem && !viItem) return fileFallback;

    const enTitle = enItem?.title?.trim() || fileFallback.locales.en.title;
    const viTitle = viItem?.title?.trim() || fileFallback.locales.vi.title;
    const enHtml = enItem?.body?.trim() || fileFallback.locales.en.html;
    const viHtml = viItem?.body?.trim() || fileFallback.locales.vi.html;

    const enSeoTitle = enItem?.seo?.title?.trim() || fileFallback.seo?.en.title || enTitle;
    const viSeoTitle = viItem?.seo?.title?.trim() || fileFallback.seo?.vi.title || viTitle;
    const enSeoDesc = enItem?.seo?.description?.trim() || fileFallback.seo?.en.description || '';
    const viSeoDesc = viItem?.seo?.description?.trim() || fileFallback.seo?.vi.description || '';

    const updatedSource = enItem?.updatedAt || viItem?.updatedAt;

    return {
      slug,
      title: enTitle,
      html: enHtml,
      updatedAt: updatedSource ? formatIsoDate(updatedSource) : fileFallback.updatedAt,
      source: 'database',
      seo: {
        en: { title: enSeoTitle, description: enSeoDesc },
        vi: { title: viSeoTitle, description: viSeoDesc },
      },
      locales: {
        en: { title: enTitle, html: enHtml },
        vi: { title: viTitle, html: viHtml },
      },
    };
  } catch {
    return fileFallback;
  }
}
