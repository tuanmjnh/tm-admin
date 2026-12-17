'use client';

import {
  CHROME_AI_ERROR_CODES,
  checkChromeLocalAIStatus,
  extractJSON,
  smartRouter,
  toChromeAIError,
  translateObject,
  type ChromeAIErrorCode,
} from '@tuanmjnh/tm-chrome-ai';
import { apiFetch } from '@/lib/apiClient';
import type { MessageKey } from '@/lib/i18n/messages';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';

export const CHROME_AI_ERROR_KEY_MAP: Record<ChromeAIErrorCode, MessageKey> = {
  [CHROME_AI_ERROR_CODES.UNSUPPORTED]: 'chromeAiErrUnsupported',
  [CHROME_AI_ERROR_CODES.UNAVAILABLE]: 'chromeAiErrUnavailable',
  [CHROME_AI_ERROR_CODES.NEEDS_DOWNLOAD]: 'chromeAiErrNeedsDownload',
  [CHROME_AI_ERROR_CODES.DOWNLOADING]: 'chromeAiErrDownloading',
  [CHROME_AI_ERROR_CODES.ABORTED]: 'chromeAiErrAborted',
  [CHROME_AI_ERROR_CODES.QUOTA_EXCEEDED]: 'chromeAiErrQuotaExceeded',
  [CHROME_AI_ERROR_CODES.TRANSLATION_FAILED]: 'chromeAiErrTranslationFailed',
  [CHROME_AI_ERROR_CODES.JSON_PARSE_FAILED]: 'chromeAiErrJsonParseFailed',
  [CHROME_AI_ERROR_CODES.EXTENSION_POPUP_BLOCKED]: 'chromeAiErrPopupBlocked',
  [CHROME_AI_ERROR_CODES.INVALID_INPUT]: 'chromeAiErrInvalidInput',
  [CHROME_AI_ERROR_CODES.UNKNOWN]: 'chromeAiErrUnknown',
};

export interface ResolvedChromeAiError {
  code: ChromeAIErrorCode;
  messageKey: MessageKey;
  defaultMessage: string;
  messageParams?: Record<string, string | number>;
  fallbackSuggested: boolean;
}

/**
 * Normalizes any thrown Chrome Built-in AI error into a structured `ChromeAIErrorCode`
 * and matching app i18n `MessageKey` (supports tm-chrome-ai 0.3.0 i18n error codes).
 */
export function resolveChromeAiError(err: unknown): ResolvedChromeAiError {
  const normalized = toChromeAIError(err);
  const messageKey = CHROME_AI_ERROR_KEY_MAP[normalized.code] ?? 'chromeAiErrUnknown';
  return {
    code: normalized.code,
    messageKey,
    defaultMessage: normalized.message,
    messageParams: normalized.messageParams,
    fallbackSuggested: normalized.fallbackSuggested,
  };
}

/**
 * Formats a Chrome Built-in AI error using the active app i18n translator (`vi` / `en`),
 * preserving relevant context parameters (e.g. task/API name) and code when helpful.
 */
export function formatChromeAiError(
  err: unknown,
  t: (key: MessageKey) => string
): string {
  const info = resolveChromeAiError(err);
  const base = t(info.messageKey) || info.defaultMessage;
  const target =
    info.messageParams?.apiName ??
    info.messageParams?.taskType ??
    info.messageParams?.model;
  if (target) {
    return `${base} (${String(target)})`;
  }
  return base;
}

const PREFER_CHROME_AI_KEY = 'tm-admin-prefer-chrome-ai';

export type EditorAiAction =
  | 'summarize'
  | 'rewrite'
  | 'proofread'
  | 'translate_vi'
  | 'translate_en';

export interface ProductSeoHybridInput {
  sku?: string;
  nameVi?: string;
  nameEn?: string;
  categoryName?: string;
  price?: number;
  tags?: string[];
  currentDescription?: string;
}

export interface ProductSeoHybridData {
  name: { vi: string; en: string };
  description: { vi: string; en: string };
  seo: {
    metaTitle: { vi: string; en: string };
    metaDescription: { vi: string; en: string };
    keywords: string[];
  };
}

