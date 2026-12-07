import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { requireAdminUser } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { invalidateRbacCache } from '@/server/policies/permissions';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import {
  TRASH_ENTITIES,
  getTrashAdapter,
  listTrashItems,
  purgeTrashItem,
  restoreTrashItem,
  type TrashEntityType,
} from '@/server/trash/trashRegistry';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const trashMutationSchema = z.object({
  entity: z.enum(TRASH_ENTITIES),
  id: z.string().trim().min(1).max(64),
  action: z.enum(['restore', 'purge']),
});

/**
 * GET /api/system/trash
 * Lists soft-deleted (`isDeleted: true`) records across primary collections for R-08 recovery.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json(
      { connected: false, items: [], total: 0, countsByEntity: {} },
      { status: 200, headers }
    );
  }

  const rawEntity = (req.nextUrl.searchParams.get('entity') ?? 'all').trim() as
    | TrashEntityType
    | 'all';
  const entityFilter: TrashEntityType | 'all' =
    rawEntity === 'all' || (TRASH_ENTITIES as readonly string[]).includes(rawEntity)
      ? rawEntity
      : 'all';
  const rawLimit = Number(req.nextUrl.searchParams.get('limit') ?? 200);
  const limit = Number.isFinite(rawLimit) ? Math.min(500, Math.max(1, Math.floor(rawLimit))) : 200;

  try {
    const result = await listTrashItems(conn, entityFilter, limit);
    return NextResponse.json(
      {
        connected: true,
        ...result,
      },
      { headers }
    );
  } catch (err) {
    logServerEvent('error', 'system.trash.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Unable to load trash items' }, { status: 500, headers });
  }
}

/**
 * POST /api/system/trash
 * Restores a soft-deleted record (`admin`/`root`) or permanently purges it (`root` only).
 */
export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const headers = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };

  const auth = await requireAdminUser(req, requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers });
  }

  const parsed = trashMutationSchema.safeParse(body);
  if (!parsed.success || !Types.ObjectId.isValid(parsed.data.id)) {
    return NextResponse.json({ error: 'Invalid trash request payload' }, { status: 400, headers });
  }

  if (parsed.data.action === 'purge' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Forbidden: root permission required for permanent purge' },
      { status: 403, headers }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, error: 'Database unavailable' }, { status: 503, headers });
  }

  const { entity, id, action } = parsed.data;
  const adapter = getTrashAdapter(entity);

  try {
    if (action === 'restore') {
      const restored = await restoreTrashItem(conn, entity, id);
      if (!restored) {
        return NextResponse.json({ error: 'Trash item not found' }, { status: 404, headers });
      }
      if (entity === 'role') {
        invalidateRbacCache();
      }
      await recordAuditLog(conn, {
        user: auth.user,
        module: adapter.auditModule,
        action: 'Khôi phục từ thùng rác',
        summary: `[${entity}] ${restored.title}`,
        targetCode: restored.code || restored.id,
        severity: 'info',
        requestId,
      });
      return NextResponse.json({ connected: true, ok: true, action, item: restored }, { headers });
    }

    const purged = await purgeTrashItem(conn, entity, id);
    if (!purged) {
      return NextResponse.json({ error: 'Trash item not found' }, { status: 404, headers });
    }
    if (entity === 'role') {
      invalidateRbacCache();
    }
    await recordAuditLog(conn, {
      user: auth.user,
      module: adapter.auditModule,
      action: 'Xóa vĩnh viễn khỏi thùng rác',
      summary: `[${entity}] ${purged.title}`,
      targetCode: purged.code || purged.id,
      severity: 'critical',
      requestId,
    });
    return NextResponse.json({ connected: true, ok: true, action, deletedId: id }, { headers });
  } catch (err) {
    logServerEvent('error', 'system.trash.mutation_failed', requestId, {
      entity,
      id,
      action,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json({ error: 'Trash operation failed' }, { status: 500, headers });
  }
}
