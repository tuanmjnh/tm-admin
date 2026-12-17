import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { generateChatWithConfiguredAI } from '@/server/ai/client';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const productSeoInputSchema = z.object({
  task: z.literal('product_seo_bilingual'),
  sku: z.string().trim().max(64).optional().default(''),
  nameVi: z.string().trim().max(240).optional().default(''),
  nameEn: z.string().trim().max(240).optional().default(''),
  categoryName: z.string().trim().max(120).optional().default(''),
  price: z.number().min(0).max(9_999_999_999).optional().default(0),
  tags: z.array(z.string().trim().max(60)).max(20).optional().default([]),
  currentDescription: z.string().max(4000).optional().default(''),
  preferredProvider: z.string().trim().max(60).optional(),
});

const translateContentInputSchema = z.object({
  task: z.literal('translate_content'),
  sourceLocale: z.enum(['vi', 'en']),
  targetLocale: z.enum(['vi', 'en']),
  title: z.string().trim().max(300).optional().default(''),
  excerpt: z.string().trim().max(600).optional().default(''),
  seoTitle: z.string().trim().max(160).optional().default(''),
  seoDescription: z.string().trim().max(360).optional().default(''),
  bodyHtml: z.string().max(16_000).optional().default(''),
  preferredProvider: z.string().trim().max(60).optional(),
});

const editorTransformInputSchema = z.object({
  task: z.literal('editor_transform'),
  action: z.enum(['summarize', 'rewrite', 'proofread', 'translate_vi', 'translate_en']),
  contentHtml: z.string().trim().min(1).max(16_000),
  language: z.enum(['vi', 'en']).optional().default('vi'),
  preferredProvider: z.string().trim().max(60).optional(),
});

const editorGenerateInputSchema = z.object({
  task: z.literal('editor_generate'),
  mode: z
    .enum(['article', 'outline', 'project_desc', 'product_desc', 'email_reply'])
    .optional()
    .default('article'),
  prompt: z.string().trim().min(2).max(2000),
  contextTitle: z.string().trim().max(300).optional().default(''),
  tone: z
    .enum(['professional', 'luxury', 'friendly', 'concise', 'seo'])
    .optional()
    .default('professional'),
  language: z.enum(['vi', 'en']).optional().default('vi'),
  preferredProvider: z.string().trim().max(60).optional(),
});

const assistRequestSchema = z.discriminatedUnion('task', [
  productSeoInputSchema,
  translateContentInputSchema,
  editorTransformInputSchema,
  editorGenerateInputSchema,
]);

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function asCleanString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function wrapPlainTextAsHtml(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  if (/<(p|h[1-6]|ul|ol|li|blockquote|div)\b/i.test(cleaned)) {
    return sanitizeRichHtml(cleaned);
  }
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const escaped = block
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br />');
      return `<p>${escaped}</p>`;
    });
  return sanitizeRichHtml(paragraphs.join(''));
}

