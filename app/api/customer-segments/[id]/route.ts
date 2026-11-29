import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { getMongoConnection } from '@/server/db/mongodb';
import {
  getCustomerSegmentModel,
  serializeCustomerSegment,
} from '@/server/models/CustomerSegment';
import { requireWorkspacePermission } from '@/server/auth/guard';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { updateCustomerSegmentSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireWorkspacePermission(req, 'customers', 'edit', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid segment ID' }, { status: 400, headers: baseHeaders });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = updateCustomerSegmentSchema.safeParse(body);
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
    const updateSet: Record<string, unknown> = {};
    const d = parsed.data;
    if (d.code !== undefined) updateSet.code = d.code;
    if (d.title !== undefined) updateSet.title = d.title;
    if (d.description !== undefined) updateSet.description = d.description;
    if (d.defaultDiscountPercent !== undefined) {
      updateSet.defaultDiscountPercent = d.defaultDiscountPercent;
    }
    if (d.freeShipping !== undefined) updateSet.freeShipping = d.freeShipping;
    const nextMinSpent = d.autoJoinCriteria?.minSpent ?? d.minSpent;
    const nextMinOrders = d.autoJoinCriteria?.minOrders ?? d.minOrders;
    if (nextMinSpent !== undefined) updateSet['autoJoinCriteria.minSpent'] = nextMinSpent;
    if (nextMinOrders !== undefined) updateSet['autoJoinCriteria.minOrders'] = nextMinOrders;
    if (d.sort !== undefined) updateSet.sort = d.sort;
    if (d.active !== undefined) updateSet.active = d.active;

    const updated = await CustomerSegment.findByIdAndUpdate(
      id,
      { $set: updateSet },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json({ error: 'Segment not found' }, { status: 404, headers: baseHeaders });
    }

    return NextResponse.json(
      {
        connected: true,
        item: serializeCustomerSegment(
          updated as unknown as Record<string, unknown> & { _id: { toString: () => string } }
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    if ((err as { code?: number })?.code === 11000) {
      return NextResponse.json(
        { error: 'Duplicate segment code' },
        { status: 409, headers: baseHeaders }
      );
    }
    logServerEvent('error', 'customer_segments.update_failed', requestId, {
      segmentId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update customer segment' },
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
  const auth = await requireWorkspacePermission(req, 'customers', 'delete', requestId);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return NextResponse.json({ error: 'Invalid segment ID' }, { status: 400, headers: baseHeaders });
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
    const deleted = await CustomerSegment.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json({ error: 'Segment not found' }, { status: 404, headers: baseHeaders });
    }
    return NextResponse.json({ connected: true, deleted: true }, { headers: baseHeaders });
  } catch (err) {
    logServerEvent('error', 'customer_segments.delete_failed', requestId, {
      segmentId: id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to delete customer segment' },
      { status: 500, headers: baseHeaders }
    );
  }
}
