import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { checkRateLimit } from '@/server/security/rateLimit';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { generateChatWithConfiguredAI } from '@/server/ai/client';
import { getConfiguredMediaAiCapabilities } from '@/server/ai/mediaCapabilities';
import { ALLOWED_MEDIA_FOLDERS } from '@/server/media/storage';
import type { MediaFolder } from '@/server/models/MediaAsset';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const mediaMetadataAssistSchema = z.object({
  assetId: z.string().trim().max(80).optional(),
  name: z.string().trim().min(1).max(200),
  url: z.string().trim().max(2048).optional().default(''),
  resourceType: z.string().trim().max(40).optional().default('image'),
  mimeType: z.string().trim().max(80).optional().default(''),
  folder: z.string().trim().max(40).optional().default('general'),
  currentAlt: z.record(z.string(), z.string()).optional().default({}),
  currentTags: z.array(z.string().trim().max(40)).max(25).optional().default([]),
  sourceNote: z.string().trim().max(300).optional().default(''),
});

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * GET /api/media/ai/metadata
 * Returns explicit verified AI capabilities for Media Center (never exposes secrets).
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  try {
    const report = await getConfiguredMediaAiCapabilities();
    return NextResponse.json(
      {
        connected: true,
        capabilities: report.capabilities,
        activeProviders: report.activeProviders,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.ai_capabilities_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to resolve AI media capabilities' },
      { status: 500, headers: baseHeaders }
    );
  }
}

/**
 * POST /api/media/ai/metadata
 * Generates review-first localized metadata suggestions (alt vi/en, title, caption, tags, folder, SEO).
 * Never mutates the original MediaAsset or auto-publishes; human review & explicit Save are required.
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(req, 'media:ai:metadata', 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many AI requests. Please wait a moment.' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = mediaMetadataAssistSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid media metadata assistant request' },
      { status: 400, headers: baseHeaders }
    );
  }

  const report = await getConfiguredMediaAiCapabilities();
  if (!report.capabilities.text_generation) {
    return NextResponse.json(
      { error: 'Chưa có nhà cung cấp AI nào được bật. Hãy cấu hình tại Cài đặt → Nhà cung cấp AI.' },
      { status: 400, headers: baseHeaders }
    );
  }

  const data = parsed.data;
  const systemPrompt = [
    'You are an e-commerce & CMS media librarian assistant.',
    'Generate clean, accurate, SEO-friendly bilingual metadata (Vietnamese and English) for a media asset.',
    'Respond ONLY with a valid JSON object matching this exact structure (no markdown fences):',
    '{',
    '  "title": "short clean human-readable asset title",',
    '  "alt": { "vi": "Vietnamese alt text (max 140 chars)", "en": "English alt text (max 140 chars)" },',
    '  "caption": { "vi": "Vietnamese short note/caption", "en": "English short note/caption" },',
    '  "tags": ["tag1", "tag2", "tag3"],',
    '  "folder": "products|posts|branding|banners|documents|general",',
    '  "seoDescription": { "vi": "Vietnamese SEO summary", "en": "English SEO summary" }',
    '}',
  ].join('\n');

  const userPrompt = [
    `Asset filename: ${data.name}`,
    `Resource type: ${data.resourceType}`,
    data.mimeType ? `MIME type: ${data.mimeType}` : '',
    `Current folder: ${data.folder}`,
    data.currentTags.length > 0 ? `Existing tags: ${data.currentTags.join(', ')}` : '',
    data.sourceNote ? `Context note: ${data.sourceNote}` : '',
    Object.keys(data.currentAlt).length > 0 ? `Existing alt: ${JSON.stringify(data.currentAlt)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const { providerKey, result } = await generateChatWithConfiguredAI({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.35,
      maxTokens: 600,
    });

    const json = extractJsonObject(result.content || '');
    if (!json) {
      return NextResponse.json(
        { error: 'AI không trả về định dạng JSON hợp lệ. Vui lòng thử lại.' },
        { status: 502, headers: baseHeaders }
      );
    }

    const rawAlt = (json.alt && typeof json.alt === 'object' ? json.alt : {}) as Record<string, unknown>;
    const rawCaption = (
      json.caption && typeof json.caption === 'object' ? json.caption : {}
    ) as Record<string, unknown>;
    const rawSeo = (
      json.seoDescription && typeof json.seoDescription === 'object' ? json.seoDescription : {}
    ) as Record<string, unknown>;

    const rawFolder = typeof json.folder === 'string' ? json.folder.trim().toLowerCase() : data.folder;
    const suggestedFolder: MediaFolder = (ALLOWED_MEDIA_FOLDERS as readonly string[]).includes(rawFolder)
      ? (rawFolder as MediaFolder)
      : 'general';

    const suggestion = {
      title:
        typeof json.title === 'string' && json.title.trim()
          ? json.title.trim().slice(0, 180)
          : data.name,
      alt: {
        vi: typeof rawAlt.vi === 'string' ? rawAlt.vi.trim().slice(0, 240) : '',
        en: typeof rawAlt.en === 'string' ? rawAlt.en.trim().slice(0, 240) : '',
      },
      caption: {
        vi: typeof rawCaption.vi === 'string' ? rawCaption.vi.trim().slice(0, 280) : '',
        en: typeof rawCaption.en === 'string' ? rawCaption.en.trim().slice(0, 280) : '',
      },
      tags: Array.isArray(json.tags)
        ? json.tags
            .map((t) => (typeof t === 'string' ? t.trim().toLowerCase().slice(0, 32) : ''))
            .filter(Boolean)
            .slice(0, 12)
        : [],
      folder: suggestedFolder,
      seoDescription: {
        vi: typeof rawSeo.vi === 'string' ? rawSeo.vi.trim().slice(0, 300) : '',
        en: typeof rawSeo.en === 'string' ? rawSeo.en.trim().slice(0, 300) : '',
      },
      providerKey,
      model: result.model || '',
    };

    const conn = await getMongoConnection();
    if (conn) {
      await recordAuditLog(conn, {
        user: auth.user,
        module: 'content',
        action: 'AI gợi ý metadata media',
        summary: `${data.name} (${providerKey})`,
        targetCode: data.assetId || data.name,
        severity: 'info',
        requestId,
      });
    }

    return NextResponse.json(
      {
        connected: true,
        suggestion,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'media.ai_metadata_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Không thể tạo gợi ý metadata bằng AI lúc này',
      },
      { status: 502, headers: baseHeaders }
    );
  }
}