export interface ProductSeoHybridResult {
  ok: boolean;
  source?: 'chrome-local' | 'server';
  providerLabel?: string;
  data?: ProductSeoHybridData;
  error?: string;
  chromeErrorCode?: ChromeAIErrorCode;
}

export interface EditorTransformHybridInput {
  action: EditorAiAction;
  html: string;
  language?: 'vi' | 'en';
}

export interface EditorTransformHybridResult {
  ok: boolean;
  source?: 'chrome-local' | 'server';
  providerLabel?: string;
  html?: string;
  error?: string;
  chromeErrorCode?: ChromeAIErrorCode;
}

export type EditorGenerateMode =
  | 'article'
  | 'outline'
  | 'project_desc'
  | 'product_desc'
  | 'email_reply';

export type EditorGenerateTone =
  | 'professional'
  | 'luxury'
  | 'friendly'
  | 'concise'
  | 'seo';

export interface EditorGenerateInput {
  mode: EditorGenerateMode;
  prompt: string;
  contextTitle?: string;
  tone?: EditorGenerateTone;
  language?: 'vi' | 'en';
}

export interface EditorGenerateResult {
  ok: boolean;
  providerLabel?: string;
  model?: string;
  html?: string;
  suggestedTitle?: string;
  suggestedExcerpt?: string;
  error?: string;
}

export interface CmsTranslateInput {
  sourceLocale: 'vi' | 'en';
  targetLocale: 'vi' | 'en';
  title?: string;
  excerpt?: string;
  seoTitle?: string;
  seoDescription?: string;
  bodyHtml?: string;
}

export interface CmsTranslateData {
  title: string;
  excerpt: string;
  seoTitle: string;
  seoDescription: string;
  bodyHtml: string;
}

export interface CmsTranslateResult {
  ok: boolean;
  source?: 'chrome-local' | 'server';
  providerLabel?: string;
  data?: CmsTranslateData;
  error?: string;
  chromeErrorCode?: ChromeAIErrorCode;
}