/**
 * POST /api/ai/assist
 * Authenticated server-side AI content & bilingual SEO assistant backed by the workspace's
 * configured AI providers (Gemini / OpenAI / OpenRouter in MongoDB `provider_configs`).
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const rl = checkRateLimit(req, 'admin:ai_assist', 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many AI requests. Please wait a moment.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = assistRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: baseHeaders }
    );
  }

  const payload = parsed.data;

  try {
    if (payload.task === 'product_seo_bilingual') {
      if (!payload.nameVi && !payload.nameEn) {
        return NextResponse.json(
          { error: 'Please enter a product name before generating AI content.' },
          { status: 400, headers: baseHeaders }
        );
      }

      const systemPrompt = [
        'You are a senior e-commerce copywriter and SEO specialist.',
        'Generate accurate, concise, conversion-friendly Vietnamese (vi) and English (en) product copy and SEO metadata.',
        'Respond with STRICT JSON ONLY (no markdown prose outside JSON) matching this exact shape:',
        '{"name":{"vi":"...","en":"..."},"descriptionHtml":{"vi":"<p>...</p><ul><li>...</li></ul>","en":"<p>...</p><ul><li>...</li></ul>"},"seo":{"metaTitle":{"vi":"<=60 chars","en":"<=60 chars"},"metaDescription":{"vi":"130-160 chars","en":"130-160 chars"},"keywords":["kw1","kw2","kw3","kw4","kw5"]}}',
        'Use only simple semantic HTML tags (<p>, <ul>, <li>, <strong>) inside descriptionHtml. Never include scripts, styles, or invented certifications.',
      ].join(' ');

      const userPrompt = JSON.stringify({
        sku: payload.sku,
        nameVi: payload.nameVi,
        nameEn: payload.nameEn,
        category: payload.categoryName,
        priceVnd: payload.price,
        tags: payload.tags,
        existingDescriptionExcerpt: payload.currentDescription.slice(0, 1200),
      });

      const { providerKey, result } = await generateChatWithConfiguredAI(
        {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.4,
          maxTokens: 1200,
        },
        payload.preferredProvider
      );

      const obj = extractJsonObject(result.content || '');
      if (!obj) {
        return NextResponse.json(
          { error: 'AI provider returned an unexpected response format. Please retry.' },
          { status: 502, headers: baseHeaders }
        );
      }

      const rawName = (obj.name && typeof obj.name === 'object' ? obj.name : {}) as Record<
        string,
        unknown
      >;
      const rawDesc = (
        obj.descriptionHtml && typeof obj.descriptionHtml === 'object' ? obj.descriptionHtml : {}
      ) as Record<string, unknown>;
      const rawSeo = (obj.seo && typeof obj.seo === 'object' ? obj.seo : {}) as Record<
        string,
        unknown
      >;
      const rawMetaTitle = (
        rawSeo.metaTitle && typeof rawSeo.metaTitle === 'object' ? rawSeo.metaTitle : {}
      ) as Record<string, unknown>;
      const rawMetaDesc = (
        rawSeo.metaDescription && typeof rawSeo.metaDescription === 'object'
          ? rawSeo.metaDescription
          : {}
      ) as Record<string, unknown>;
      const keywords = Array.isArray(rawSeo.keywords)
        ? rawSeo.keywords
            .map((k) => asCleanString(k, 60))
            .filter(Boolean)
            .slice(0, 12)
        : [];

      return NextResponse.json(
        {
          ok: true,
          task: 'product_seo_bilingual',
          providerKey,
          model: result.model ?? '',
          data: {
            name: {
              vi: asCleanString(rawName.vi, 240) || payload.nameVi,
              en: asCleanString(rawName.en, 240) || payload.nameEn,
            },
            description: {
              vi: sanitizeRichHtml(asCleanString(rawDesc.vi, 8000)),
              en: sanitizeRichHtml(asCleanString(rawDesc.en, 8000)),
            },
            seo: {
              metaTitle: {
                vi: asCleanString(rawMetaTitle.vi, 120),
                en: asCleanString(rawMetaTitle.en, 120),
              },
              metaDescription: {
                vi: asCleanString(rawMetaDesc.vi, 320),
                en: asCleanString(rawMetaDesc.en, 320),
              },
              keywords,
            },
          },
        },
        { headers: baseHeaders }
      );
    }

    if (payload.task === 'editor_transform') {
      const langLabel = payload.language === 'en' ? 'English' : 'Vietnamese';
      const actionInstructions: Record<typeof payload.action, string> = {
        summarize: `Summarize the provided HTML content concisely in ${langLabel} using a short opening <p> paragraph and bullet points (<ul><li>...</li></ul>) for key takeaways.`,
        rewrite: `Rewrite and polish the provided HTML content in ${langLabel} so it reads clearly, professionally, and naturally while preserving facts and semantic structure.`,
        proofread: `Proofread and fix grammar, spelling, punctuation, and awkward phrasing in ${langLabel} while keeping the original meaning and HTML structure intact.`,
        translate_en:
          'Translate the provided HTML content naturally and accurately into fluent English while preserving clean semantic HTML structure.',
        translate_vi:
          'Translate the provided HTML content naturally and accurately into fluent Vietnamese while preserving clean semantic HTML structure.',
      };

      const systemPrompt = [
        'You are a senior CMS editor and bilingual translator.',
        actionInstructions[payload.action],
        'Use only clean semantic HTML tags (<p>, <h2>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <blockquote>). Never include scripts, styles, or markdown fences inside the HTML.',
        'Respond with STRICT JSON ONLY: {"html":"..."}',
      ].join(' ');

      const { providerKey, result } = await generateChatWithConfiguredAI(
        {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: payload.contentHtml },
          ],
          temperature: payload.action === 'proofread' ? 0.1 : 0.3,
          maxTokens: 1800,
        },
        payload.preferredProvider
      );

      const obj = extractJsonObject(result.content || '');
      const rawHtml = obj ? asCleanString(obj.html, 20_000) : asCleanString(result.content, 20_000);
      const html = wrapPlainTextAsHtml(rawHtml);
      if (!html) {
        return NextResponse.json(
          { error: 'AI provider returned empty content. Please retry.' },
          { status: 502, headers: baseHeaders }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          task: 'editor_transform',
          providerKey,
          model: result.model ?? '',
          data: { html },
        },
        { headers: baseHeaders }
      );
    }

    if (payload.task === 'editor_generate') {
      const langLabel = payload.language === 'en' ? 'English' : 'Vietnamese';
      const toneMap: Record<typeof payload.tone, string> = {
        professional: 'clear, authoritative, and business-professional',
        luxury: 'refined, architectural, premium, and design-focused',
        friendly: 'warm, approachable, and consultative',
        concise: 'direct, structured, and easy to scan',
        seo: 'search-engine-optimized with natural headings and semantic keywords',
      };
      const modeInstructions: Record<typeof payload.mode, string> = {
        article: `Write a complete, well-structured article in ${langLabel} with an engaging opening paragraph, clear <h2>/<h3> sections, concise bullet points where helpful, and a closing takeaway.`,
        outline: `Create a detailed editorial outline in ${langLabel} using <h2> main sections, <h3> sub-sections, and <ul><li> key talking points for each section.`,
        project_desc: `Write a compelling architecture / interior design project showcase description in ${langLabel} covering concept overview, spatial & material highlights, functional layout, and key project specifications.`,
        product_desc: `Write a persuasive, accurate product description in ${langLabel} highlighting core value, materials/specifications, ideal usage scenarios, and practical care or warranty notes.`,
        email_reply: `Draft a courteous, clear business email or customer response in ${langLabel} with greeting, direct answer/action steps, and professional sign-off.`,
      };

      const systemPrompt = [
        'You are a senior CMS content strategist and copywriter.',
        modeInstructions[payload.mode],
        `Tone of voice: ${toneMap[payload.tone]}.`,
        'Use only clean semantic HTML tags (<p>, <h2>, <h3>, <ul>, <ol>, <li>, <strong>, <em>, <blockquote>). Never include scripts, inline styles, or fabricated certifications/prices.',
        'Respond with STRICT JSON ONLY: {"title":"optional suggested headline","excerpt":"1-2 sentence summary","html":"<h2>...</h2><p>...</p>"}',
      ].join(' ');

      const userPrompt = payload.contextTitle
        ? `Context title: ${payload.contextTitle}\n\nRequest / keywords:\n${payload.prompt}`
        : payload.prompt;

      const { providerKey, result } = await generateChatWithConfiguredAI(
        {
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.55,
          maxTokens: 2000,
        },
        payload.preferredProvider
      );

      const obj = extractJsonObject(result.content || '');
      const rawHtml = obj ? asCleanString(obj.html, 20_000) : asCleanString(result.content, 20_000);
      const html = wrapPlainTextAsHtml(rawHtml);
      if (!html) {
        return NextResponse.json(
          { error: 'AI provider returned empty content. Please retry.' },
          { status: 502, headers: baseHeaders }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          task: 'editor_generate',
          providerKey,
          model: result.model ?? '',
          data: {
            html,
            suggestedTitle: obj ? asCleanString(obj.title, 300) : '',
            suggestedExcerpt: obj ? asCleanString(obj.excerpt, 600) : '',
          },
        },
        { headers: baseHeaders }
      );
    }

    // task === 'translate_content'
    if (payload.sourceLocale === payload.targetLocale) {
      return NextResponse.json(
        { error: 'Source and target languages must differ.' },
        { status: 400, headers: baseHeaders }
      );
    }
    if (
      !payload.title &&
      !payload.excerpt &&
      !payload.seoTitle &&
      !payload.seoDescription &&
      !payload.bodyHtml
    ) {
      return NextResponse.json(
        { error: 'Provide content to translate.' },
        { status: 400, headers: baseHeaders }
      );
    }

    const langNames: Record<'vi' | 'en', string> = { vi: 'Vietnamese', en: 'English' };
    const systemPrompt = [
      `Translate the provided CMS fields naturally from ${langNames[payload.sourceLocale]} to ${langNames[payload.targetLocale]}.`,
      'Leave empty string for any input field that is empty.',
      'Preserve clean HTML structure (<p>, <h2>, <h3>, <ul>, <li>, <strong>, <em>, <blockquote>) inside bodyHtml without adding scripts or inline styles.',
      'Respond with STRICT JSON ONLY: {"title":"...","excerpt":"...","seoTitle":"...","seoDescription":"...","bodyHtml":"..."}',
    ].join(' ');

    const { providerKey, result } = await generateChatWithConfiguredAI(
      {
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: JSON.stringify({
              title: payload.title,
              excerpt: payload.excerpt,
              seoTitle: payload.seoTitle,
              seoDescription: payload.seoDescription,
              bodyHtml: payload.bodyHtml,
            }),
          },
        ],
        temperature: 0.2,
        maxTokens: 1800,
      },
      payload.preferredProvider
    );

    const obj = extractJsonObject(result.content || '');
    if (!obj) {
      return NextResponse.json(
        { error: 'AI provider returned an unexpected translation format.' },
        { status: 502, headers: baseHeaders }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        task: 'translate_content',
        providerKey,
        model: result.model ?? '',
        data: {
          title: payload.title ? asCleanString(obj.title, 300) : '',
          excerpt: payload.excerpt ? asCleanString(obj.excerpt, 600) : '',
          seoTitle: payload.seoTitle ? asCleanString(obj.seoTitle, 160) : '',
          seoDescription: payload.seoDescription ? asCleanString(obj.seoDescription, 360) : '',
          bodyHtml: payload.bodyHtml ? sanitizeRichHtml(asCleanString(obj.bodyHtml, 20_000)) : '',
        },
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'AI assistant request failed';
    logServerEvent('error', 'ai.assist_failed', requestId, {
      task: payload.task,
      error: message,
    });
    return NextResponse.json(
      { error: message },
      { status: message.includes('No enabled AI provider') ? 503 : 502, headers: baseHeaders }
    );
  }
}
