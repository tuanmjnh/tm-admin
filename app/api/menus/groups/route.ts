import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMongoConnection } from '@/server/db/mongodb';
import { mapToRecord } from '@/server/models/Post';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const menuGroupSchema = z.object({
  title: z.record(z.string(), z.string()),
  slug: z.record(z.string(), z.string()).optional().default({}),
  position: z.string().trim().min(1).max(64).default('header'),
  sort: z.number().int().min(0).max(9999).optional().default(0),
  active: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'content', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = menuGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid menu group payload' },
      { status: 400, headers: baseHeaders }
    );
  }

  const conn = await getMongoConnection();
  if (!conn || !conn.db) {
    return NextResponse.json(
      { connected: false, error: 'Database not configured' },
      { status: 503, headers: baseHeaders }
    );
  }

  try {
    const now = Date.now();
    const doc = {
      title: parsed.data.title,
      slug: parsed.data.slug,
      position: parsed.data.position,
      sort: parsed.data.sort,
      isActive: parsed.data.active,
      isDeleted: false,
      deletedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    const res = await conn.db.collection('menus').insertOne(doc);
    await recordAuditLog(conn, {
      user: auth.user,
      module: 'menus',
      action: 'Tạo nhóm menu',
      summary: `${parsed.data.title?.vi || parsed.data.title?.en || res.insertedId.toString()} (${parsed.data.position})`,
      targetCode: res.insertedId.toString(),
      severity: 'info',
      requestId,
    });
    return NextResponse.json(
      {
        connected: true,
        item: {
          id: res.insertedId.toString(),
          title: mapToRecord(doc.title as unknown as Map<string, string>),
          slug: mapToRecord(doc.slug as unknown as Map<string, string>),
          position: doc.position,
          sort: doc.sort,
          active: doc.isActive,
        },
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'menu_groups.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create menu group' },
      { status: 500, headers: baseHeaders }
    );
  }
}
