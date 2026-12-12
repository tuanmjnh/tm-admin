import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getAttributeModel,
  serializeAttribute,
  slugifyAttributeTitle,
} from '@/server/models/Attribute';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { invalidateCatalogCache } from '@/server/cache/catalogCache';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateAttributeSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizeValues(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = raw.trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid attribute ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateAttributeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid attribute payload', details: parsed.error.flatten().fieldErrors },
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
    const Attribute = getAttributeModel(conn);
    const existing = await Attribute.findOne({ _id: id, isDeleted: { $ne: true } }).lean();
    if (!existing) {
      return NextResponse.json({ error: 'Attribute not found' }, { status: 404, headers: baseHeaders });
    }

    const data = parsed.data;
    const updateSet: Record<string, unknown> = {};
    if (data.title !== undefined) updateSet.title = data.title.trim();
    if (data.slug !== undefined) {
      const nextSlug = data.slug.trim()
        ? data.slug.trim().toLowerCase()
        : data.title?.trim()
          ? slugifyAttributeTitle(data.title)
          : existing.slug;
      if (!nextSlug) {
        return NextResponse.json(
          { error: 'Attribute slug is required' },
          { status: 400, headers: baseHeaders }
        );
      }
      updateSet.slug = nextSlug;
    }
    if (data.type !== undefined) updateSet.type = data.type;
    if (data.values !== undefined) updateSet.values = normalizeValues(data.values);
    if (data.sort !== undefined) updateSet.sort = data.sort;

    const updated = await Attribute.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Attribute not found' }, { status: 404, headers: baseHeaders });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: 'Cập nhật thuộc tính',
      summary: `${updated.type} · ${updated.title}`,
      targetCode: updated.slug,
      severity: 'info',
      requestId,
    });
    invalidateCatalogCache(`${conn.name}:attributes:`);

    return NextResponse.json(
      {
        connected: true,
        item: serializeAttribute(
          updated as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Attribute title or slug already exists for this type' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'attributes.update_failed', requestId, {
      attributeId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update attribute' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'products', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid attribute ID' }, { status: 400, headers: baseHeaders });
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const Attribute = getAttributeModel(conn);
    const permanent = req.nextUrl.searchParams.get('permanent') === 'true';
    const deleted = permanent
      ? await Attribute.findByIdAndDelete(id).lean()
      : await Attribute.findOneAndUpdate(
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
      return NextResponse.json({ error: 'Attribute not found' }, { status: 404, headers: baseHeaders });
    }

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'products',
      action: permanent ? 'Xóa vĩnh viễn thuộc tính' : 'Chuyển thuộc tính vào thùng rác',
      summary: `${deleted.type} · ${deleted.title}`,
      targetCode: deleted.slug,
      severity: 'warning',
      requestId,
    });
    invalidateCatalogCache(`${conn.name}:attributes:`);

    return NextResponse.json(
      { connected: true, deletedId: id },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'attributes.delete_failed', requestId, {
      attributeId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete attribute' },
      { status: 500, headers: baseHeaders }
    );
  }
}
