import { NextRequest, NextResponse } from 'next/server';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  buildSlugIndex,
  getStaticPageModel,
  serializeStaticPage,
  type StaticPageDoc,
} from '@/server/models/StaticPage';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { validateAndPrepareProductModel3D } from '@/server/products/productModel3dHelper';
import { collectContentMediaRefs, syncOwnerMediaUsages } from '@/server/media/usageService';
import { createStaticPageSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeLocalizedHtmlMap(input: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = sanitizeRichHtml(v);
  }
  return clean;
}

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const auth = await requireWorkspacePermission(req, 'content', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [] },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const StaticPage = getStaticPageModel(conn);
    const docs = await StaticPage.find({ isDeleted: { $ne: true } }).sort({ updatedAt: -1 }).lean();
    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeStaticPage(
            d as unknown as StaticPageDoc & { _id: { toString: () => string } }
          )
        ),
      },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'pages.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load pages' },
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

  const parsed = createStaticPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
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

    const StaticPage = getStaticPageModel(conn);
    const created = await StaticPage.create({
      ...parsed.data,
      model3d: preparedModel3d,
      body: sanitizeLocalizedHtmlMap(parsed.data.body),
      slugIndex: buildSlugIndex(parsed.data.slug),
    });
    await syncOwnerMediaUsages(conn, {
      ownerCollection: 'static_pages',
      ownerId: created._id.toString(),
      ownerLabel: parsed.data.title?.vi || parsed.data.title?.en || created._id.toString(),
      refs: collectContentMediaRefs({
        body: created.body,
        model3d: preparedModel3d,
      }),
    }).catch(() => {});
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Tạo trang tĩnh',
      summary: `${parsed.data.title?.vi || parsed.data.title?.en || created._id.toString()}`,
      targetCode: created._id.toString(),
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeStaticPage(
          created as unknown as StaticPageDoc & { _id: { toString: () => string } }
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
    logServerEvent('error', 'pages.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create page' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}
