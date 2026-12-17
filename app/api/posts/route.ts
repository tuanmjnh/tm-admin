import { NextRequest, NextResponse } from 'next/server';
import { extractMediaGallery, extractMediaUrl } from '@/lib/mediaUrlExtract';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex, getPostModel, mapToRecord, type PostDoc } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  applySearchFilter,
  buildPaginationMeta,
  parseListQuery,
  pickAllowedParam,
  pickTrimmedParam,
} from '@/server/api/listQuery';
import { validateAndPrepareProductModel3D } from '@/server/products/productModel3dHelper';
import { collectContentMediaRefs, syncOwnerMediaUsages } from '@/server/media/usageService';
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
  const raw = doc as unknown as Record<string, unknown>;
  const gallery = extractMediaGallery(raw.gallery ?? raw.images);
  const thumbnail =
    extractMediaUrl(raw.thumbnail) ||
    extractMediaUrl(raw.cover) ||
    extractMediaUrl(raw.image) ||
    gallery[0] ||
    '';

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
    thumbnail,
    gallery,
    media: Array.isArray(doc.media) ? doc.media : [],
    model3d: doc.model3d ?? null,
    quote: doc.quote
      ? { text: mapToRecord(doc.quote.text), author: doc.quote.author ?? '' }
      : null,
    linkUrl: doc.linkUrl ?? '',
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    seoTitle: mapToRecord(doc.seoTitle),
    seoDescription: mapToRecord(doc.seoDescription),
    seoKeywords: Array.isArray(doc.seoKeywords) ? doc.seoKeywords : [],
    views: typeof doc.views === 'number' && Number.isFinite(doc.views) ? doc.views : 0,
    author: doc.author ?? 'Minh Tuấn',
    updatedAt: formatDate(doc.updatedAt),
  };
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const query = parseListQuery(req.nextUrl.searchParams, {
    defaultLimit: 200,
    maxLimit: 500,
    defaultSort: { updatedAt: -1 },
    sortMap: {
      updatedAt: 'updatedAt',
      createdAt: 'createdAt',
      views: 'views',
      status: 'status',
      category: 'category',
    },
  });

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      {
        connected: false,
        items: [],
        ...buildPaginationMeta(0, query.page, query.limit),
      },
      { status: 200, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const { searchParams } = req.nextUrl;
    const filter: Record<string, unknown> = { isDeleted: { $ne: true } };
    const status = pickAllowedParam(
      searchParams,
      'status',
      new Set(['published', 'draft', 'scheduled'])
    );
    const format = pickAllowedParam(
      searchParams,
      'format',
      new Set(['standard', 'gallery', 'video', 'audio', 'quote', 'link', 'dynamic', '3d'])
    );
    const category = pickTrimmedParam(searchParams, 'category', 64);
    if (status) filter.status = status;
    if (format) filter.format = format;
    if (category) filter.category = category;
    applySearchFilter(filter, query.q, [
      'category',
      'author',
      'tags',
      'title.vi',
      'title.en',
      'slug.vi',
      'slug.en',
    ]);

    const Post = getPostModel(conn);
    const [docs, total] = await Promise.all([
      Post.find(filter)
        .sort(query.sort)
        .skip(query.skip)
        .limit(query.limit)
        .lean(),
      Post.countDocuments(filter),
    ]);
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializePost(d as unknown as PostDoc & { _id: { toString: () => string } })
        ),
        ...buildPaginationMeta(total, query.page, query.limit),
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
    let preparedModel3d = null;
    if (parsed.data.model3d) {
      const checked = await validateAndPrepareProductModel3D(conn, parsed.data.model3d);
      if (!checked.ok) {
        return NextResponse.json(
          { error: checked.error },
          { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
        );
      }
      preparedModel3d = checked.model3d;
    }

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
      model3d: preparedModel3d,
      quote: parsed.data.quote ?? null,
      linkUrl: parsed.data.linkUrl ?? '',
      tags: parsed.data.tags ?? [],
      seoTitle: parsed.data.seoTitle ?? {},
      seoDescription: parsed.data.seoDescription ?? {},
      seoKeywords: parsed.data.seoKeywords ?? [],
      author: parsed.data.author,
      views: 0,
    });

    await syncOwnerMediaUsages(conn, {
      ownerCollection: 'posts',
      ownerId: created._id.toString(),
      ownerLabel: parsed.data.title?.vi || parsed.data.title?.en || created._id.toString(),
      refs: collectContentMediaRefs({
        thumbnail: parsed.data.thumbnail ?? '',
        gallery: parsed.data.gallery ?? [],
        body: created.body,
        model3d: preparedModel3d,
      }),
    }).catch(() => {});

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Tạo bài viết',
      summary: `${parsed.data.title?.vi || parsed.data.title?.en || created._id.toString()}`,
      targetCode: created._id.toString(),
      severity: 'info',
      requestId,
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