export function getPreferChromeLocalAI(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(PREFER_CHROME_AI_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setPreferChromeLocalAI(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFER_CHROME_AI_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

interface RawEnglishProductSeo {
  nameEn?: string;
  summaryParagraph?: string;
  highlights?: string[];
  metaTitleEn?: string;
  metaDescriptionEn?: string;
  keywords?: string[];
}

function escapePlainText(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function plainTextToHtml(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  const lines = trimmed
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bulletLines = lines.filter((l) => /^[-*•]\s+/.test(l));
  if (bulletLines.length > 0 && bulletLines.length === lines.length) {
    const items = lines.map((l) => `<li>${escapePlainText(l.replace(/^[-*•]\s+/, ''))}</li>`).join('');
    return sanitizeRichHtml(`<ul>${items}</ul>`);
  }
  const parts: string[] = [];
  let listBuf: string[] = [];
  const flushList = () => {
    if (listBuf.length > 0) {
      parts.push(`<ul>${listBuf.map((item) => `<li>${escapePlainText(item)}</li>`).join('')}</ul>`);
      listBuf = [];
    }
  };
  for (const line of lines) {
    if (/^[-*•]\s+/.test(line)) {
      listBuf.push(line.replace(/^[-*•]\s+/, ''));
    } else {
      flushList();
      parts.push(`<p>${escapePlainText(line)}</p>`);
    }
  }
  flushList();
  return sanitizeRichHtml(parts.join(''));
}

interface HtmlBlockSegment {
  tag: 'h1' | 'h2' | 'h3' | 'blockquote' | 'li' | 'p';
  text: string;
}

function extractHtmlSegments(html: string): HtmlBlockSegment[] {
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    const plain = htmlToPlainText(html);
    return plain
      ? plain
          .split(/\n+/)
          .map((line) => line.trim())
          .filter(Boolean)
          .map((text) => ({ tag: 'p' as const, text }))
      : [];
  }

  const doc = new DOMParser().parseFromString(sanitizeRichHtml(html), 'text/html');
  const blocks = doc.body.querySelectorAll('h1, h2, h3, p, li, blockquote');
  const segments: HtmlBlockSegment[] = [];
  blocks.forEach((el) => {
    const tag = el.tagName.toLowerCase();
    // Skip wrapper <p> inside <li> or <blockquote> to prevent duplication
    if (tag === 'p' && el.closest('li, blockquote')) return;
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'blockquote' || tag === 'li') {
      segments.push({ tag, text });
    } else {
      segments.push({ tag: 'p', text });
    }
  });

  if (segments.length === 0) {
    const fallback = (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (fallback) segments.push({ tag: 'p', text: fallback });
  }
  return segments;
}

function reassembleHtmlSegments(segments: HtmlBlockSegment[], translatedTexts: string[]): string {
  const parts: string[] = [];
  let listBuf: string[] = [];
  const flushList = () => {
    if (listBuf.length > 0) {
      parts.push(`<ul>${listBuf.map((t) => `<li>${escapePlainText(t)}</li>`).join('')}</ul>`);
      listBuf = [];
    }
  };
  segments.forEach((seg, idx) => {
    const text = (translatedTexts[idx] ?? seg.text).trim();
    if (!text) return;
    if (seg.tag === 'li') {
      listBuf.push(text);
    } else {
      flushList();
      parts.push(`<${seg.tag}>${escapePlainText(text)}</${seg.tag}>`);
    }
  });
  flushList();
  return sanitizeRichHtml(parts.join(''));
}

function buildDescriptionHtml(summary: string, highlights: string[]): string {
  const parts: string[] = [];
  if (summary.trim()) {
    parts.push(`<p>${escapePlainText(summary.trim())}</p>`);
  }
  const cleanPoints = highlights.map((h) => h.trim()).filter(Boolean).slice(0, 6);
  if (cleanPoints.length > 0) {
    parts.push(`<ul>${cleanPoints.map((h) => `<li>${escapePlainText(h)}</li>`).join('')}</ul>`);
  }
  return sanitizeRichHtml(parts.join(''));
}

async function tryChromeLocalProductSeo(
  input: ProductSeoHybridInput
): Promise<ProductSeoHybridData | null> {
  const status = await checkChromeLocalAIStatus({ requireVietnameseTranslators: true });
  if (status.overallStatus !== 'READY') return null;

  const seedSummary = JSON.stringify({
    sku: input.sku || '',
    nameVi: input.nameVi || '',
    nameEn: input.nameEn || '',
    category: input.categoryName || '',
    priceVnd: input.price || 0,
    tags: input.tags || [],
    existingDescription: (input.currentDescription || '').slice(0, 800),
  });

  const english = await extractJSON<RawEnglishProductSeo>(
    seedSummary,
    '{ "nameEn": string, "summaryParagraph": string, "highlights": string[], "metaTitleEn": string, "metaDescriptionEn": string, "keywords": string[] }',
    {
      temperature: 0.3,
      responseSchema: {
        type: 'object',
        properties: {
          nameEn: { type: 'string' },
          summaryParagraph: { type: 'string' },
          highlights: { type: 'array', items: { type: 'string' } },
          metaTitleEn: { type: 'string' },
          metaDescriptionEn: { type: 'string' },
          keywords: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'nameEn',
          'summaryParagraph',
          'highlights',
          'metaTitleEn',
          'metaDescriptionEn',
          'keywords',
        ],
      },
    }
  );

  const nameEn = (english.nameEn || input.nameEn || input.nameVi || '').trim().slice(0, 240);
  const summaryEn = (english.summaryParagraph || '').trim().slice(0, 1200);
  const highlightsEn = Array.isArray(english.highlights)
    ? english.highlights.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 5)
    : [];
  const metaTitleEn = (english.metaTitleEn || nameEn).trim().slice(0, 120);
  const metaDescriptionEn = (english.metaDescriptionEn || summaryEn).trim().slice(0, 320);
  const keywords = Array.isArray(english.keywords)
    ? english.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 10)
    : [];

  if (!nameEn || (!summaryEn && highlightsEn.length === 0)) {
    return null;
  }

  const translated = await translateObject(
    {
      nameVi: input.nameVi?.trim() ? '' : nameEn,
      summaryVi: summaryEn,
      highlightsVi: highlightsEn,
      metaTitleVi: metaTitleEn,
      metaDescriptionVi: metaDescriptionEn,
    },
    'en',
    'vi'
  );

  const finalNameVi = (input.nameVi?.trim() || translated.nameVi || nameEn).slice(0, 240);
  const finalHighlightsVi = Array.isArray(translated.highlightsVi)
    ? translated.highlightsVi.map((x) => String(x || '').trim()).filter(Boolean)
    : [];

  return {
    name: {
      vi: finalNameVi,
      en: nameEn,
    },
    description: {
      vi: buildDescriptionHtml(translated.summaryVi || '', finalHighlightsVi),
      en: buildDescriptionHtml(summaryEn, highlightsEn),
    },
    seo: {
      metaTitle: {
        vi: (translated.metaTitleVi || finalNameVi).trim().slice(0, 120),
        en: metaTitleEn,
      },
      metaDescription: {
        vi: (translated.metaDescriptionVi || translated.summaryVi || '').trim().slice(0, 320),
        en: metaDescriptionEn,
      },
      keywords,
    },
  };
}

/**
 * Hybrid AI Product Copy & Bilingual SEO generator:
 * 1. If the user prefers Chrome Local AI and Gemini Nano + VI<->EN Translators are READY on-device,
 *    runs locally at $0 API cost via `@tuanmjnh/tm-chrome-ai`.
 * 2. Otherwise (or on any local runtime error), automatically falls back to `/api/ai/assist`
 *    powered by `@tuanmjnh/tm-ai-client` and the workspace's configured server AI providers.
 */
export async function generateProductSeoHybrid(
  input: ProductSeoHybridInput
): Promise<ProductSeoHybridResult> {
  let chromeErrorCode: ChromeAIErrorCode | undefined;
  if (getPreferChromeLocalAI()) {
    try {
      const localData = await tryChromeLocalProductSeo(input);
      if (localData) {
        return {
          ok: true,
          source: 'chrome-local',
          providerLabel: 'Chrome Local AI · Gemini Nano',
          data: localData,
        };
      }
    } catch (err) {
      chromeErrorCode = resolveChromeAiError(err).code;
      // Fall back transparently to configured server AI provider
    }
  }

  try {
    const res = await apiFetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'product_seo_bilingual',
        nameVi: input.nameVi || input.nameEn || '',
        nameEn: input.nameEn || undefined,
        sku: input.sku || undefined,
        categoryName: input.categoryName || undefined,
        price: input.price && input.price > 0 ? input.price : undefined,
        tags: input.tags && input.tags.length > 0 ? input.tags : undefined,
        currentDescription: input.currentDescription || undefined,
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.data) {
      return {
        ok: false,
        error: typeof payload?.error === 'string' ? payload.error : undefined,
        chromeErrorCode,
      };
    }
    return {
      ok: true,
      source: 'server',
      providerLabel: typeof payload.providerKey === 'string' ? payload.providerKey : 'Server AI',
      data: payload.data as ProductSeoHybridData,
    };
  } catch {
    return { ok: false, chromeErrorCode };
  }
}

