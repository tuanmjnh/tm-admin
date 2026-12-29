import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import { buildSlugIndex, getPostModel, mapToRecord, type PostDoc } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { validateAndPrepareProductModel3D } from '@/server/products/productModel3dHelper';
import {
  collectContentMediaRefs,
  removeOwnerMediaUsages,
  syncOwnerMediaUsages,
} from '@/server/media/usageService';
import { updatePostSchema } from '@/server/validation/schemas';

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

function serializePostItem(doc: PostDoc & { _id: { toString: () => string } }) {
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

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid article identifier' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Post = getPostModel(conn);
    const doc = await Post.findOne({ _id: id, isDeleted: { $ne: true } }).lean();
    if (!doc) {
      return NextResponse.json({ error: 'Article not found' }, { status: 404, headers: baseHeaders });
    }
    return NextResponse.json(
      {
        connected: true,
        item: serializePostItem(doc as unknown as PostDoc & { _id: { toString: () => string } }),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'posts.get_failed', requestId, {
      postId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load article' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid article identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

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

  const parsed = updatePostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid update payload' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Post = getPostModel(conn);
    const updateDoc: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) updateDoc.title = parsed.data.title;
    if (parsed.data.slug !== undefined) {
      updateDoc.slug = parsed.data.slug;
      updateDoc.slugIndex = buildSlugIndex(parsed.data.slug);
    }
    if (parsed.data.body !== undefined) {
      updateDoc.body = sanitizeLocalizedHtmlMap(parsed.data.body);
    }
    if (parsed.data.excerpt !== undefined) updateDoc.excerpt = parsed.data.excerpt;
    if (parsed.data.category !== undefined) updateDoc.category = parsed.data.category;
    if (parsed.data.format !== undefined) updateDoc.format = parsed.data.format;
    if (parsed.data.status !== undefined) updateDoc.status = parsed.data.status;
    if (parsed.data.editorPreference !== undefined) {
      updateDoc.editorPreference = parsed.data.editorPreference;
    }
    if (parsed.data.thumbnail !== undefined) updateDoc.thumbnail = parsed.data.thumbnail;
    if (parsed.data.gallery !== undefined) updateDoc.gallery = parsed.data.gallery;
    if (parsed.data.media !== undefined) updateDoc.media = parsed.data.media;
    if (parsed.data.model3d !== undefined) {
      if (parsed.data.model3d === null) {
        updateDoc.model3d = null;
      } else {
        const checked = await validateAndPrepareProductModel3D(conn, parsed.data.model3d);
        if (!checked.ok) {
          return NextResponse.json(
            { error: checked.error },
            { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
          );
        }
        updateDoc.model3d = checked.model3d;
      }
    }
    if (parsed.data.quote !== undefined) updateDoc.quote = parsed.data.quote;
    if (parsed.data.linkUrl !== undefined) updateDoc.linkUrl = parsed.data.linkUrl;
    if (parsed.data.tags !== undefined) updateDoc.tags = parsed.data.tags;
    if (parsed.data.seoTitle !== undefined) updateDoc.seoTitle = parsed.data.seoTitle;
    if (parsed.data.seoDescription !== undefined) {
      updateDoc.seoDescription = parsed.data.seoDescription;
    }
    if (parsed.data.seoKeywords !== undefined) updateDoc.seoKeywords = parsed.data.seoKeywords;

    const updated = await Post.findByIdAndUpdate(
      id,
      { $set: updateDoc },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Article not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }

    const doc = updated as unknown as PostDoc & { _id: { toString: () => string } };
    if (
      parsed.data.thumbnail !== undefined ||
      parsed.data.gallery !== undefined ||
      parsed.data.body !== undefined ||
      parsed.data.model3d !== undefined
    ) {
      const titleMap = mapToRecord(doc.title);
      await syncOwnerMediaUsages(conn, {
        ownerCollection: 'posts',
        ownerId: doc._id.toString(),
        ownerLabel: titleMap.vi || titleMap.en || doc._id.toString(),
        refs: collectContentMediaRefs({
          thumbnail: doc.thumbnail ?? '',
          gallery: Array.isArray(doc.gallery) ? doc.gallery : [],
          body: doc.body,
          model3d: doc.model3d ?? null,
        }),
      }).catch(() => {});
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Cập nhật bài viết',
      summary: `${doc.category} (${id})`,
      targetCode: id,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: {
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
        },
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err: unknown) {
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate URL slug for this language' },
        { status: 409, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    logServerEvent('error', 'posts.update_failed', requestId, {
      postId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update article' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid article identifier' },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const Post = getPostModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Post.findByIdAndDelete(id).lean()
      : await Post.findOneAndUpdate(
          { _id: id, isDeleted: { $ne: true } },
          {
            $set: {
              isDeleted: true,
              deletedAt: new Date(),
              deletedBy: auth.user.displayName || auth.user.email || '',
            },
          },
          { new: true }
        ).lean();
    if (!deleted) {
      return NextResponse.json(
        { error: 'Article not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (permanent) {
      await removeOwnerMediaUsages(conn, 'posts', id).catch(() => {});
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: permanent ? 'Xóa vĩnh viễn bài viết' : 'Chuyển bài viết vào thùng rác',
      summary: `${id}`,
      targetCode: id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deletedId: id, softDeleted: !permanent },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'posts.delete_failed', requestId, {
      postId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete article' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}
