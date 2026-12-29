import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { sanitizeRichHtml } from '@/lib/sanitizeHtml';
import { getTenantBranding } from '@/lib/tenantBranding.server';
import { getMongoConnection } from '@/server/db/mongodb';
import { loadCompatCompany } from '@/server/db/legacyCompat';
import {
  buildSlugIndex,
  getStaticPageModel,
  serializeStaticPage,
  type StaticPageDoc,
} from '@/server/models/StaticPage';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { mapToRecord } from '@/server/models/Post';
import { validateAndPrepareProductModel3D } from '@/server/products/productModel3dHelper';
import {
  collectContentMediaRefs,
  removeOwnerMediaUsages,
  syncOwnerMediaUsages,
} from '@/server/media/usageService';
import { updateStaticPageSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function sanitizeLocalizedHtmlMap(input: Record<string, string>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    clean[k] = sanitizeRichHtml(v);
  }
  return clean;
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
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid page identifier' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const StaticPage = getStaticPageModel(conn);
    const [doc, { company }] = await Promise.all([
      StaticPage.findOne({ _id: id, isDeleted: { $ne: true } }).lean(),
      loadCompatCompany(conn),
    ]);
    if (!doc) {
      return NextResponse.json({ error: 'Page not found' }, { status: 404, headers: baseHeaders });
    }
    const branding = getTenantBranding();
    const safeCompany = company
      ? {
          brandName: company.brandName?.trim() || branding.brand.name,
          companyName: company.companyName ?? {},
          taxCode: company.taxCode ?? '',
          email: company.email ?? '',
          phone: company.phone ?? '',
          hotline: company.hotline ?? '',
          address: company.address ?? '',
          website: company.website ?? '',
          addresses: Array.isArray(company.addresses)
            ? company.addresses.map((a) => ({
                isDefault: Boolean(a.isDefault),
                isActive: a.isActive !== false,
                address: a.address ?? {},
                fullAddress: a.fullAddress ?? {},
              }))
            : [],
        }
      : {
          brandName: branding.brand.name,
          companyName: {},
          taxCode: '',
          email: '',
          phone: '',
          hotline: '',
          address: '',
          website: '',
          addresses: [],
        };
    return NextResponse.json(
      {
        connected: true,
        item: serializeStaticPage(doc as unknown as StaticPageDoc & { _id: { toString: () => string } }),
        company: safeCompany,
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'pages.get_failed', requestId, {
      pageId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load page' }, { status: 500, headers: baseHeaders });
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
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid page identifier' },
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

  const parsed = updateStaticPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
      { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }

  try {
    const StaticPage = getStaticPageModel(conn);
    const updatePayload: Record<string, unknown> = { ...parsed.data };
    if (parsed.data.model3d !== undefined) {
      if (parsed.data.model3d === null) {
        updatePayload.model3d = null;
      } else {
        const checked = await validateAndPrepareProductModel3D(conn, parsed.data.model3d);
        if (!checked.ok) {
          return NextResponse.json(
            { error: checked.error },
            { status: 400, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
          );
        }
        updatePayload.model3d = checked.model3d;
      }
    }
    if (parsed.data.slug) {
      updatePayload.slugIndex = buildSlugIndex(parsed.data.slug);
    }
    if (parsed.data.body !== undefined) {
      updatePayload.body = sanitizeLocalizedHtmlMap(parsed.data.body);
    }

    const updated = await StaticPage.findByIdAndUpdate(
      id,
      { $set: updatePayload },
      { new: true, runValidators: true }
    ).lean();
    if (!updated) {
      return NextResponse.json(
        { error: 'Page not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (parsed.data.body !== undefined || parsed.data.model3d !== undefined) {
      const updatedDoc = updated as unknown as StaticPageDoc & { _id: { toString: () => string } };
      const titleMap = mapToRecord(updatedDoc.title);
      await syncOwnerMediaUsages(conn, {
        ownerCollection: 'static_pages',
        ownerId: updatedDoc._id.toString(),
        ownerLabel: titleMap.vi || titleMap.en || updatedDoc._id.toString(),
        refs: collectContentMediaRefs({
          body: updatedDoc.body,
          model3d: updatedDoc.model3d ?? null,
        }),
      }).catch(() => {});
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: 'Cập nhật trang tĩnh',
      summary: `${id}`,
      targetCode: id,
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: serializeStaticPage(
          updated as unknown as StaticPageDoc & { _id: { toString: () => string } }
        ),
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
    logServerEvent('error', 'pages.update_failed', requestId, {
      pageId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update page' },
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
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { error: 'Invalid page identifier' },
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
    const StaticPage = getStaticPageModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await StaticPage.findByIdAndDelete(id).lean()
      : await StaticPage.findOneAndUpdate(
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
        { error: 'Page not found' },
        { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
      );
    }
    if (permanent) {
      await removeOwnerMediaUsages(conn, 'static_pages', id).catch(() => {});
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'content',
      action: permanent ? 'Xóa vĩnh viễn trang tĩnh' : 'Chuyển trang tĩnh vào thùng rác',
      summary: `${id}`,
      targetCode: id,
      severity: 'warning',
      requestId,
    });
    return NextResponse.json(
      { connected: true, deleted: true, softDeleted: !permanent },
      { headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  } catch (err) {
    logServerEvent('error', 'pages.delete_failed', requestId, {
      pageId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete page' },
      { status: 500, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId } }
    );
  }
}