async function tryChromeLocalEditorTransform(
  input: EditorTransformHybridInput
): Promise<{ html: string; providerLabel: string } | null> {
  const plainText = htmlToPlainText(input.html);
  if (!plainText) return null;
  const language = input.language ?? 'vi';

  if (input.action === 'translate_en' || input.action === 'translate_vi') {
    const status = await checkChromeLocalAIStatus({ requireVietnameseTranslators: true });
    const targetLang = input.action === 'translate_en' ? 'en' : 'vi';
    const sourceLang = targetLang === 'en' ? 'vi' : 'en';
    const hasPack =
      status.overallStatus === 'READY' ||
      (sourceLang === 'vi'
        ? status.components.translatorViToEn === 'available'
        : status.components.translatorEnToVi === 'available');
    if (!hasPack) return null;

    const segments = extractHtmlSegments(input.html);
    if (segments.length === 0) return null;
    const translated = await translateObject(
      { blocks: segments.map((s) => s.text) },
      sourceLang,
      targetLang
    );
    const blocks = Array.isArray(translated.blocks) ? translated.blocks : [];
    const html = reassembleHtmlSegments(segments, blocks);
    return html ? { html, providerLabel: 'Chrome Local AI · Translator' } : null;
  }

  if (input.action === 'summarize') {
    let sourceForSummarizer = plainText;
    if (language === 'vi') {
      const status = await checkChromeLocalAIStatus({ requireVietnameseTranslators: true });
      if (
        status.components.translatorViToEn !== 'available' ||
        status.components.translatorEnToVi !== 'available'
      ) {
        return null;
      }
      const tr = await translateObject({ text: plainText }, 'vi', 'en');
      sourceForSummarizer = tr.text || plainText;
    }
    const dispatched = await smartRouter.summarize(sourceForSummarizer, {
      type: 'key-points',
      length: 'medium',
      format: 'plain-text',
    });
    const summaryEn = dispatched.result;
    if (!summaryEn.trim()) return null;
    const html =
      language === 'vi'
        ? plainTextToHtml((await translateObject({ text: summaryEn }, 'en', 'vi')).text || summaryEn)
        : plainTextToHtml(summaryEn);
    return html
      ? { html, providerLabel: `Chrome Local AI · ${dispatched.apiUsed}` }
      : null;
  }

  if (input.action === 'rewrite') {
    let sourceForRewriter = plainText;
    if (language === 'vi') {
      const status = await checkChromeLocalAIStatus({ requireVietnameseTranslators: true });
      if (
        status.components.translatorViToEn !== 'available' ||
        status.components.translatorEnToVi !== 'available'
      ) {
        return null;
      }
      const tr = await translateObject({ text: plainText }, 'vi', 'en');
      sourceForRewriter = tr.text || plainText;
    }
    const dispatched = await smartRouter.rewrite(sourceForRewriter, {
      tone: 'as-is',
      length: 'as-is',
      format: 'plain-text',
    });
    const rewrittenEn = dispatched.result;
    if (!rewrittenEn.trim()) return null;
    const html =
      language === 'vi'
        ? plainTextToHtml((await translateObject({ text: rewrittenEn }, 'en', 'vi')).text || rewrittenEn)
        : plainTextToHtml(rewrittenEn);
    return html
      ? { html, providerLabel: `Chrome Local AI · ${dispatched.apiUsed}` }
      : null;
  }

  if (input.action === 'proofread' && language === 'en') {
    const dispatched = await smartRouter.proofread(plainText);
    const corrected =
      typeof dispatched.result?.correctedInput === 'string' &&
      dispatched.result.correctedInput.trim()
        ? dispatched.result.correctedInput
        : '';
    const html = corrected ? plainTextToHtml(corrected) : '';
    return html
      ? { html, providerLabel: `Chrome Local AI · ${dispatched.apiUsed}` }
      : null;
  }

  return null;
}

