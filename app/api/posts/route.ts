import { NextRequest, NextResponse } from 'next/server';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex, getPostModel, mapToRecord, type PostDoc } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createPostSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeLocalizedHtmlMap(input: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = sanitizeRichHtml(v);
  }
  return clean;
}

function formatDate(d: Date | string | undefined): string {
  const parsed = d ? new Date(d) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function normalizeStatus(status: unknown): PostDoc['status'] {
  if (status === 'published' || status === 'draft' || status === 'scheduled') {
    return status;
  }
  return 'draft';
}

function serializePost(doc: PostDoc & { _id: { toString: () => string } }) {
  return {
    id: doc._id.toString(),
    title: mapToRecord(doc.title),
    slug: mapToRecord(doc.slug),
    excerpt: mapToRecord(doc.excerpt),
    body: mapToRecord(doc.body),
    category: doc.category || 'Tin tức',
    format: doc.format ?? 'standard',
    status: normalizeStatus(doc.status),
    editorPreference: doc.editorPreference === 'tinymce' ? 'tinymce' : 'tiptap',
    thumbnail: doc.thumbnail ?? '',
    gallery: Array.isArray(doc.gallery) ? doc.gallery : [],
    media: Array.isArray(doc.media) ? doc.media : [],
    quote: doc.quote
      ? { text: mapToRecord(doc.quote.text), author: doc.quote.author ?? '' }
      : null,
    linkUrl: doc.linkUrl ?? '',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    views: typeof doc.views === 'number' && Number.isFinite(doc.views) ? doc.views : 0,
    author: doc.author ?? 'Minh Tuấn',
    updatedAt: formatDate(doc.updatedAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Post = getPostModel(conn);
    const docs = await Post.find().sort({ updatedAt: -1 }).limit(200).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializePost(d as unknown as PostDoc & { _id: { toString: () => string } })
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'posts.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load articles' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const parsed = createPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid article payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Post = getPostModel(conn);
    const created = await Post.create({
      title: parsed.data.title,
      slug: parsed.data.slug,
      slugIndex: buildSlugIndex(parsed.data.slug),
      excerpt: parsed.data.excerpt ?? {},
      body: sanitizeLocalizedHtmlMap(parsed.data.body),
      category: parsed.data.category,
      format: parsed.data.format ?? 'standard',
      status: parsed.data.status,
      editorPreference: parsed.data.editorPreference,
      thumbnail: parsed.data.thumbnail ?? '',
      gallery: parsed.data.gallery ?? [],
      media: parsed.data.media ?? [],
      quote: parsed.data.quote ?? null,
      linkUrl: parsed.data.linkUrl ?? '',
      tags: parsed.data.tags ?? [],
      author: parsed.data.author,
      views: 0,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializePost(
          created.toObject() as unknown as PostDoc & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate URL slug for this language' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'posts.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create article' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}
