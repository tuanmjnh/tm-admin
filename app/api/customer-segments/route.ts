import { NextRequest, NextResponse } from 'next/server';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getCustomerSegmentModel,
  serializeCustomerSegment,
} from '@/server/models/CustomerSegment';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { recordAuditLog } from '@/server/audit/recordAudit';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { createCustomerSegmentSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'view', requestId);
  if (!auth.ok) return auth.response;

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  try {
    const CustomerSegment = getCustomerSegmentModel(conn);
    const docs = await CustomerSegment.find({ isDeleted: { $ne: true } })
      .sort({ sort: 1, createdAt: -1 })
      .limit(100)
      .lean();

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeCustomerSegment(
            d as unknown as Record<string, unknown> & { _id: { toString: () => string } }
          )
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'customer_segments.list_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load customer segments' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'create', requestId);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = createCustomerSegmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Invalid customer segment payload', details: parsed.error.flatten().fieldErrors },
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
    const CustomerSegment = getCustomerSegmentModel(conn);
    const created = await CustomerSegment.create({
      code: parsed.data.code,
      title: parsed.data.title,
      description: parsed.data.description,
      defaultDiscountPercent: parsed.data.defaultDiscountPercent,
      freeShipping: parsed.data.freeShipping,
      autoJoinCriteria: {
        minSpent: parsed.data.autoJoinCriteria?.minSpent ?? parsed.data.minSpent,
        minOrders: parsed.data.autoJoinCriteria?.minOrders ?? parsed.data.minOrders,
      },
      sort: parsed.data.sort,
      active: parsed.data.active,
      isDeleted: false,
    });

    await recordAuditLog(conn, {
      user: auth.user,
      module: 'orders',
      action: 'Tạo phân khúc khách hàng',
      summary: `${parsed.data.code} · ${parsed.data.title || parsed.data.code}`,
      targetCode: parsed.data.code,
      severity: 'info',
      requestId,
    });

    return NextResponse.json(
      {
        connected: true,
        item: serializeCustomerSegment(
          created.toObject() as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { status: 201, headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate segment code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'customer_segments.create_failed', requestId, {
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to create customer segment' },
      { status: 500, headers: baseHeaders }
    );
  }
}
