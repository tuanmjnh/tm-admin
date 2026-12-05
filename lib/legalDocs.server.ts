import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { getTenantBranding } from '@/lib/tenantBranding.server';

export type LegalDocSlug = 'privacy-policy' | 'terms-of-service';

export interface LocalizedLegalContent {
  title: string;
  html: string;
}

export interface LegalDocumentData {
  slug: LegalDocSlug;
  title: string;
  html: string;
  updatedAt: string;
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
      if (inOl) {
        html.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${formatInline(line.slice(2))}</li>`);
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
  brandName: string,
  contactEmail: string
): LocalizedLegalContent {
  let raw = '';
  try {
    raw = fs.readFileSync(filePath, 'utf8');
  } catch {
    raw = `# ${fallbackTitle}\n\nDocument unavailable.`;
  }

  const resolved = raw
    .replace(/\{\{BRAND_NAME\}\}/g, brandName)
    .replace(/\{\{CONTACT_EMAIL\}\}/g, contactEmail);

  const firstHeading = resolved.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = firstHeading || fallbackTitle;

  return {
    title,
    html: markdownToSafeHtml(resolved),
  };
}

export function loadLegalDocument(slug: LegalDocSlug): LegalDocumentData {
  const baseDir = path.join(process.cwd(), 'content', 'legal');
  const branding = getTenantBranding();
  const contactEmail = process.env.CONTACT_EMAIL?.trim() || 'support@tuanmjnh.dev';

  const enFallback = slug === 'privacy-policy' ? 'Privacy Policy' : 'Terms of Service';
  const viFallback = slug === 'privacy-policy' ? 'Chính sách bảo mật' : 'Điều khoản sử dụng';

  const en = parseLocalizedDoc(
    path.join(baseDir, `${slug}.md`),
    enFallback,
    branding.brand.name,
    contactEmail
  );
  const viPath = path.join(baseDir, `${slug}.vi.md`);
  const vi = fs.existsSync(viPath)
    ? parseLocalizedDoc(viPath, viFallback, branding.brand.name, contactEmail)
    : en;

  return {
    slug,
    title: en.title,
    html: en.html,
    updatedAt: '2026-11-27',
    locales: { en, vi },
  };
}
