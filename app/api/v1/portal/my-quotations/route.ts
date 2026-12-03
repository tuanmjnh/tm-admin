import { NextRequest, NextResponse } from 'next/server';
import { Types } from 'mongoose';
import { requireAuthenticatedUser } from '@/server/auth/guard';
import { getMongoConnection } from '@/server/db/mongodb';
import { getAuditLogModel } from '@/server/models/AuditLog';
import { getCustomerModel } from '@/server/models/Customer';
import { getQuotationModel, serializeQuotation } from '@/server/models/Quotation';
import { getRequestId, logServerEvent } from '@/server/observability/logger';
import { checkRateLimit } from '@/server/security/rateLimit';
import { portalQuotationActionSchema } from '@/server/validation/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function resolveOwnerClauses(
  conn: NonNullable<Awaited<ReturnType<typeof getMongoConnection>>>,
  user: { id: string; email?: string; linkedEntityCode?: string }
): Promise<Record<string, unknown>[]> {
  const Customer = getCustomerModel(conn);
  const clauses: Record<string, unknown>[] = [];

  if (user.id) {
    clauses.push({ hubUserId: user.id });
  }
  if (user.email) {
    clauses.push({
      customerEmail: { $regex: `^${escapeRegex(user.email)}$`, $options: 'i' },
    });
  }

  const customerQuery: Record<string, unknown>[] = [];
  if (user.id) customerQuery.push({ hubUserId: user.id });
  if (user.linkedEntityCode) {
    customerQuery.push({ customerCode: user.linkedEntityCode.toUpperCase() });
  }
  if (user.email) customerQuery.push({ email: user.email.toLowerCase() });

  if (customerQuery.length > 0) {
    const customerDoc = await Customer.findOne({ $or: customerQuery }).lean();
    if (customerDoc) {
      clauses.push({ customerId: String(customerDoc._id) });
      if (customerDoc.phone) clauses.push({ customerPhone: customerDoc.phone });
      if (customerDoc.email) {
        clauses.push({
          customerEmail: { $regex: `^${escapeRegex(customerDoc.email)}$`, $options: 'i' },
        });
      }
    }
  }

  return clauses;
}

/**
 * Authenticated Customer Portal self-service quotations.
 * Strictly scopes ownership to the verified session (hubUserId, email, linked customer)
 * and strips all internal profit/cost/internalNote fields via portalSafe: true.
 */
export async function GET(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role !== 'customer' && auth.user.role !== 'admin' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Customer portal access required' },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = checkRateLimit(req, `portal-my-quotations:${auth.user.id}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const conn = await getMongoConnection();
  if (!conn) {
    return NextResponse.json({ connected: false, items: [] }, { status: 200, headers: baseHeaders });
  }

  try {
    const Quotation = getQuotationModel(conn);
    const clauses = await resolveOwnerClauses(conn, auth.user);
    if (clauses.length === 0) {
      return NextResponse.json({ connected: true, items: [] }, { headers: baseHeaders });
    }

    const docs = await Quotation.find({
      isDeleted: { $ne: true },
      status: { $ne: 'draft' },
      $or: clauses,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json(
      {
        connected: true,
        items: docs.map((d) =>
          serializeQuotation(
            d as unknown as Record<string, unknown> & { _id: { toString: () => string } },
            { portalSafe: true }
          )
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'portal.my_quotations.get_failed', requestId, {
      userId: auth.user.id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to load your quotations' },
      { status: 500, headers: baseHeaders }
    );
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const baseHeaders = { 'Cache-Control': 'no-store', 'X-Request-Id': requestId };
  const auth = await requireAuthenticatedUser(req);
  if (!auth.ok) {
    auth.response.headers.set('X-Request-Id', requestId);
    return auth.response;
  }

  if (auth.user.role !== 'customer' && auth.user.role !== 'admin' && auth.user.role !== 'root') {
    return NextResponse.json(
      { error: 'Customer portal access required' },
      { status: 403, headers: baseHeaders }
    );
  }

  const rl = checkRateLimit(req, `portal-quotation-action:${auth.user.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: { ...baseHeaders, 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400, headers: baseHeaders });
  }

  const parsed = portalQuotationActionSchema.safeParse(body);
  if (!parsed.success || !Types.ObjectId.isValid(parsed.data.quotationId)) {
    return NextResponse.json(
      { error: 'Invalid quotation action payload' },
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
    const Quotation = getQuotationModel(conn);
    const clauses = await resolveOwnerClauses(conn, auth.user);
    if (clauses.length === 0) {
      return NextResponse.json({ error: 'Quotation not found' }, { status: 404, headers: baseHeaders });
    }

    const nextStatus = parsed.data.action === 'accept' ? 'accepted' : 'rejected';
    const updated = await Quotation.findOneAndUpdate(
      {
        _id: parsed.data.quotationId,
        isDeleted: { $ne: true },
        status: 'sent',
        $or: clauses,
      },
      {
        $set: {
          status: nextStatus,
          ...(parsed.data.customerNote !== undefined
            ? { customerNote: parsed.data.customerNote }
            : {}),
        },
      },
      { new: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { error: 'Quotation not found or no longer awaiting confirmation' },
        { status: 409, headers: baseHeaders }
      );
    }

    await getAuditLogModel(conn)
      .create({
        module: 'orders',
        action: `portal_quotation_${nextStatus}`,
        summary: `Khách hàng ${auth.user.displayName || auth.user.email || auth.user.id} ${nextStatus === 'accepted' ? 'chấp nhận' : 'từ chối'} báo giá ${updated.code}`,
        actor: auth.user.displayName || auth.user.email || 'Customer',
        targetCode: updated.code,
        severity: 'info',
      })
      .catch(() => {});

    return NextResponse.json(
      {
        connected: true,
        item: serializeQuotation(
          updated as unknown as Record<string, unknown> & { _id: { toString: () => string } },
          { portalSafe: true }
        ),
      },
      { headers: baseHeaders }
    );
  } catch (err) {
    logServerEvent('error', 'portal.my_quotations.action_failed', requestId, {
      userId: auth.user.id,
      reason: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { error: 'Unable to update quotation status' },
      { status: 500, headers: baseHeaders }
    );
  }
}