/**
 * Hybrid AI RichTextEditor transform (Summarize, Rewrite, Proofread, Translate VI<->EN).
 * Runs locally on Chrome Built-in AI (preferring lightweight Small Expert Models via `smartRouter`)
 * when preferred & ready, otherwise falls back to `/api/ai/assist`.
 */
export async function transformRichTextHybrid(
  input: EditorTransformHybridInput
): Promise<EditorTransformHybridResult> {
  let chromeErrorCode: ChromeAIErrorCode | undefined;
  if (getPreferChromeLocalAI()) {
    try {
      const localResult = await tryChromeLocalEditorTransform(input);
      if (localResult) {
        return {
          ok: true,
          source: 'chrome-local',
          providerLabel: localResult.providerLabel,
          html: localResult.html,
        };
      }
    } catch (err) {
      chromeErrorCode = resolveChromeAiError(err).code;
      // Fall back transparently to configured server AI provider
    }
  }

  try {
    const res = await apiFetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'editor_transform',
        action: input.action,
        contentHtml: input.html.slice(0, 16_000),
        language: input.language ?? 'vi',
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.data?.html) {
      return {
        ok: false,
        error: typeof payload?.error === 'string' ? payload.error : undefined,
        chromeErrorCode,
      };
    }
    return {
      ok: true,
      source: 'server',
      providerLabel: typeof payload.providerKey === 'string' ? payload.providerKey : 'Server AI',
      html: sanitizeRichHtml(String(payload.data.html)),
    };
  } catch {
    return { ok: false, chromeErrorCode };
  }
}

async function tryChromeLocalCmsTranslate(
  input: CmsTranslateInput
): Promise<CmsTranslateData | null> {
  if (input.sourceLocale === input.targetLocale) return null;
  const status = await checkChromeLocalAIStatus({ requireVietnameseTranslators: true });
  const hasPack =
    status.overallStatus === 'READY' ||
    (input.sourceLocale === 'vi'
      ? status.components.translatorViToEn === 'available'
      : status.components.translatorEnToVi === 'available');
  if (!hasPack) return null;

  const segments = input.bodyHtml ? extractHtmlSegments(input.bodyHtml) : [];
  const translated = await translateObject(
    {
      title: input.title?.trim() ?? '',
      excerpt: input.excerpt?.trim() ?? '',
      seoTitle: input.seoTitle?.trim() ?? '',
      seoDescription: input.seoDescription?.trim() ?? '',
      blocks: segments.map((s) => s.text),
    },
    input.sourceLocale,
    input.targetLocale
  );

  const translatedBlocks = Array.isArray(translated.blocks) ? translated.blocks : [];
  const bodyHtml =
    segments.length > 0 ? reassembleHtmlSegments(segments, translatedBlocks) : '';

  return {
    title: (translated.title ?? '').trim().slice(0, 300),
    excerpt: (translated.excerpt ?? '').trim().slice(0, 600),
    seoTitle: (translated.seoTitle ?? '').trim().slice(0, 160),
    seoDescription: (translated.seoDescription ?? '').trim().slice(0, 360),
    bodyHtml,
  };
}

/**
 * 1-click Bilingual CMS Translator (Posts, Static Pages, Categories) using Chrome Local AI
 * Translator first with automatic `/api/ai/assist` cloud fallback.
 */
export async function translateCmsContentHybrid(
  input: CmsTranslateInput
): Promise<CmsTranslateResult> {
  let chromeErrorCode: ChromeAIErrorCode | undefined;
  if (getPreferChromeLocalAI()) {
    try {
      const localData = await tryChromeLocalCmsTranslate(input);
      if (localData) {
        return {
          ok: true,
          source: 'chrome-local',
          providerLabel: 'Chrome Local AI · Translator',
          data: localData,
        };
      }
    } catch (err) {
      chromeErrorCode = resolveChromeAiError(err).code;
      // Fall back transparently to configured server AI provider
    }
  }

  try {
    const res = await apiFetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'translate_content',
        sourceLocale: input.sourceLocale,
        targetLocale: input.targetLocale,
        title: input.title?.trim() || '',
        excerpt: input.excerpt?.trim() || '',
        seoTitle: input.seoTitle?.trim() || '',
        seoDescription: input.seoDescription?.trim() || '',
        bodyHtml: (input.bodyHtml || '').slice(0, 16_000),
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.data) {
      return {
        ok: false,
        error: typeof payload?.error === 'string' ? payload.error : undefined,
        chromeErrorCode,
      };
    }
    return {
      ok: true,
      source: 'server',
      providerLabel: typeof payload.providerKey === 'string' ? payload.providerKey : 'Server AI',
      data: payload.data as CmsTranslateData,
    };
  } catch {
    return { ok: false, chromeErrorCode };
  }
}

/**
 * Generates new structured rich-text content (articles, outlines, architecture/interior project
 * descriptions, product descriptions, or customer replies) via server-side `/api/ai/assist`.
 */
export async function generateRichTextWithAI(
  input: EditorGenerateInput
): Promise<EditorGenerateResult> {
  try {
    const res = await apiFetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        task: 'editor_generate',
        mode: input.mode,
        prompt: input.prompt.trim().slice(0, 2000),
        contextTitle: input.contextTitle?.trim().slice(0, 300) || '',
        tone: input.tone ?? 'professional',
        language: input.language ?? 'vi',
      }),
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok || !payload?.data?.html) {
      return {
        ok: false,
        error: typeof payload?.error === 'string' ? payload.error : undefined,
      };
    }
    return {
      ok: true,
      providerLabel: typeof payload.providerKey === 'string' ? payload.providerKey : 'Server AI',
      model: typeof payload.model === 'string' ? payload.model : '',
      html: sanitizeRichHtml(String(payload.data.html)),
      suggestedTitle:
        typeof payload.data.suggestedTitle === 'string' ? payload.data.suggestedTitle : '',
      suggestedExcerpt:
        typeof payload.data.suggestedExcerpt === 'string' ? payload.data.suggestedExcerpt : '',
    };
  } catch {
    return { ok: false };
  }
}
